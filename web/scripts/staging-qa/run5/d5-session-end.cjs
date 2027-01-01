// An ended session returns every role to its login page with one message; Owner history is 12 months; guide cards load.
// School test accounts are revoked on the server; Super Admin only loses this browser's cookies. Refused writes save nothing.
const { L, logins, wait } = require('./common.cjs'); const g = L.guard('d5-session');
const { createClient } = require(L.WEB + '/node_modules/@supabase/supabase-js');
const click = (p, sel, re) => p.locator(sel, re ? { hasText: re } : undefined).first().click({ timeout: 8000 });
const saveAll = async p => { await click(p, 'button:visible', /Mark All Present/i); await wait(500); await click(p, 'button:visible', /Save/); };
const ACTS = [
  ['A_ADMIN1', '/admin/attendance', saveAll],
  ['A1_T1', '/teacher/attendance', saveAll],
  ['A1_P1', '/parent/complaints', p => click(p, '#content button:visible', /Submit/)],
  ['A_OWNER', '/owner/notices', async p => { await click(p, '#content button:visible', /New|Announce|Post|Send|Add/i); await wait(1200); const d = p.locator('.drawer.open').last(); for (const i of await d.locator('input:not([type]):visible, input[type=text]:visible, textarea:visible').all()) await i.fill('Session check'); await d.locator('button[type=submit], button.btn-primary').last().click({ timeout: 600 }).catch(() => {}); }],
  ['A_ACCT1', '/accountant/settings', p => click(p, 'button:visible', /Save Changes/)],
  ['SA', '/super-admin/settings', p => click(p, 'button:visible', /Save Changes/)],
];
(async () => {
  const u = logins(); const b = await L.launch(); const only = process.argv[2];
  for (const [key, url, act] of ACTS.filter(a => !only || only.split(',').includes(a[0]))) {
    const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const email = key === 'SA' ? L.env.STAGING_SA_EMAIL : u[key + '_EMAIL']; const pw = key === 'SA' ? L.env.STAGING_SA_PASSWORD : u[key + '_PW'];
      const { page: p } = await L.uiLogin(c, key === 'SA' ? '/login' : '/crescent-model/login', email, pw);
      await p.goto(g.app + url, { waitUntil: 'networkidle', timeout: 60000 }); await wait(6000);
      if (key === 'A_OWNER') {
        const o = (await L.api(c, 'GET', '/api/executive/overview')).json; const list = Object.values(o?.campusStats || o?.campuses || {});
        L.log(list.length && list.every(x => x.months?.length === 12) ? 'PASS' : 'FAIL', 'd5-session', `owner history months per campus: ${list.map(x => x.months?.length)}`);
        await p.goto(g.app + '/owner/guides', { waitUntil: 'networkidle' }); await wait(5000);
        L.log((await p.locator('.vg-card video').count()) > 0 ? 'PASS' : 'FAIL', 'd5-session', `guides: ${await p.locator('.vg-card').count()} cards, ${await p.locator('.vg-card video').count()} thumbnails`);
        await p.goto(g.app + url, { waitUntil: 'networkidle' }); await wait(5000);
      }
      if (key === 'SA') await c.clearCookies();
      else { const k = createClient(g.supa, L.env.STAGING_SUPABASE_ANON_KEY, { auth: { persistSession: false } }); const r = await k.auth.signInWithPassword({ email, password: pw }); if (r.error) throw r.error; await k.auth.signOut({ scope: 'global' }); }
      await wait(500); await act(p).catch(() => {}); const seen = new Set();
      for (let i = 0; i < 25; i++) { await wait(300); for (const t of await p.getByText(/session (ended|has ended)|Unauthorized/i).allInnerTexts()) seen.add(t.trim()); }
      const at = new URL(p.url()).pathname;
      L.log(at.endsWith('/login') && [...seen].join() === 'Your session ended. Sign in again.' ? 'PASS' : 'FAIL', 'd5-session', `${key}: at ${at}; messages ${JSON.stringify([...seen])}`);
      if (key === 'A_ADMIN1') { await p.fill('input[type=email]', email); await p.fill('input[type=password]', pw); await p.keyboard.press('Enter'); await p.waitForURL(x => !x.pathname.endsWith('/login'), { timeout: 45000 }); await p.goto(g.app + url, { waitUntil: 'networkidle' }); await wait(6000);
        L.log((await p.locator('tr').count()) > 1 ? 'PASS' : 'FAIL', 'd5-session', `sign in again, same tab: ${await p.locator('tr').count()} rows`); }
    } catch (e) { L.log('FAIL', 'd5-session', `${key}: ${e.message.split('\n')[0]}`); }
    await c.close();
  }
  await b.close();
})();
