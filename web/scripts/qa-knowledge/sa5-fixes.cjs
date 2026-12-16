// Round-4 fix regression (R4-01/02/03/05/07/09). WRITES to the local DB: run only under qa:run's snapshot/restore:
//   QA_EXTRA_ONLY=sa5-fixes.cjs ROLE=superadmin npm run qa:run
// Throwaway @ilmchain.test users only; no mail path.
const { guard } = require('./_guard.cjs'); guard('sa5-fixes');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info, chk } = L; const { chromium } = require(L.PW);
const fs = require('fs'); fs.mkdirSync(L.OUT, { recursive: true });
const mk = [];
async function mkUser(role, school, campus, forced) {
  const email = `qa-test-r5-${role}${forced ? '-forced' : ''}@ilmchain.test`;
  const { data, error } = await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: 'QA-Test ' + role, role } }); if (error) throw new Error(error.message);
  mk.push(data.user.id);
  const r = await sb.from('profiles').upsert({ id: data.user.id, school_id: school, campus_id: campus, role, full_name: 'QA-Test ' + role, email, title: role, must_change_password: forced, is_active: true }); if (r.error) throw new Error(role + ': ' + r.error.message);
  return { email, id: data.user.id };
}
const HOME = { superadmin: '/super-admin', group: '/executive', admin: '/admin', accountant: '/accountant', teacher: '/teacher', parent: '/parent' };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const session = async (loginPath, email) => {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); const errs = [], http = [];
    p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160))); p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 160)));
    p.on('response', r => { if (r.status() >= 400) http.push(`${r.status()} ${r.request().method()} ${r.url().replace(L.APP, '')}`); });
    await p.goto(L.APP + loginPath, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === email) break; }
    await p.fill('input[type=password]', L.TP); await p.keyboard.press('Enter');
    await p.waitForURL(u => !/login/.test(u.pathname), { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(6000);
    return { c, p, errs, http };
  };
  const api = (p, method, path, body) => p.evaluate(async ([m, u, x]) => { const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json' }, body: x }); return `${r.status} ${(await r.text()).slice(0, 200)}`; }, [method, path, JSON.stringify(body)]);
  const toasts = p => p.evaluate(() => [...document.querySelectorAll('.toast')].map(e => e.innerText.trim().replace(/\s+/g, ' ')));
  try {
    const { data: schools } = await sb.from('schools').select('id,slug,status,campuses(id)').is('deleted_at', null);
    const S = schools.find(s => s.status === 'Active' && s.campuses.length) || schools.find(s => s.campuses.length);
    const campus = S.campuses[0].id, login = `/${S.slug}/login`;
    await sb.from('schools').update({ status: 'Active', enabled_roles: null }).eq('id', S.id).then(r => r.error && info('setup', 'enabled_roles left as is'));
    // ---- R4-01 ----
    for (const role of ['admin', 'group']) {
      const u = await mkUser(role, S.id, role === 'group' ? null : campus, true);
      const s = await session(login, u.email);
      info('R4-01', `${role} landed ${s.p.url().replace(L.APP, '')}`);
      chk(/forcePasswordChange=1/.test(s.p.url()) && !s.http.length && !s.errs.length, 'R4-01', `${role} forced sign-in: 0 responses >= 400, 0 console errors`, `${role} forced sign-in: url=${s.p.url()} http=${JSON.stringify(s.http)} console=${JSON.stringify(s.errs)}`);
      s.http.length = 0; s.errs.length = 0;
      await s.p.reload({ waitUntil: 'networkidle' }); await s.p.waitForTimeout(4000);
      chk(!s.http.length && !s.errs.length, 'R4-01', `${role} forced hard reload: 0 responses >= 400, 0 console errors`, `${role} forced reload: http=${JSON.stringify(s.http)} console=${JSON.stringify(s.errs)}`);
      await sb.from('profiles').update({ must_change_password: false }).eq('id', u.id);
      const seen = []; s.p.on('response', r => { const x = r.url().replace(L.APP, ''); if (x.startsWith('/api/')) seen.push(`${r.status()} ${x}`); });
      await s.p.goto(L.APP + HOME[role], { waitUntil: 'networkidle' }); await s.p.waitForTimeout(6000);
      info('R4-01', `${role} after flag cleared: ${JSON.stringify(seen)}`);
      chk(seen.some(x => /^200 \/api\/(admin\/students|executive\/staff)/.test(x)), 'R4-01', `${role} data loads once the flag is cleared`, `${role} data did not load once the flag was cleared`);
      await s.c.close();
    }
    // ---- R4-07 anonymous ----
    {
      const c = await b.newContext(); const p = await c.newPage(); await p.goto(L.APP + '/login');
      for (const [n, body] of [['bad body', { newPassword: 'x' }], ['empty body', {}], ['valid body', { currentPassword: 'a', newPassword: 'Abcdef123' }]]) {
        const r = await api(p, 'POST', '/api/auth/password', body);
        chk(r.startsWith('401'), 'R4-07', `anonymous ${n}: ${r}`, `anonymous ${n}: ${r}`);
      }
      await c.close();
    }
    // ---- Super Admin items ----
    const sa = await mkUser('superadmin', null, null, false);
    const s = await session('/login', sa.email); const p = s.p;
    let r = await api(p, 'POST', '/api/auth/password', { newPassword: 'x' });
    chk(r.startsWith('400'), 'R4-07', `signed-in bad body: ${r}`, `signed-in bad body: ${r}`);
    for (const [url, code] of [['http://example.com/v', '400'], ['HTTP://example.com/v', '400'], ['https://youtu.be/abc123', '201']]) {
      r = await api(p, 'POST', '/api/super-admin/guides', { guide: { id: 'vg-qa-test-r5', role: 'admin', title: 'QA-Test r5', summary: 'QA-Test', duration: '1:00', videoUrl: url } });
      chk(r.startsWith(code), 'R4-02', `POST ${url}: ${r}`, `POST ${url} expected ${code}: ${r}`);
    }
    r = await api(p, 'PATCH', '/api/super-admin/guides', { id: 'vg-qa-test-r5', guide: { videoUrl: 'http://example.com/v' } });
    chk(r.startsWith('400'), 'R4-02', `PATCH http: ${r}`, `PATCH http: ${r}`);
    await p.goto(L.APP + '/super-admin/guides', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    await p.locator('#content button:has-text("Add Video Guide")').first().click(); await p.waitForTimeout(900);
    const d = p.locator('.drawer.open');
    await d.locator('input[type=text], input:not([type])').first().fill('QA-Test r5 ui');
    const dur = d.locator('input[placeholder*=":"]').first(); if (await dur.count()) await dur.fill('1:30');
    await d.locator('textarea').first().fill('QA-Test summary');
    await d.locator('input[placeholder*="youtu"]').fill('http://example.com/v');
    await d.locator('.btn-primary').last().click(); await p.waitForTimeout(900);
    let t = await d.innerText();
    chk(/The video link must start with https:\/\//.test(t), 'R4-02', 'UI http link: inline error, drawer stays open', `UI http link: ${t.replace(/\s+/g, ' ').slice(-300)}`);
    // R4-03
    await p.goto(L.APP + '/super-admin/settings', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    const ph = p.locator('#sg-prof-phone'), save = p.locator('#content button:has-text("Save Changes")');
    const stored = async () => (await sb.from('profiles').select('phone').eq('id', sa.id).single()).data.phone;
    for (const v of ['abc', '<script>x</script>', '123456', '-------', '12.345.678']) {
      const before = await stored();
      await ph.fill(v); await save.click(); await p.waitForTimeout(900);
      t = await p.locator('#content').innerText(); const ts = await toasts(p);
      chk(t.includes('Enter a valid phone number') && !ts.length && (await stored()) === before, 'R4-03', `UI "${v}": inline error, no toast, DB unchanged`, `UI "${v}": error=${t.includes('Enter a valid phone number')} toasts=${JSON.stringify(ts)} stored=${await stored()}`);
      if (v === 'abc') await p.screenshot({ path: L.OUT + '/after-r03-phone-error.png' });
    }
    for (const [v, code] of [['abc', '400'], ['   ab   ', '400'], ['1'.repeat(41), '400']]) {
      r = await api(p, 'PATCH', '/api/auth/me', { phone: v });
      chk(r.startsWith(code), 'R4-03', `API phone ${JSON.stringify(v)}: ${r}`, `API phone ${JSON.stringify(v)} expected ${code}: ${r}`);
    }
    for (const v of ['+92 (300) 123-4567', '1234567', '']) {
      await ph.fill(v); await save.click(); await p.waitForTimeout(2500);
      await p.goto(L.APP + '/super-admin/settings', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
      const shown = await ph.inputValue(), db = (await stored()) || '';
      chk(shown === v && db === v, 'R4-03', `UI ${JSON.stringify(v)} saved and shown after reload`, `UI ${JSON.stringify(v)}: db=${JSON.stringify(db)} shown after reload=${JSON.stringify(shown)}`);
    }
    // R4-09
    await p.goto(L.APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    const posts = []; p.on('request', q => q.method() === 'POST' && q.url().includes('/api/super-admin/schools') && posts.push(q.url()));
    await p.locator('#content button:has-text("Add School")').first().click(); await p.waitForTimeout(900);
    const a = p.locator('.drawer.open');
    await a.locator('button:has-text("Multi-Campus Network")').click(); await p.waitForTimeout(400);
    const cc = a.locator('input[name=campCount]');
    chk((await cc.inputValue()) === '' && (await cc.getAttribute('placeholder')) === 'e.g. 5', 'R4-09', 'opens empty with placeholder "e.g. 5"', `value=${await cc.inputValue()} placeholder=${await cc.getAttribute('placeholder')}`);
    await a.locator('input[type=text]').first().fill('QA-Test r5 school');
    await a.locator('input[name=city]').fill('Karachi');
    await a.locator('input[type=email]').first().fill('qa-test-r5-principal@ilmchain.test');
    const sub = a.locator('button.btn-primary').last();
    for (const [v, msg] of [['', 'Enter the number of campuses, from 1 to 30.'], ['0', 'Number of campuses must be a whole number from 1 to 30.'], ['31', 'Number of campuses must be a whole number from 1 to 30.'], ['2.5', 'Number of campuses must be a whole number from 1 to 30.'], ['-3', 'Number of campuses must be a whole number from 1 to 30.']]) {
      await cc.fill(v); await sub.click(); await p.waitForTimeout(900);
      t = await a.innerText();
      chk(t.includes(msg) && !posts.length, 'R4-09', `campuses ${JSON.stringify(v)}: "${msg}", no POST`, `campuses ${JSON.stringify(v)}: posts=${posts.length} text=${t.replace(/\s+/g, ' ').slice(-300)}`);
    }
    await s.c.close();
    // ---- R4-05, every role ----
    const users = { superadmin: { email: sa.email } };
    for (const role of ['group', 'admin', 'accountant', 'teacher', 'parent']) {
      if (role === 'group' || role === 'admin') { users[role] = { email: `qa-test-r5-${role}-forced@ilmchain.test` }; continue; }
      users[role] = await mkUser(role, S.id, campus, false);
    }
    for (const role of Object.keys(HOME)) {
      const x = await session(role === 'superadmin' ? '/login' : login, users[role].email); const q = x.p;
      if (!new URL(q.url()).pathname.startsWith(HOME[role])) { bad('R4-05', `${role}: did not reach its portal (${q.url().replace(L.APP, '')})`); await x.c.close(); continue; }
      const state = () => q.evaluate(() => { const e = document.querySelector('.sidebar').getBoundingClientRect(); return `sb ${Math.round(e.left)}..${Math.round(e.right)} pad ${getComputedStyle(document.querySelector('.main')).paddingLeft} scrim ${getComputedStyle(document.querySelector('.scrim')).display}`; });
      for (const w of [641, 768, 900]) {
        await q.setViewportSize({ width: w, height: 900 }); await q.waitForTimeout(700);
        const closed = await state();
        const spill = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        chk(spill <= 1, 'R4-05', `${role} ${w}: home page has no horizontal overflow`, `${role} ${w}: home page overflows horizontally by ${spill}px`);
        const open = async () => { await q.locator('.menu-toggle').click(); await q.waitForTimeout(700); return state(); };
        const opened = await open();
        if (w === 768 && role === 'superadmin') await q.screenshot({ path: L.OUT + '/after-r05-open-768.png' });
        await q.keyboard.press('Escape'); await q.waitForTimeout(700); const esc = await state();
        await open(); await q.mouse.click(w - 20, 500); await q.waitForTimeout(700); const scrim = await state();
        await open(); await q.locator('.sidebar a.nav-item').first().click(); await q.waitForTimeout(1500); const nav = await state();
        const off = v => /sb -300\.\.0 pad 0px scrim none/.test(v);
        chk(off(closed) && /sb 0\.\.248 pad 0px scrim block/.test(opened) && off(esc) && off(scrim) && off(nav), 'R4-05', `${role} ${w}: closed off-screen, Menu opens overlay + scrim, Esc / scrim / nav close`, `${role} ${w}: closed[${closed}] open[${opened}] esc[${esc}] scrim[${scrim}] nav[${nav}]`);
      }
      await q.setViewportSize({ width: 901, height: 900 }); await q.waitForTimeout(700); info('R4-05', `${role} 901: ${await state()}`);
      await q.setViewportSize({ width: 640, height: 900 }); await q.waitForTimeout(700); info('R4-05', `${role} 640: ${await state()}`);
      await x.c.close();
    }
  } catch (e) { bad('sa5-fixes', 'HARNESS ' + String(e.message).split('\n').slice(0, 4).join(' | ')); }
  for (const id of mk) { await sb.from('profiles').delete().eq('id', id); await sb.auth.admin.deleteUser(id); }
  await b.close();
  console.log(`SUMMARY sa5-fixes: pass=${L.res.PASS} findings=${L.res.FINDING}`);
})();
