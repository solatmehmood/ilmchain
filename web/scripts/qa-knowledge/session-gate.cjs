// Local only: a signed-out token or a turned-off role gets nothing from the database directly (tables, functions, storage).
const fs = require('fs'), path = require('path'); const W = path.resolve(__dirname, '../..');
const env = {}; for (const l of fs.readFileSync(W + '/.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const url = env.NEXT_PUBLIC_SUPABASE_URL, anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY; if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('local only');
const { createClient } = require(W + '/node_modules/@supabase/supabase-js'); const S = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
let failed = 0; const check = (ok, n) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + n); };
(async () => {
  const school = (await S.from('schools').insert({ name: 'QA Gate', slug: 'qa-gate-tmp', status: 'Active', principal_email: 'qa-gate-tmp@example.com', monthly_fee_pkr: 1000 }).select('id').single()); if (school.error) throw school.error; const sid = school.data.id; let uid;
  try {
    const campus = await S.from('campuses').insert({ school_id: sid, name: 'Main', slug: 'main' }).select('id').single(); if (campus.error) throw campus.error;
    const email = 'qa-gate-tmp@example.com', password = 'Tmp-' + Math.random().toString(36).slice(2) + '9!'; uid = (await S.auth.admin.createUser({ email, password, email_confirm: true })).data.user.id;
    const p = await S.from('profiles').upsert({ id: uid, role: 'admin', full_name: 'QA Gate', email, school_id: sid, campus_id: campus.data.id, is_active: true }); if (p.error) throw p.error;
    const signIn = async () => (await createClient(url, anon, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password })).data.session.access_token;
    const call = async (tok, method, p, body) => { const r = await fetch(url + p, { method, headers: { apikey: anon, authorization: 'Bearer ' + tok, 'content-type': 'application/json', prefer: 'return=representation' }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => null) }; };
    const got = r => r.s < 300 && Array.isArray(r.j) ? r.j.length : 0;
    const probe = async (tok, label, open) => {
      const campuses = await call(tok, 'GET', '/rest/v1/campuses?select=id'); check(open ? got(campuses) === 1 : got(campuses) === 0, `${label}: campuses ${campuses.s} rows ${got(campuses)}`);
      const fn = await call(tok, 'POST', '/rest/v1/rpc/sg_can_access_campus', { target_school_id: sid, target_campus_id: campus.data.id }); check(open ? fn.s === 200 : fn.s >= 400, `${label}: database function ${fn.s}`);
      const own = await call(tok, 'GET', `/rest/v1/profiles?select=id,schools(status)&id=eq.${uid}`); check(got(own) === 1 && own.j[0].schools, `${label}: own profile and school still readable`);
      if (!open) { const w = await call(tok, 'PATCH', `/rest/v1/profiles?id=eq.${uid}`, { full_name: 'Changed' }); check(w.s >= 400, `${label}: writing own profile refused (${w.s})`); }
    };
    const live = await signIn(); await probe(live, 'signed in', true);
    await S.from('schools').update({ enabled_roles: { admin: false } }).eq('id', sid); await probe(live, 'role off', false);
    await S.from('schools').update({ enabled_roles: {} }).eq('id', sid); await probe(live, 'role on again', true);
    await fetch(url + '/auth/v1/logout', { method: 'POST', headers: { apikey: anon, authorization: 'Bearer ' + live } }); await probe(live, 'signed out, old token', false);
    const list = await fetch(url + '/storage/v1/object/list/receipts', { method: 'POST', headers: { apikey: anon, authorization: 'Bearer ' + live, 'content-type': 'application/json' }, body: JSON.stringify({ prefix: '' }) }); const items = await list.json().catch(() => []); check(!Array.isArray(items) || items.length === 0, `old token: storage list ${list.status}`);
  } finally { if (uid) { await S.from('profiles').delete().eq('id', uid); await S.auth.admin.deleteUser(uid); } await S.from('campuses').delete().eq('school_id', sid); const d = await S.from('schools').delete().eq('id', sid); console.log('cleanup', d.error?.message || 'ok'); }
  console.log(failed ? failed + ' FAILED' : 'ALL PASS'); process.exit(failed ? 1 : 0);
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
