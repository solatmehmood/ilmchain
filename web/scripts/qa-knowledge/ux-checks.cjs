// Operator-experience checks (read-only: opens drawers, never submits). Built from the owner's manual findings (docs/qa-cases/_tester-eye.md).
// Usage (from web/): [APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1] ROLE=<role|all> [PAGES=id1,id2] [OUT=/tmp/ilmchain-qa] node scripts/qa-knowledge/ux-checks.cjs
// Findings (FINDING = fail, exit 1; VERIFY/INFO = human review):
//   ENUM-ZERO            page exposes 0 controls (tool or page problem, never a pass)         [owner S3: Settings enumerated 0]
//   DUPLICATE-CONTROL    same Export/Download/Print/Add/Save label twice in one view          [O6]
//   LOW-CONTRAST         text < 4.5:1 (3:1 large) on its effective background, page + drawers [P1]
//   LOW-OPACITY          text container with opacity < 0.7 (faded/blurred look)              [O8]
//   UNEQUAL-CARDS        stacked sibling cards with different widths                          [S2]
//   FLOATING-ACTION      header action button far from the content column                     [S2]
//   FORM-PARITY          same field has a different control type in Add vs Edit               [O5]
//   EDIT-READONLY        field editable in Add but read-only/disabled in Edit                 [O3]
//   PREFILLED-DEFAULT    (VERIFY) Add-form text/number field opens with a value, no placeholder [O4]
//   TEXT-OVERLAP         text over text, or icon over a field/select value (page + drawers)   [owner: slug over price, payment icon over value]
//   BELL-NOT-READ        opening then closing the bell leaves the unread badge unchanged      [O7]
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs'); guard('ux-checks');
const dq = path.resolve(__dirname, '../design-qa');
const KEYS = process.env.ROLE && process.env.ROLE !== 'all' ? [process.env.ROLE] : ['superadmin', 'group', 'admin', 'accountant', 'teacher', 'parent'];
const OUT = process.env.OUT || '/tmp/ilmchain-qa'; fs.mkdirSync(OUT, { recursive: true });

// ---- in-page scanners (string-free: passed to page.evaluate) ----
const SCAN_PAGE = (scopeSel) => {
  const out = [];
  const root = document.querySelector(scopeSel) || document.body;
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const norm = s => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  // controls + duplicates
  const ctl = [...root.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=switch]')].filter(vis);
  const inRow = e => !!e.closest('tbody,tr,li,[role=row],[role=listitem],.tabs,.tab,.seg,.chip,.pills,[role=tablist]');
  const groups = {};
  ctl.filter(e => !inRow(e) && /^(button|a)$/i.test(e.tagName) || (!inRow(e) && e.getAttribute('role') === 'button')).forEach(e => { const l0 = norm(e.getAttribute('aria-label') || e.title || e.textContent); const verb = (l0.match(/export|download|print/) || [])[0]; const l = verb ? 'verb:' + verb : l0; if (l) (groups[l] = groups[l] || []).push(e); });
  const dup = Object.entries(groups).filter(([l, a]) => a.length > 1 && /^verb:|^\+?\s*(add|create|save|refresh|reset)\b/.test(l)).map(([l, a]) => ({ label: l + ' [' + a.map(e => norm(e.textContent).slice(0, 24)).join(' | ') + ']', n: a.length, at: a.map(e => Math.round(e.getBoundingClientRect().x) + ',' + Math.round(e.getBoundingClientRect().y)).join(' | ') }));
  // contrast + opacity
  const parse = c => { const m = c.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 0]; };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const blend = (fg, bg) => { const a = fg[3] ?? 1; return [0, 1, 2].map(i => fg[i] * a + bg[i] * (1 - a)); };
  const effBg = el => { let stack = []; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage && s.backgroundImage !== 'none') return null; const c = parse(s.backgroundColor); if ((c[3] ?? 1) > 0) { stack.push(c); if ((c[3] ?? 1) >= 1) break; } } let bg = [255, 255, 255]; for (const c of stack.reverse()) bg = blend(c, bg); return bg; };
  const effOpacity = el => { let o = 1; for (let e = el; e && e !== document.documentElement; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
  const seen = new Set(), low = [], faded = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t.length < 2) continue;
    const el = n.parentElement; if (!el || !vis(el) || /^(SCRIPT|STYLE)$/.test(el.tagName)) continue;
    const key = (el.className + '|' + t).slice(0, 80); if (seen.has(key)) continue; seen.add(key);
    const s = getComputedStyle(el), op = effOpacity(el); if (op < 0.05) continue;
    if (op < 0.7 && !el.closest('[disabled],[aria-disabled=true],.disabled,.dis,.skeleton')) faded.push({ t: t.slice(0, 40), op: +op.toFixed(2) });
    const bg = effBg(el); if (!bg) continue;
    const fgc = parse(s.color), fg = blend([fgc[0], fgc[1], fgc[2], (fgc[3] ?? 1) * op], bg);
    const L1 = lum(fg), L2 = lum(bg), ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
    if (ratio < (big ? 3 : 4.5) && !el.closest('[disabled],[aria-disabled=true],.disabled,.dis')) low.push({ t: t.slice(0, 40), ratio: +ratio.toFixed(2), color: s.color, bg: `rgb(${bg.map(Math.round)})` });
  }
  // card geometry: real cards = visible border or shadow + radius; top-level only
  const isCard = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return vis(e) && r.width > 260 && r.height > 80 && r.width < 1400 && parseFloat(c.borderTopLeftRadius) >= 8 && (parseFloat(c.borderTopWidth) > 0 || c.boxShadow !== 'none') && !e.closest('table'); };
  const all = [...root.querySelectorAll('*')].filter(isCard); const set = new Set(all);
  const cards = all.filter(c => { for (let p = c.parentElement; p && p !== root; p = p.parentElement) if (set.has(p)) return false; return true; });
  const box = c => c.getBoundingClientRect(); const unequal = [];
  for (let a = 0; a < cards.length; a++) for (let b = a + 1; b < cards.length; b++) { const A = box(cards[a]), B = box(cards[b]); const stacked = A.bottom <= B.top + 4 || B.bottom <= A.top + 4; if (stacked && Math.abs(A.left - B.left) < 6 && Math.abs(A.width - B.width) > 8 && !cards.some((c, i) => i !== a && i !== b && Math.abs(box(c).top - A.top) < 20 && box(c).left > A.right) && !cards.some((c, i) => i !== a && i !== b && Math.abs(box(c).top - B.top) < 20 && box(c).left > B.right)) unequal.push({ widths: Math.round(A.width) + '/' + Math.round(B.width), titles: [cards[a], cards[b]].map(c => (c.querySelector('h1,h2,h3,h4,[class*=title]') || c).textContent.trim().slice(0, 24)).join(' / ') }); }
  const colRight = Math.max(0, ...cards.map(c => box(c).right)); const rootR = root.getBoundingClientRect();
  const floating = []; if (cards.length) root.querySelectorAll('button,a[href]').forEach(b => { if (!vis(b) || b.closest('tbody,tr,table,.drawer,.modal,aside,nav,.topbar')) return; const r = b.getBoundingClientRect(); if (r.top < 260 && r.left > colRight + 80 && colRight < rootR.right - 300) floating.push({ label: norm(b.textContent).slice(0, 30), x: Math.round(r.left), colRight: Math.round(colRight) }); });
  // overlap: text over text, text under icon, icon over input/select value (owner: slug over price, payment icon over value)
  const boxes = [], overlaps = [];
  { const w2 = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = w2.nextNode());) { const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t.length < 2) continue; const el = n.parentElement; if (!el || !vis(el) || /^(SCRIPT|STYLE|OPTION)$/.test(el.tagName) || effOpacity(el) < 0.05) continue; const rg = document.createRange(); rg.selectNodeContents(n); for (const r of rg.getClientRects()) if (r.width > 3 && r.height > 3) boxes.push({ r, el, t: t.slice(0, 28), kind: 'text' }); }
    root.querySelectorAll('svg').forEach(sv => { if (!vis(sv)) return; const r = sv.getBoundingClientRect(); if (r.width > 40 || r.width < 6 || effOpacity(sv) < 0.05) return; boxes.push({ r, el: sv, t: 'icon', kind: 'icon' }); }); }
  const inter = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  // content scrolled under a sticky drawer/modal footer is clipped, not overlapping: ignore boxes that sit under it
  const feet = [...root.querySelectorAll('.d-foot,.m-foot')].filter(vis).map(f => f.getBoundingClientRect());
  if (feet.length) for (let k = boxes.length - 1; k >= 0; k--) if (boxes[k].el.closest('.d-body,.m-body') && feet.some(fr => inter(boxes[k].r, fr) > 0)) boxes.splice(k, 1);
  boxes.sort((x, y) => x.r.top - y.r.top);
  for (let i = 0; i < boxes.length && overlaps.length < 10; i++) for (let j = i + 1; j < boxes.length; j++) { const A = boxes[i], B = boxes[j]; if (B.r.top > A.r.bottom) break; if (A.el === B.el || A.el.contains(B.el) || B.el.contains(A.el)) continue; if (A.kind === 'icon' && B.kind === 'icon') continue; const ar = inter(A.r, B.r); if (ar > 0.3 * Math.min(A.r.width * A.r.height, B.r.width * B.r.height)) overlaps.push({ a: A.t, b: B.t, kinds: A.kind + '/' + B.kind, at: Math.round(A.r.left) + ',' + Math.round(A.r.top) }); }
  root.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]),select,textarea').forEach(f => { if (!vis(f)) return; const fr = f.getBoundingClientRect(), padL = parseFloat(getComputedStyle(f).paddingLeft) || 0; const wrap = f.parentElement; wrap && wrap.querySelectorAll('svg').forEach(sv => { if (!vis(sv)) return; const r = sv.getBoundingClientRect(); if (r.width > 40 || r.width < 6) return; const inside = r.left >= fr.left - 2 && r.right <= fr.right + 2 && r.top >= fr.top - 4 && r.bottom <= fr.bottom + 4; if (inside && r.left < fr.right - 40 && r.right > fr.left + padL + 1) overlaps.push({ a: 'icon', b: (f.tagName.toLowerCase() === 'select' ? 'select value "' + (f.options[f.selectedIndex] || {}).text + '"' : 'input value "' + (f.value || f.placeholder || '').slice(0, 20) + '"'), kinds: 'icon/field', at: Math.round(r.left) + ',' + Math.round(r.top) + ' icon.right=' + Math.round(r.right) + ' text.start=' + Math.round(fr.left + padL) }); }); });
  return { controls: ctl.length, dup, low, faded: faded.slice(0, 8), unequal, floating, overlaps };
};
const FIELDS = () => {
  const d = document.querySelector('.drawer.open,.modal.open'); if (!d) return null;
  const title = (d.querySelector('.d-head h1,.d-head h2,.d-head h3,.d-head .title,.d-head b,h2,h3') || {}).textContent || '';
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const f = [...d.querySelectorAll('input,select,textarea')].filter(e => e.type !== 'hidden' && e.type !== 'file').map(e => {
    const lab = norm((e.closest('label') && e.closest('label').childNodes[0] && e.closest('label').textContent) || (e.parentElement && e.parentElement.textContent)).slice(0, 26);
    return { label: lab.replace(/[*:]/g, '').trim().toLowerCase().replace(/\d+/g, '#'), type: e.tagName.toLowerCase() === 'select' ? 'select' : e.tagName.toLowerCase() + ':' + e.type, ph: e.placeholder || '', val: (e.value || '').slice(0, 24), ro: !!(e.readOnly || e.disabled) };
  });
  return { title: norm(title).slice(0, 60), fields: f };
};

(async () => {
  let total = 0; const report = [];
  for (const key of KEYS) {
    process.env.ROLE = key; delete require.cache[require.resolve(dq + '/roles.cjs')];
    const { PW, R, APP, appLogin } = require(dq + '/roles.cjs'); const { chromium } = require(PW);
    const pages = { ...R.pages, ...Object.fromEntries(Object.entries(R.appOnly || {}).map(([k, v]) => [k, v.slice(R.base.length)])), settings: '/settings' };
    const ids = process.env.PAGES ? process.env.PAGES.split(',') : Object.keys(pages);
    const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    if (process.env.SELFTEST === '1') await ctx.addInitScript(() => { // seeded faults: scanners must report DUPLICATE-CONTROL, LOW-CONTRAST, LOW-OPACITY, UNEQUAL-CARDS, FLOATING-ACTION
      setTimeout(() => setInterval(() => { const c = document.querySelector('#content'); if (!c || document.getElementById('ux-fault')) return;
        c.insertAdjacentHTML('beforeend', '<div id="ux-fault" style="margin-top:20px"><div style="display:flex;gap:8px;margin-bottom:8px"><button>Export Report (CSV)</button><button>Export CSV</button></div><p style="color:#8a9a92;background:#fff">Faint grey text with low contrast</p><p style="opacity:.5">Faded text container</p><div style="border:1px solid #ccc;border-radius:12px;width:640px;height:120px;margin-bottom:12px">Card one</div><div style="border:1px solid #ccc;border-radius:12px;width:480px;height:120px">Card two</div></div>'); }, 400), 4000); });
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    const F = [], seen = new Set(), pairs = new Map();
    const addLow = (pg, where, x) => { const k = x.color + ' on ' + x.bg; const e = pairs.get(k) || { ratio: x.ratio, n: 0, pages: new Set(), ex: [] }; e.n++; e.pages.add(pg); e.ratio = Math.min(e.ratio, x.ratio); if (e.ex.length < 3) e.ex.push((where ? where + ': ' : '') + '"' + x.t + '"'); pairs.set(k, e); };
    const find = (level, pg, check, msg) => { const k = level + pg + check + msg; if (seen.has(k)) return; seen.add(k); F.push({ level, page: pg, check, msg }); console.log(`${level} ${key}/${pg} ${check}: ${msg}`); };
    await appLogin(page); await page.waitForTimeout(1500);
    console.log(`INFO ${key} landing after login: ${page.url().replace(APP, '')}`);
    const drawers = {}; // entity -> { add:{fields}, edit:{fields} }
    // bell (once per role)
    try {
      const badge = () => page.evaluate(() => { const b = document.querySelector('.topbar [class*=badge],.topbar [class*=dot],.topbar [class*=count]'); return b ? (b.textContent || '').trim() : ''; });
      const before = await badge();
      if (before && /\d/.test(before)) {
        await page.evaluate(() => { const b = document.querySelector('.topbar [class*=badge],.topbar [class*=dot],.topbar [class*=count]'); (b.closest('button') || b).click(); }); await page.waitForTimeout(900);
        const fadedRead = await page.evaluate(() => [...document.querySelectorAll('#bell-menu .notif, [class*=notif]')].map(e => parseFloat(getComputedStyle(e).opacity)).filter(o => o < 0.7).length);
        await page.keyboard.press('Escape'); await page.mouse.click(700, 500); await page.waitForTimeout(700);
        const after = await badge();
        if (after === before) find('FINDING', 'shell', 'BELL-NOT-READ', `unread badge "${before}" unchanged after opening and closing the notification panel`);
        if (fadedRead) find('FINDING', 'shell', 'LOW-OPACITY', `${fadedRead} notification item(s) rendered with opacity < 0.7`);
      }
    } catch (e) { find('INFO', 'shell', 'BELL-SKIPPED', e.message.split('\n')[0]); }
    for (const id of ids) {
      const url = APP + R.base + pages[id];
      await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await page.waitForSelector('#content', { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(process.env.SELFTEST === '1' ? 6500 : 1500);
      let r = await page.evaluate(SCAN_PAGE, '#content').catch(e => ({ err: e.message }));
      if (r.err) { await page.waitForTimeout(2500); r = await page.evaluate(SCAN_PAGE, '#content').catch(e => ({ err: e.message })); }
      if (r.err) { find('FINDING', id, 'SCAN-ERROR', r.err.slice(0, 100)); continue; }
      if (r.controls === 0) find('FINDING', id, 'ENUM-ZERO', '0 controls found in #content (page empty, still loading, or scanner cannot see it)');
      r.dup.forEach(d => find('FINDING', id, 'DUPLICATE-CONTROL', `"${d.label}" appears ${d.n}x (${d.at})`));
      r.low.forEach(x => addLow(id, '', x));
      r.faded.forEach(x => find('FINDING', id, 'LOW-OPACITY', `"${x.t}" opacity ${x.op}`));
      r.unequal.forEach(x => find('FINDING', id, 'UNEQUAL-CARDS', `stacked cards ${x.titles} widths ${x.widths}`));
      r.overlaps.forEach(x => find('FINDING', id, 'TEXT-OVERLAP', `${x.kinds}: "${x.a}" overlaps "${x.b}" at ${x.at}`));
      r.floating.forEach(x => find('FINDING', id, 'FLOATING-ACTION', `"${x.label}" at x=${x.x} while content ends at x=${x.colRight}`));
      // drawers: first Add/New/Create and first Edit per page
      const opener = async (re) => { const loc = page.locator('#content button, #content a[role=button]').filter({ hasText: re }); const n = await loc.count(); for (let i = 0; i < Math.min(n, 6); i++) { const b = loc.nth(i); const t = ((await b.textContent().catch(() => '')) || '').trim(); if (/delete|remove|suspend|restore|send|resend|approve|reject|pay|mark/i.test(t)) continue; if (!(await b.isVisible().catch(() => false))) continue; await b.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(1200); const d = await page.evaluate(FIELDS); if (d) return d; } return null; };
      const closeDrawer = async () => { for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(450); const dis = page.getByRole('button', { name: /discard|leave|yes/i }).first(); if (await dis.count()) await dis.click().catch(() => {}); if (!(await page.evaluate(() => !!document.querySelector('.drawer.open,.modal.open')))) break; } };
      const rowOpen = async () => { const c = page.locator('#content tbody tr').first(); if (!(await c.count())) return null; await c.locator('td').first().click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(1200); return page.evaluate(FIELDS) || (await page.evaluate(() => !!document.querySelector('.drawer.open,.modal.open')) ? { title: 'row detail', fields: [] } : null); };
      const innerEdit = async () => { const b = page.locator('.drawer.open button, .modal.open button').filter({ hasText: /^\s*edit\b/i }).first(); if (!(await b.count())) return null; await b.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(1200); return page.evaluate(FIELDS); };
      for (const kind of ['add', 'row', 'edit']) {
        let d;
        if (kind === 'row') { d = await rowOpen(); if (d) { const dr0 = await page.evaluate(SCAN_PAGE, '.drawer.open,.modal.open').catch(() => null); if (dr0) dr0.low.forEach(x => addLow(id, 'row drawer', x)); const ed = await innerEdit(); if (ed) { const ent0 = ed.title.toLowerCase().replace(/^(add|new|create|edit|manage)\s+/, '').split(/[·\-–|:]/)[0].trim().slice(0, 30) || id; (drawers[ent0] = drawers[ent0] || {}).edit = ed; const dr1 = await page.evaluate(SCAN_PAGE, '.drawer.open,.modal.open').catch(() => null); if (dr1) dr1.low.forEach(x => addLow(id, 'drawer ' + ed.title, x)); if (dr1) dr1.overlaps.forEach(x => find('FINDING', id, 'TEXT-OVERLAP', `drawer "${ed.title}" ${x.kinds}: "${x.a}" overlaps "${x.b}" at ${x.at}`)); } await closeDrawer(); await closeDrawer(); } continue; }
        d = await opener(kind === 'add' ? /^\s*\+?\s*(add|new|create)\b/i : /^\s*(edit|manage)\b/i); if (!d) continue;
        const ent = d.title.toLowerCase().replace(/^(add|new|create|edit|manage)\s+/, '').split(/[·\-–|:]/)[0].trim().slice(0, 30) || id;
        (drawers[ent] = drawers[ent] || {})[kind] = d;
        const dr = await page.evaluate(SCAN_PAGE, '.drawer.open,.modal.open').catch(() => null);
        if (dr) dr.low.forEach(x => addLow(id, 'drawer ' + d.title, x));
        if (dr) dr.overlaps.forEach(x => find('FINDING', id, 'TEXT-OVERLAP', `drawer "${d.title}" ${x.kinds}: "${x.a}" overlaps "${x.b}" at ${x.at}`));
        if (kind === 'add') d.fields.filter(f => f.val && !f.ph && /^(input:text|input:number|input:email|textarea)$/.test(f.type) && f.type !== 'input:checkbox').forEach(f => find('VERIFY', id, 'PREFILLED-DEFAULT', `${d.title}: "${f.label}" opens prefilled with "${f.val}" and no placeholder (owner prefers placeholder for approximate/example values)`));
        await closeDrawer();
      }
    }
    for (const [k, e] of [...pairs].sort((a, b) => a[1].ratio - b[1].ratio)) find('FINDING', [...e.pages].slice(0, 4).join(','), 'LOW-CONTRAST', `${k} ratio ${e.ratio}:1, ${e.n} text(s) on ${e.pages.size} page(s), e.g. ${e.ex.join('; ')}`);
    for (const [ent, v] of Object.entries(drawers)) if (v.add && v.edit) {
      const em = new Map(v.edit.fields.map(f => [f.label, f]));
      v.add.fields.forEach(a => { const e = em.get(a.label); if (!e) return;
        if (a.type !== e.type && !/checkbox|radio/.test(a.type + e.type)) find('FINDING', ent, 'FORM-PARITY', `"${a.label}" is ${a.type} in Add but ${e.type} in Edit`);
        if (!a.ro && e.ro) find('FINDING', ent, 'EDIT-READONLY', `"${a.label}" editable in Add but read-only/disabled in Edit (value "${e.val}")`); });
    }
    const n = F.filter(x => x.level === 'FINDING').length; total += n;
    console.log(`SUMMARY ux-checks ${key}: pages=${ids.length} findings=${n} verify=${F.filter(x => x.level === 'VERIFY').length}`);
    report.push({ role: key, findings: F });
    await browser.close();
  }
  fs.writeFileSync(path.join(OUT, 'ux-checks.json'), JSON.stringify(report, null, 1));
  console.log(`SUMMARY total findings=${total} json=${path.join(OUT, 'ux-checks.json')}`);
  process.exit(total ? 1 : 0);
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
