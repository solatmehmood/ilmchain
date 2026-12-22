// School states on the throwaway school stg-cap-growth only: locked (blur / force sign-out), trial expiry, feature off.
// Writes sent by school users carry empty bodies (403 = blocked, 400 = would be accepted if valid). Original row is restored.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('lifecycle');
const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10), day = n => new Date(Date.parse(today) + n * 864e5).toISOString().slice(0, 10);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const S = L.serviceClient(); const school = (await S.from('schools').select('*').eq('slug', 'stg-cap-growth').single()).data;
  const keep = { status: school.status, lockout_mode: school.lockout_mode, trial_ends_at: school.trial_ends_at, features: school.features };
  const b = await L.launch(); const headers = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '' }; const out = [];
  const login = async (slug, u) => { const c = await L.newContext(b); await L.uiLogin(c, slug ? `/${slug}/login` : '/login', u.email, u.pw); return c; };
  const sa = await login(null, { email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD });
  const users = { admin: await login('stg-cap-growth', U.get('stg-cap-growth-admin1')), owner: await login('stg-cap-growth', U.get('stg-cap-growth-owner')) };
  const call = async (c, m, p, data) => { const r = await c.request.fetch(g.app + p, { method: m, headers: { ...headers, 'Content-Type': 'application/json' }, data, maxRedirects: 0, timeout: 60000 }); return [r.status(), (await r.text()).slice(0, 110)]; };
  const probe = async () => ({ read: await call(users.admin, 'GET', '/api/admin/classes'), write: await call(users.admin, 'POST', '/api/admin/expenses-assets', '{}'), ownerRead: await call(users.owner, 'GET', '/api/executive/overview'), ownerWrite: await call(users.owner, 'POST', '/api/notices', '{}'), fees: await call(users.admin, 'GET', '/api/accountant/challans'), page: await call(users.admin, 'GET', '/admin') });
  const states = [['baseline', {}], ['locked-blur', { status: 'Locked', lockout_mode: 'blur' }], ['locked-force-signout', { status: 'Locked', lockout_mode: 'force_signout' }], ['trial-ends-yesterday', { status: 'Trial', trial_ends_at: day(-1) }], ['trial-ends-today', { status: 'Trial', trial_ends_at: today }], ['fees-off', { status: keep.status, features: { ...keep.features, fees: false } }]];
  try {
    for (const [name, patch] of states) {
      let patched = [200, ''];
      if (name !== 'baseline') { patched = await call(sa, 'PATCH', `/api/super-admin/schools/${school.id}`, JSON.stringify(patch)); await sleep(11000); }
      const r = await probe();
      // Fresh sign-in under this state: what does a user see?
      let fresh; try { const c = await login('stg-cap-growth', U.get('stg-cap-growth-admin1')); const p = c.pages()[0]; await p.waitForTimeout(3000); fresh = { path: new URL(p.url()).pathname + new URL(p.url()).search, text: (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 260) }; await p.screenshot({ path: path.join(L.OUT, 'shots', `life-${name}.png`) }); await c.close(); } catch (e) { fresh = { error: e.message.split('\n')[0] }; }
      out.push({ name, patched: patched[0], r, fresh });
      console.log(name, 'patch', patched[0], Object.entries(r).map(([k, v]) => `${k}=${v[0]}`).join(' '), '| fresh:', JSON.stringify(fresh).slice(0, 330));
    }
  } finally {
    const { error } = await S.from('schools').update(keep).eq('id', school.id); console.log('restored', error ? error.message : JSON.stringify({ status: keep.status, trial: keep.trial_ends_at }));
    fs.writeFileSync(path.join(L.OUT, 'logs', 'lifecycle.json'), JSON.stringify(out, null, 1)); await b.close();
  }
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
