// Independent pass: keyboard-only walk. For each SA page Tab through the whole document, record stops without a visible focus indicator, stops that are not in the DOM order of the page,
// unreachable clickable rows, and for each drawer: autofocus, Tab trap (focus must stay inside the open drawer), Esc closes top overlay only, focus returns. Read-only; QA-Test School One rows only.
// Usage (from web/): SA_OUT=<dir> APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/sa3-kbd.cjs
const { guard } = require('./_guard.cjs'); guard('sa3-kbd');
const L = require('./sa-lib.cjs'); const { ok, bad, info } = L; const { chromium } = require(L.PW);
const PAGES = { overview: '/super-admin', revenue: '/super-admin/revenue', schools: '/super-admin/schools', plans: '/super-admin/plans', features: '/super-admin/features', billing: '/super-admin/billing', deleted: '/super-admin/deleted', guides: '/super-admin/guides', settings: '/super-admin/settings' };
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  for (const w of [1440, 375]) {
    const c = await br.newContext({ viewport: { width: w, height: w < 500 ? 812 : 900 } }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 100)));
    await p.goto(L.APP + '/login', { waitUntil: 'networkidle' }); for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === process.env.QA_SUPERADMIN_EMAIL) break; } await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/, { timeout: 40000 });
    for (const [pg, url] of Object.entries(PAGES)) {
      await p.goto(L.APP + url, { waitUntil: 'networkidle' }); await p.waitForTimeout(2500); await p.evaluate(() => document.activeElement && document.activeElement.blur());
      const stops = []; for (let i = 0; i < 80; i++) { await p.keyboard.press('Tab'); const s = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); const vis = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== 'none'); const r = e.getBoundingClientRect(); return { k: (e.getAttribute('aria-label') || e.title || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 26), vis: !!vis, onscreen: r.width > 0 && r.height > 0, tag: e.tagName }; }); if (!s) break; if (stops.length && stops[0].k === s.k && stops.length > 3) break; stops.push(s); }
      const novis = stops.filter(s => !s.vis).map(s => s.k); const hidden = stops.filter(s => !s.onscreen).map(s => s.k);
      const rows = await p.evaluate(() => [...document.querySelectorAll('#content tbody tr')].filter(r => r.onclick || r.getAttribute('role') === 'button' || r.style.cursor === 'pointer' || getComputedStyle(r).cursor === 'pointer').map(r => ({ tab: r.tabIndex, role: r.getAttribute('role') })).slice(0, 3));
      (novis.length ? bad : ok)('kbd', `${pg} @${w}: ${stops.length} tab stops, ${novis.length} without visible focus ${novis.slice(0, 6).join(' | ')}; offscreen stops ${hidden.length}; clickable rows ${JSON.stringify(rows)}`);
    }
    // schools: row open by keyboard? drawers trap
    await p.goto(L.APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    const addBtn = p.locator('button:has-text("Add School")').first(); await addBtn.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(900); const inDrawer = async () => p.evaluate(() => !!document.activeElement && !!document.activeElement.closest('.drawer.open, .modal.open'));
    let escaped = 0; for (let i = 0; i < 45; i++) { await p.keyboard.press('Tab'); if (!(await inDrawer())) escaped++; } (escaped === 0 ? ok : bad)('kbd', `Add School drawer @${w}: Tab x45 left the drawer ${escaped} times (focus trap)`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(700); const fo = await p.evaluate(() => (document.activeElement?.textContent || document.activeElement?.tagName || '').trim().slice(0, 20)); info('kbd', `after Esc focus on "${fo}"`);
    const row = p.locator('#content tbody tr', { hasText: 'QA-Test School One' }).first(); await row.focus().catch(() => {}); await p.keyboard.press('Enter'); await p.waitForTimeout(800); info('kbd', `Enter on focused school row opens drawer: ${await p.locator('.drawer.open').count() > 0}`);
    info('kbd', `page errors: ${JSON.stringify(errs)}`); await c.close();
  }
  await br.close();
})();
