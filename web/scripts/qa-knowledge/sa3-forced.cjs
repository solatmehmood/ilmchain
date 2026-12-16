// Forced-password state (F5) + shared-file regression on ONE other role (admin of QA-Test School One): landing, console/network errors while forced, bell, sidebar click feedback,
// drawer focus return (shared kit.tsx), muted-text contrast sample. Local DB, QA-Test users only (created here, deleted at the end). No mail path.
// Usage (from web/): SA_OUT=<dir> APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/sa3-forced.cjs
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs'); guard('sa3-forced');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info } = L; const { chromium } = require(L.PW);
const SHOTS = process.env.SHOTS || '/tmp/ilmchain-qa/shots3'; fs.mkdirSync(SHOTS, { recursive: true });
const I = L.ids();
const mk = [];
async function mkUser(email, role, school, campus, forced) { const { data, error } = await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: 'QA-Test ' + role, role } }); if (error) throw new Error(error.message); mk.push(data.user.id); const r = await sb.from('profiles').insert({ id: data.user.id, school_id: school, campus_id: campus, role, full_name: 'QA-Test ' + role + (forced ? ' forced' : ''), email, title: role, must_change_password: forced, is_active: true }); if (r.error) throw new Error(r.error.message); return data.user.id; }
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const session = async (loginPath, email, w = 1440) => { const c = await br.newContext({ viewport: { width: w, height: 900 } }); const p = await c.newPage(); const errs = [], http = [];
    p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160))); p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 160))); p.on('response', r => { if (r.status() >= 400) http.push(`${r.status()} ${r.request().method()} ${r.url().replace(L.APP, '').slice(0, 80)}`); });
    await p.goto(L.APP + loginPath, { waitUntil: 'networkidle' }); for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === email) break; } await p.fill('input[type=password]', L.TP); await p.keyboard.press('Enter');
    return { c, p, errs, http }; };
  const toasts = p => p.evaluate(() => [...document.querySelectorAll('.toast')].map(e => e.innerText.trim().replace(/\s+/g, ' ')));
  try {
    // ---- Super Admin forced ----
    const forcedEmail = 'qa-test-sa-forced-r3@ilmchain.test'; await mkUser(forcedEmail, 'superadmin', null, null, true); const u = (await sb.from('profiles').select('id,must_change_password').eq('email', forcedEmail).maybeSingle()).data; info('forced', `forced SA profile exists=${!!u} must_change=${u?.must_change_password}`);
    if (u) {
      const s = await session('/login', forcedEmail); await s.p.waitForTimeout(6000); const p = s.p; info('forced', `landing url: ${p.url().replace(L.APP, '')}`);
      await p.waitForTimeout(3000); const nav = await p.$$eval('#sidebar a, #sidebar button', e => e.map(x => x.textContent.trim()).filter(Boolean).slice(0, 12)); info('forced', `sidebar items: ${nav.join(' | ')}`);
      const bellBadge = await p.evaluate(() => { const b = document.querySelector('#bell .badge, .bell .badge, [id*=bell] .dot, .topbar .bell-count'); return b ? b.textContent : 'none'; }); info('forced', `bell badge: ${bellBadge}`);
      await p.locator('.topbar [aria-label*=otification], .topbar #bell, .topbar button:has(svg)').first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(600); info('forced', `bell panel text: ${(await p.evaluate(() => (document.querySelector('.notif, .bell-menu, #notifs, [class*=notif]') || { innerText: '' }).innerText)).replace(/\s+/g, ' ').slice(0, 160)}`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      const n0 = (await toasts(p)).length; await p.locator('#sidebar a:has-text("Schools And Billing"), #sidebar button:has-text("Schools And Billing")').first().click().catch(() => {}); await p.waitForTimeout(900); const t = await toasts(p); info('forced', `click Schools nav: toasts=${JSON.stringify(t)} url=${p.url().replace(L.APP, '')}`); (t.length === 1 ? ok : bad)('forced', `sidebar click gives exactly 1 toast (${t.length})`);
      await p.locator('#bnav a, #bnav button').first().click().catch(() => {});
      for (const pth of ['/super-admin', '/super-admin/schools', '/super-admin/billing']) { await p.goto(L.APP + pth, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(1500); info('forced', `deep link ${pth} -> ${p.url().replace(L.APP, '')}`); }
      await p.goto(L.APP + '/super-admin/settings?forcePasswordChange=1', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500); await p.screenshot({ path: path.join(SHOTS, 'forced-sa-settings.png'), fullPage: true });
      const cards = await p.$$eval('#content .card', e => e.map(x => { const r = x.getBoundingClientRect(); return `${Math.round(r.left)}+${Math.round(r.width)}`; })); info('forced', `settings cards left+width: ${cards.join(' ; ')}`); const back = await p.locator('button:has-text("Back To Overview")').count(); info('forced', `Back To Overview present while forced: ${back}`);
      info('forced', `SA forced http>=400: ${JSON.stringify(s.http)} console: ${JSON.stringify(s.errs)}`); (s.http.length === 0 ? ok : bad)('forced', `SA forced: ${s.http.length} responses >= 400`);
      await s.c.close();
    }
    // ---- other role (admin of QA-Test School One): forced + shared regression ----
    const A = { id: I.A.id, campus: (await sb.from('campuses').select('id').eq('school_id', I.A.id).limit(1)).data[0]?.id }; const adminForced = 'qa-test-admin-forced@ilmchain.test'; await mkUser(adminForced, 'admin', A.id, A.campus, true);
    { const s = await session('/qa-test-school-one/login', adminForced); const p = s.p; await p.waitForTimeout(7000); info('forced-admin', `landing: ${p.url().replace(L.APP, '')}`); await p.waitForTimeout(2000); info('forced-admin', `http>=400: ${JSON.stringify(s.http)} console: ${JSON.stringify(s.errs)}`); (s.http.length === 0 ? ok : bad)('forced-admin', `admin forced: ${s.http.length} responses >= 400 (shellStore guides guard, shared file)`); await s.c.close(); }
    { const s = await session('/qa-test-school-one/login', 'qa-test-admin@ilmchain.test'); const p = s.p; await p.waitForTimeout(7000); info('admin', `landing: ${p.url().replace(L.APP, '')}`);
      // drawer focus return: find a button that opens a drawer on the admin home/students
      const cand = ['/admin/students', '/admin/staff', '/admin']; let done = false;
      for (const pth of cand) { await p.goto(L.APP + pth, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(2500); const btn = p.locator('#content button:has-text("Add")').first(); if (await btn.count()) { const label = (await btn.innerText()).trim(); await btn.click(); await p.waitForTimeout(700); const open = await p.locator('.drawer.open').count(); if (open) { await p.keyboard.press('Escape'); await p.waitForTimeout(700); const dis = p.locator('.modal.open button').filter({ hasText: /^Discard/ }); if (await dis.count()) await dis.first().click(); await p.waitForTimeout(500); const fo = await p.evaluate(() => (document.activeElement?.textContent || document.activeElement?.tagName || '').trim().slice(0, 30)); info('admin', `${pth}: opened by "${label}", after Esc focus on "${fo}"`); (fo.includes(label.slice(0, 6)) ? ok : bad)('admin', `drawer focus returns to opener (${fo})`); done = true; break; } } }
      if (!done) info('admin', 'no Add-drawer opener found on admin pages tried (NOT RUN)');
      // muted contrast sample: compute contrast of .muted-like texts on admin home
      const con = await p.evaluate(() => { const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); }; const pc = c => c.match(/[\d.]+/g).map(Number); const out = []; const seen = new Set(); document.querySelectorAll('#content *').forEach(e => { if (e.children.length || !e.textContent.trim()) return; const s = getComputedStyle(e); const fg = pc(s.color); let bgE = e, bg = [255, 255, 255]; for (; bgE; bgE = bgE.parentElement) { const b = pc(getComputedStyle(bgE).backgroundColor); if ((b[3] ?? 1) > 0.9) { bg = b; break; } } const l1 = lum(fg), l2 = lum(bg), cr = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05); const k = s.color + '|' + bg.join(); if (!seen.has(k)) { seen.add(k); out.push({ fg: s.color, bg: bg.slice(0, 3).join(','), cr: Math.round(cr * 100) / 100, fs: s.fontSize, t: e.textContent.trim().slice(0, 20) }); } }); return out.filter(x => x.cr < 4.5).slice(0, 10); });
      info('admin', `contrast < 4.5 on admin page (distinct fg/bg): ${JSON.stringify(con)}`); info('admin', `http>=400: ${JSON.stringify(s.http)} console: ${JSON.stringify(s.errs)}`); await s.c.close(); }
  } catch (e) { bad('sa3-forced', 'HARNESS ' + String(e.message).split('\n')[0]); }
  for (const id of mk) { await sb.from('profiles').delete().eq('id', id); await sb.auth.admin.deleteUser(id); } info('cleanup', `deleted ${mk.length} throwaway users`);
  await br.close();
})();
