// A signed-in identity with no profile (what public signup would give): what can it read or call? The user is removed afterwards.
const L = require('./lib.cjs'); L.guard('stranger'); const S = L.serviceClient(); const crypto = require('crypto'), fs = require('fs'), path = require('path');
(async () => {
  const email = L.plus('stranger-' + Date.now()), password = 'Qa' + crypto.randomBytes(8).toString('hex') + '7';
  const u = await S.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { role: 'superadmin' } });
  if (u.error) throw new Error(u.error.message);
  try {
    const c = L.anonClient(); const s = await c.auth.signInWithPassword({ email, password }); if (s.error) throw new Error(s.error.message);
    const spec = await (await fetch(L.env.STAGING_SUPABASE_URL + '/rest/v1/', { headers: { apikey: L.env.STAGING_SUPABASE_SERVICE_ROLE_KEY } })).json();
    const tables = Object.keys(spec.paths).filter(p => p !== '/' && !p.startsWith('/rpc/')).map(p => p.slice(1));
    const seen = []; for (const t of tables) { const r = await c.from(t).select('*').limit(3); if (r.data?.length) seen.push(t + ':' + r.data.length); }
    const ins = await c.from('schools').insert({ slug: 'qa-stranger', name: 'x' }); const prof = await c.from('profiles').insert({ id: u.data.user.id, role: 'superadmin', full_name: 'x', email });
    L.log(!seen.length && ins.error && prof.error ? 'PASS' : 'FAIL', 'stranger', `${tables.length} tables; rows visible: ${seen.join(', ') || 'none'}; insert school ${ins.error ? 'refused' : 'ALLOWED'}; self-made super admin profile ${prof.error ? 'refused' : 'ALLOWED'}`);
  } finally { const d = await S.auth.admin.deleteUser(u.data.user.id); L.log('INFO', 'stranger', 'test user removed: ' + !d.error); }
})().catch(e => { console.error(e.message); process.exit(1); });
