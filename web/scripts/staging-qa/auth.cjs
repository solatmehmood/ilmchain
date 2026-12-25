// Password flows on a throwaway accountant at stg-cap-growth (example.com address). The forgot-password form is only hit with an unknown address.
const fs = require('fs'), path = require('path'), crypto = require('crypto'); const L = require('./lib.cjs'); const g = L.guard('auth');
const headers = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '' };
(async () => {
  const S = L.serviceClient(), br = await L.launch(), out = []; const check = (n, ok, info = '') => { out.push({ n, ok: !!ok, info }); console.log(ok ? 'PASS' : 'FAIL', n, String(info).slice(0, 160)); };
  const pw = () => 'Aa1' + crypto.randomBytes(9).toString('hex'); const email = `qa-stg-auth-${Date.now().toString(36)}@example.com`; const p0 = pw(), p1 = pw(), p2 = pw();
  const school = (await S.from('schools').select('id').eq('slug', 'stg-cap-growth').single()).data.id; const campus = (await S.from('campuses').select('id').eq('school_id', school).limit(1).single()).data.id;
  const u = (await S.auth.admin.createUser({ email, password: p0, email_confirm: true, app_metadata: { role: 'accountant', school_id: school, campus_id: campus }, user_metadata: { full_name: 'QA-STG Auth Throwaway' } })).data.user;
  const up = await S.from('profiles').upsert({ id: u.id, email, full_name: 'QA-STG Auth Throwaway', role: 'accountant', school_id: school, campus_id: campus, must_change_password: true }); if (up.error) throw new Error(up.error.message);
  // A dropped page load on the tester's network is retried.
  const ctx = async () => { const c = await L.newContext(br, { viewport: { width: 1280, height: 800 } }); const np = c.newPage.bind(c); c.newPage = async () => { const p = await np(); const go = p.goto.bind(p); p.goto = async (u, o) => { for (let i = 1; ; i++) { try { return await go(u, o); } catch (e) { if (i === 4) throw e; console.log('  retry page load'); await p.waitForTimeout(8000); } } }; return p; }; return c; };
  const login = async (pass) => { const c = await ctx(); const p = await c.newPage(); await p.goto(g.app + '/stg-cap-growth/login', { waitUntil: 'networkidle' }); for (let i = 0; i < 4 && !(await p.locator('input[type=email]').count()); i++) { console.log('  no login form, reload:', (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 120)); await p.waitForTimeout(8000); await p.reload({ waitUntil: 'networkidle' }).catch(() => {}); } await p.fill('input[type=email]', email); await p.fill('input[type=password]', pass); await p.keyboard.press('Enter'); await p.waitForTimeout(8000); return { c, p, path: new URL(p.url()).pathname }; };
  const api = (c, m, url, data) => c.request.fetch(g.app + url, { method: m, headers: { ...headers, ...(data ? { 'Content-Type': 'application/json' } : {}) }, data: data ? JSON.stringify(data) : undefined, timeout: 90000 });
  try {
    const a = await login(p0); check('temporary password signs in and lands on settings', a.path.includes('settings'), a.path);
    const blocked = await api(a.c, 'GET', '/api/accountant/challans'); check('data API refused until password changed', blocked.status() === 403, blocked.status() + ' ' + (await blocked.text()).slice(0, 80));
    await a.p.goto(g.app + '/accountant/challans', { waitUntil: 'networkidle' }); await a.p.waitForTimeout(3000); check('other pages do not show school data', !/CH-20/.test(await a.p.locator('body').innerText()), new URL(a.p.url()).pathname);
    for (const [n, body] of [['short', { currentPassword: p0, newPassword: 'Ab1' }], ['no number', { currentPassword: p0, newPassword: 'abcdefghij' }], ['same as current', { currentPassword: p0, newPassword: p0 }], ['wrong current', { currentPassword: p2, newPassword: p1 }]]) { const r = await api(a.c, 'POST', '/api/auth/password', body); check(`password rule: ${n} refused`, r.status() === 400, r.status() + ' ' + (await r.text()).slice(0, 90)); }
    const b = await login(p0);
    const ch = await api(a.c, 'POST', '/api/auth/password', { currentPassword: p0, newPassword: p1 }); check('forced change accepted', ch.ok(), ch.status());
    const after = await api(a.c, 'GET', '/api/accountant/challans'); check('data API works after change', after.status() === 200, after.status());
    const other = await api(b.c, 'GET', '/api/accountant/challans'); check('second session signed in with the old password is ended', other.status() === 401 || other.status() === 403, other.status());
    const old = await login(p0); check('old password refused', old.path.endsWith('/login'), old.path);

    const token = (await S.auth.admin.generateLink({ type: 'recovery', email })).data.properties.hashed_token; const url = `${g.app}/reset-password?from=/stg-cap-growth/login&token_hash=${token}`;
    const r = await ctx(); const q = await r.newPage(); const open = async () => { await q.goto(url, { waitUntil: 'networkidle' }); await q.waitForTimeout(3000); };
    const submit = async (x) => { const f = q.locator('input[type=password]'); const n = await f.count(); for (let i = 0; i < n; i++) await f.nth(i).fill(x); await q.keyboard.press('Enter'); await q.waitForTimeout(6000); return (await q.locator('body').innerText()).replace(/\s+/g, ' '); };
    await open(); const t1 = await submit(p2); await q.screenshot({ path: path.join(L.OUT, 'shots', 'auth-reset.png') }); const n = await login(p2); check('reset link sets a new password', !n.path.endsWith('/login'), n.path + ' | ' + t1.slice(0, 80));
    await r.clearCookies(); await open(); const reused = (await q.locator('input[type=password]').count()) ? await submit(p1 + 'x') : (await q.locator('body').innerText()).replace(/\s+/g, ' '); const n2 = await login(p1 + 'x'); check('used reset link cannot be used again', n2.path.endsWith('/login'), reused.slice(0, 140));
    await S.from('profiles').update({ is_active: false }).eq('id', u.id); await new Promise(z => setTimeout(z, 10000)); const de = await api(n.c, 'GET', '/api/accountant/challans'); check('deactivated user refused within 10 s', de.status() === 403 || de.status() === 401, de.status());
    const unk = `qa-stg-nobody-${Date.now()}@example.com`; const codes = []; const anon = await ctx(); for (let i = 0; i < 12; i++) { const x = await api(anon, 'POST', '/api/auth/forgot-password', { email: unk, from: '/login' }); codes.push(x.status()); }
    check('forgot-password rate limited', codes.includes(429), codes.join());
  } finally { await S.from('profiles').update({ is_active: false }).eq('id', u.id); }
  fs.writeFileSync(path.join(L.OUT, 'logs', 'auth.json'), JSON.stringify({ email, out }, null, 1)); console.log(`checks ${out.length}, failed ${out.filter(x => !x.ok).length}`); await br.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
