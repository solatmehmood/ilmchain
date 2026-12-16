// Run 4 owner-lens UI checks (Super Admin). Local DB only. Part A (default): read-only (Edit drawer typed but never saved) + Features OFF-card contrast on QA-Test School One (toggle off then on, restored).
// Usage (from web/): SA_OUT=<dir> APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/sa4-ui.cjs
const { guard } = require('./_guard.cjs'); guard('sa4-ui');
const L = require('./sa-lib.cjs'); const { ok, bad, info } = L; const { chromium } = require(L.PW);
const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true }); const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); const errs = [];
  p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 120))); p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('response', r => r.status() >= 400 && errs.push(r.status() + ' ' + r.url().replace(L.APP, '')));
  await p.goto(L.APP + '/login', { waitUntil: 'networkidle' }); await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/, { timeout: 30000 }); await p.waitForTimeout(3000);
  // 1 overview stat cards
  for (const [t, exp] of [['View all registered schools', '/super-admin/schools'], ['View schools and campuses', '/super-admin/schools']]) { await p.goto(L.APP + '/super-admin', { waitUntil: 'networkidle' }); await p.waitForTimeout(2000); const el = p.locator(`[title="${t}"]`).first(); if (!(await el.count())) { bad('overview', `no control title="${t}"`); continue; } await el.click(); await p.waitForTimeout(800); (p.url().includes(exp) ? ok : bad)('overview', `${t} -> ${p.url().replace(L.APP, '')}`); }
  await p.goto(L.APP + '/super-admin', { waitUntil: 'networkidle' }); await p.waitForTimeout(2000); const cards = await p.locator('.sg-stat-click, .stat').count(); info('overview', `stat cards ${cards}`);
  // 2 edit drawer
  await p.goto(L.APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
  const row = p.locator('tr:has-text("QA-Test School One")').first(); await row.locator('button[title*="dit"], button[aria-label*="dit"]').first().click(); await p.waitForSelector('.drawer.open input[name=name]'); await p.waitForTimeout(600);
  const foot = () => p.evaluate(() => { const d = document.querySelector('.drawer.open'); const f = d.querySelector('.drawer-foot,.dfoot,footer,[class*=foot]'); return { foot: (f?.innerText || '').replace(/\s+/g, ' ').slice(0, 200), saveDis: [...d.querySelectorAll('button')].filter(x => /save/i.test(x.textContent)).map(x => x.disabled) }; });
  info('edit', `pristine: ${JSON.stringify(await foot())}`);
  const labels = await p.evaluate(() => [...document.querySelectorAll('.drawer.open input,.drawer.open select,.drawer.open textarea')].map(e => (e.name || e.id) + ':' + (e.type || e.tagName) + ':ml=' + e.maxLength));
  info('edit', `fields ${labels.join(' | ')}`);
  const stud = p.locator('.drawer.open input[type=number]').first();
  for (const v of ['12.5', '1e3', '801', '-1', '']) { await stud.fill(v); await p.waitForTimeout(250); info('edit', `students="${v}" -> ${JSON.stringify(await foot())}`); }
  await stud.fill('50'); const nm = p.locator('.drawer.open input[name=name]'); for (const v of ['', '   ', 'a']) { await nm.fill(v); await p.waitForTimeout(250); info('edit', `name="${v}" -> ${JSON.stringify(await foot())}`); }
  await p.screenshot({ path: `${process.env.SA_OUT}/edit-invalid.png` });
  // Tab trap
  await nm.fill('QA-Test School One'); let out = 0; await nm.focus(); for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); if (!(await p.evaluate(() => !!document.activeElement?.closest('.drawer.open')))) out++; } (out === 0 ? ok : bad)('edit', `Tab x40 left the Edit drawer ${out} times`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(600); info('edit', `Esc after typing (dirty?) overlays=${await p.locator('.drawer.open').count()}`);
  const dsc = p.locator('button:has-text("Discard Changes")'); if (await dsc.count()) await dsc.first().click(); await p.waitForTimeout(500); info('edit', `after discard overlays=${await p.locator('.drawer.open').count()}`);
  // 3 features OFF contrast
  await p.goto(L.APP + '/super-admin/features', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500); await p.locator('text=QA-Test School One').locator('visible=true').first().click(); await p.waitForTimeout(800);
  const sw = p.locator('#content [role=switch], #content .switch, #content input[type=checkbox]').first(); info('features', `switch count ${await p.locator('#content [role=switch], #content .switch, #content input[type=checkbox]').count()}`);
  let toasts = []; try { await sw.click(); await p.waitForTimeout(900); toasts = await p.locator('.toast').allInnerTexts(); info('features', `toggle off toasts ${JSON.stringify(toasts)} (count ${toasts.length})`);
    const res = await p.evaluate(() => { const out = []; document.querySelectorAll('#content [class*=feat],#content [class*=tile],#content [class*=mod]').forEach(card => { if (!/off/i.test(card.className + (card.getAttribute('data-state') || ''))) return; card.querySelectorAll('*').forEach(e => { if (e.children.length || !e.textContent.trim()) return; const cs = getComputedStyle(e); let bg = 'rgb(255,255,255)', n = e; while (n) { const x = getComputedStyle(n).backgroundColor; if (x && !/rgba\(0, 0, 0, 0\)|transparent/.test(x)) { bg = x; break; } n = n.parentElement; } out.push({ t: e.textContent.trim().slice(0, 24), fg: cs.color, bg, op: cs.opacity }); }); }); return out.slice(0, 20); });
    const low = res.map(r => ({ ...r, cr: +cr(r.fg, r.bg).toFixed(2) })).filter(r => r.cr < 4.5); info('features', `OFF-card texts checked ${res.length}; below 4.5: ${JSON.stringify(low)}`); (res.length && !low.length ? ok : bad)('features', 'OFF card contrast >= 4.5');
    await p.screenshot({ path: `${process.env.SA_OUT}/features-off.png`, fullPage: false });
  } finally { await sw.click().catch(() => {}); await p.waitForTimeout(900); info('features', `restored toggle; toasts ${JSON.stringify(await p.locator('.toast').allInnerTexts())}`); }
  info('final', `errors ${JSON.stringify(errs)}`); await b.close();
})().catch(e => { bad('harness', e.message.slice(0, 200)); process.exit(0); });
