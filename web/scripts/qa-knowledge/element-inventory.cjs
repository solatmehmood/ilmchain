// Deterministic element inventory (read-only: opens drawers, never submits). Coverage is counted in ROWS, not impressions.
// Usage (from web/): APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 ROLE=<role> [PAGES=ids] [OUT=docs/progress/qa] node scripts/qa-knowledge/element-inventory.cjs
// Output: <OUT>/inventory-<role>.json and inventory-<role>.md. Row ids are stable: <role>/<page>/<kind>/<slug>[#n]; drawer rows: <role>/<page>/drawer/<title>/<kind>/<slug>.
// Kinds: control (button/link/tab/switch/menu), field (input/select/textarea incl. in drawers), number (every visible figure with its context), drawer.
// Auto-checks computed per field: iconOverlap, prefilledNoPlaceholder, readOnly, requiredMarkerNoAttr, noMaxlength. QA fills the rest via qa-gate (bad-inputs, persist, list-shows, parity, mobile).
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs'); guard('element-inventory');
const dq = path.resolve(__dirname, '../design-qa');
const KEY = process.env.ROLE && process.env.ROLE !== 'all' ? process.env.ROLE : 'superadmin';
const OUT = process.env.OUT || path.resolve(__dirname, '../../../docs/progress/qa'); fs.mkdirSync(OUT, { recursive: true });
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';

const SCAN = (scopeSel) => {
  const root = document.querySelector(scopeSel) || document.body;
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const controls = [...root.querySelectorAll('button,a[href],[role=button],[role=switch],[role=tab],[role=menuitem]')].filter(vis).map(e => ({ label: norm(e.getAttribute('aria-label') || e.title || e.textContent).slice(0, 60), tag: e.tagName.toLowerCase(), role: e.getAttribute('role') || '', disabled: !!(e.disabled || e.getAttribute('aria-disabled') === 'true'), inRow: !!e.closest('tbody tr,li'), href: e.getAttribute('href') || '', named: !!norm(e.getAttribute('aria-label') || e.title || e.textContent) }));
  const fields = [...root.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(vis).map(f => {
    const wrap = f.closest('label') || f.parentElement; const lab = norm((wrap && wrap.textContent) || '').slice(0, 40); const fr = f.getBoundingClientRect(), padL = parseFloat(getComputedStyle(f).paddingLeft) || 0;
    let iconOverlap = false; (f.parentElement ? f.parentElement.querySelectorAll('svg') : []).forEach(sv => { const r = sv.getBoundingClientRect(); if (r.width < 6 || r.width > 40) return; if (r.left >= fr.left - 2 && r.right <= fr.right + 2 && r.right > fr.left + padL + 1 && r.left < fr.right - 40) iconOverlap = true; });
    const type = f.tagName.toLowerCase() === 'select' ? 'select' : f.tagName.toLowerCase() + ':' + (f.type || 'text');
    const val = f.type === 'checkbox' || f.type === 'radio' ? String(f.checked) : (f.value || '').slice(0, 30);
    return { label: lab, type, name: f.name || '', placeholder: f.placeholder || '', value: val, readOnly: !!(f.readOnly || f.disabled), required: f.required || /\*/.test(lab), maxlength: f.maxLength > 0 ? f.maxLength : 0,
      auto: { iconOverlap, prefilledNoPlaceholder: !!val && !f.placeholder && /^(input:(text|number|email)|textarea)$/.test(type), requiredMarkerNoAttr: /\*/.test(lab) && !f.required && !f.getAttribute('aria-required'), noMaxlength: /^(input:(text|email)|textarea)$/.test(type) && !(f.maxLength > 0) } };
  });
  const numbers = []; const seen = new Set(); const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const t = n.textContent.replace(/\s+/g, ' ').trim(); if (!/\d/.test(t) || t.length > 40) continue; const el = n.parentElement; if (!el || !vis(el) || /^(SCRIPT|STYLE|OPTION|INPUT|TEXTAREA)$/.test(el.tagName) || el.closest('tbody tr') && numbers.length > 60) continue; const ctx = norm((el.closest('[class*=stat],[class*=card],section,tr,li') || el.parentElement).textContent).replace(t, '').slice(0, 40); const k = t + '|' + ctx; if (seen.has(k)) continue; seen.add(k); numbers.push({ text: t, context: ctx }); }
  return { controls, fields, numbers: numbers.slice(0, 80), title: norm((document.querySelector('.drawer.open .d-head h1,.drawer.open .d-head h2,.drawer.open h2,.drawer.open h3') || {}).textContent).slice(0, 60) };
};

(async () => {
  process.env.ROLE = KEY; const { PW, R, APP, appLogin } = require(dq + '/roles.cjs'); const { chromium } = require(PW);
  const pages = { ...R.pages, ...Object.fromEntries(Object.entries(R.appOnly || {}).map(([k, v]) => [k, v.slice(R.base.length)])), settings: '/settings' };
  const ids = process.env.PAGES ? process.env.PAGES.split(',') : Object.keys(pages);
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  await appLogin(page); await page.waitForTimeout(1500);
  const inv = { role: KEY, generatedAt: new Date().toISOString(), app: APP, pages: [] }; let rows = 0;
  const addRows = (pg, base, scan) => {
    const idx = {}; const uid = (kind, label) => { const k = `${base}/${kind}/${slug(label)}`; idx[k] = (idx[k] || 0) + 1; return idx[k] > 1 ? `${k}#${idx[k]}` : k; };
    const rowsOut = { controls: [], fields: [], numbers: [] }; const repeat = {};
    for (const c of scan.controls) { const k = slug(c.label); if (c.inRow) { repeat[k] = (repeat[k] || 0) + 1; if (repeat[k] > 3) continue; } rowsOut.controls.push({ id: uid('control', c.label || c.tag), ...c }); }
    for (const f of scan.fields) rowsOut.fields.push({ id: uid('field', f.label || f.name || f.type), ...f });
    for (const n of scan.numbers) rowsOut.numbers.push({ id: uid('number', n.context + ' ' + n.text), ...n });
    rows += rowsOut.controls.length + rowsOut.fields.length + rowsOut.numbers.length; return rowsOut;
  };
  const closeDrawer = async () => { for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); const d = page.getByRole('button', { name: /discard|leave|yes/i }).first(); if (await d.count()) await d.click().catch(() => {}); if (!(await page.evaluate(() => !!document.querySelector('.drawer.open,.modal.open')))) break; } };
  for (const id of ids) {
    await page.goto(APP + R.base + pages[id], { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await page.waitForSelector('#content', { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(1500);
    let scan = await page.evaluate(SCAN, '#content').catch(() => null); if (!scan) { await page.waitForTimeout(2500); scan = await page.evaluate(SCAN, '#content').catch(() => null); }
    const pg = { id, url: R.base + pages[id], ...(scan ? addRows(id, `${KEY}/${id}`, scan) : { controls: [], fields: [], numbers: [] }), drawers: [], enumeratedZero: !scan || scan.controls.length === 0 };
    const tryOpen = async (label, open) => { try { if (!(await open())) return; await page.waitForTimeout(1200); const s = await page.evaluate(SCAN, '.drawer.open,.modal.open').catch(() => null); if (!s || !(await page.evaluate(() => !!document.querySelector('.drawer.open,.modal.open')))) return; const t = s.title || label; pg.drawers.push({ id: `${KEY}/${id}/drawer/${slug(t)}`, title: t, opener: label, ...addRows(id, `${KEY}/${id}/drawer/${slug(t)}`, s) }); rows++; } catch {} };
    const clickFirst = async (re, scope) => { const loc = page.locator(scope).filter({ hasText: re }); const n = await loc.count(); for (let i = 0; i < Math.min(n, 6); i++) { const b = loc.nth(i); const t = ((await b.textContent().catch(() => '')) || '').trim(); if (/delete|remove|suspend|restore|send|resend|approve|reject|pay|mark/i.test(t) || !(await b.isVisible().catch(() => false))) continue; await b.click({ timeout: 3000 }).catch(() => {}); return true; } return false; };
    await tryOpen('add', () => clickFirst(/^\s*\+?\s*(add|new|create)\b/i, '#content button')); await closeDrawer();
    await tryOpen('edit', () => clickFirst(/^\s*(edit|manage)\b/i, '#content button')); await closeDrawer();
    if (await page.locator('#content tbody tr').count()) { await page.locator('#content tbody tr').first().locator('td').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(1200);
      if (await page.evaluate(() => !!document.querySelector('.drawer.open,.modal.open'))) { const s = await page.evaluate(SCAN, '.drawer.open,.modal.open').catch(() => null); if (s) { const t = s.title || 'row-detail'; pg.drawers.push({ id: `${KEY}/${id}/drawer/${slug(t)}-row`, title: t, opener: 'row', ...addRows(id, `${KEY}/${id}/drawer/${slug(t)}-row`, s) }); rows++; }
        await tryOpen('row-edit', async () => { const b = page.locator('.drawer.open button, .modal.open button').filter({ hasText: /^\s*edit\b/i }).first(); if (!(await b.count())) return false; await b.click({ timeout: 3000 }).catch(() => {}); return true; }); await closeDrawer(); await closeDrawer(); } }
    inv.pages.push(pg); console.log(`INVENTORY ${KEY}/${id}: controls=${pg.controls.length} fields=${pg.fields.length} numbers=${pg.numbers.length} drawers=${pg.drawers.length}${pg.enumeratedZero ? ' ENUM-ZERO' : ''}`);
  }
  inv.totalRows = rows; fs.writeFileSync(path.join(OUT, `inventory-${KEY}.json`), JSON.stringify(inv, null, 1));
  const md = [`# Element inventory: ${KEY} (${inv.generatedAt})`, `Total rows: ${rows}`, ''];
  for (const pg of inv.pages) { md.push(`## ${pg.id} (${pg.url})  controls ${pg.controls.length} · fields ${pg.fields.length} · numbers ${pg.numbers.length} · drawers ${pg.drawers.length}`); for (const d of pg.drawers) md.push(`- drawer **${d.title}** (via ${d.opener}): ${d.fields.length} fields, ${d.controls.length} controls, ${d.numbers.length} numbers`); md.push(''); }
  fs.writeFileSync(path.join(OUT, `inventory-${KEY}.md`), md.join('\n'));
  console.log(`SUMMARY element-inventory ${KEY}: pages=${inv.pages.length} rows=${rows} enumZero=${inv.pages.filter(p => p.enumeratedZero).length} out=${OUT}/inventory-${KEY}.json`);
  await browser.close(); process.exit(inv.pages.some(p => p.enumeratedZero) ? 1 : 0);
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
