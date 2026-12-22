// Phase 1 seed sanity gate: counts, every seeded role signs in, tenant isolation through user JWTs (PostgREST), API timings at volume.
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs'); L.guard('p1-sanity'); const U = require('./users.cjs'); const svc = L.serviceClient(); const { createClient } = require(path.join(L.WEB, 'node_modules/@supabase/supabase-js'));
const res = (ok, id, msg) => L.log(ok ? 'PASS' : 'FAIL', id, msg);
const cnt = async (c, t, f) => { let q = c.from(t).select('*', { count: 'exact', head: true }); if (f) q = f(q); const r = await q; return r.error ? 'ERR ' + r.error.message : r.count; };
(async () => {
  const man = JSON.parse(fs.readFileSync(path.join(L.OUT, 'manifest.json')));
  const schools = (await svc.from('schools').select('id,slug,campuses(id,name)')).data; const out = {};
  for (const s of schools) { out[s.slug] = { students: await cnt(svc, 'students', q => q.eq('school_id', s.id)), challans: await cnt(svc, 'fee_challans', q => q.eq('school_id', s.id)), attendance: await cnt(svc, 'attendance', q => q.eq('school_id', s.id)), marks: await cnt(svc, 'exam_marks', q => q.eq('school_id', s.id)), profiles: await cnt(svc, 'profiles', q => q.eq('school_id', s.id)), tests: await cnt(svc, 'tests', q => q.eq('school_id', s.id)), diary: await cnt(svc, 'diary_entries', q => q.eq('school_id', s.id)) }; }
  man.sanity = { at: new Date().toISOString(), counts: out }; L.log('INFO', 'sanity-counts', JSON.stringify(out));
  const att = out.alhira.attendance, nov = []; for (const s of schools) { let tot = 0; for (let f = 0; ; f += 1000) { const r = await svc.from('attendance').select('att_date').eq('school_id', s.id).gte('att_date', '2026-11-01').lt('att_date', '2026-12-01').range(f, f + 999); tot += r.data.length; if (r.data.length < 1000) break; } nov.push(`${s.slug}:${tot}`); }
  res(true, 'sanity-volume', `Nov-2026 attendance rows per school ${nov.join(' ')} (>1000 cap: ${nov.every(x => +x.split(':')[1] > 1000)}); marks A ${out.alhira.marks} B ${out.roshan.marks}`);
  // role sign-in + isolation via user JWT
  const anon = () => createClient(L.env.STAGING_SUPABASE_URL, L.env.STAGING_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const users = [['alhira', 'alhira-owner'], ['alhira', 'alhira-admin1'], ['alhira', 'alhira-acct1'], ['alhira', 'alhira-teacher1'], ['alhira', 'alhira-fam1'], ['roshan', 'roshan-owner'], ['roshan', 'roshan-admin2'], ['roshan', 'roshan-acct1'], ['roshan', 'roshan-teacher1'], ['roshan', 'roshan-fam1'], ['roshan', 'roshan-par1'], ['alhira', 'alhira-par1']];
  const sid = Object.fromEntries(schools.map(s => [s.slug, s.id]));
  for (const [slug, tag] of users) { const u = U.get(tag); if (!u.pw) { res(false, 'sanity-' + tag, 'no stored credentials'); continue; } const c = anon(); const { data, error } = await c.auth.signInWithPassword({ email: u.email, password: u.pw }); if (error) { res(false, 'sanity-signin-' + tag, error.message); continue; }
    const other = slug === 'alhira' ? 'roshan' : 'alhira'; const own = await cnt(c, 'students', q => q.eq('school_id', sid[slug])), foreign = await cnt(c, 'students', q => q.eq('school_id', sid[other])), foreignCh = await cnt(c, 'fee_challans', q => q.eq('school_id', sid[other])), foreignProf = await cnt(c, 'profiles', q => q.eq('school_id', sid[other]));
    res(foreign === 0 && foreignCh === 0 && foreignProf === 0, 'sanity-isolation-' + tag, `signed in; own-school students visible ${own}; other school students/challans/profiles ${foreign}/${foreignCh}/${foreignProf}`); }
  // campus isolation: roshan admin2 (DHA) must not see Gulberg students
  const a2 = anon(); const u2 = U.get('roshan-admin2'); await a2.auth.signInWithPassword({ email: u2.email, password: u2.pw }); const rs = schools.find(s => s.slug === 'roshan'); const gul = rs.campuses.find(c => c.name === 'Gulberg').id, dha = rs.campuses.find(c => c.name === 'DHA Phase 5').id;
  const g = await cnt(a2, 'students', q => q.eq('campus_id', gul)), d = await cnt(a2, 'students', q => q.eq('campus_id', dha)); res(g === 0 && d > 0, 'sanity-campus-isolation', `DHA admin sees DHA students ${d}, Gulberg students ${g}`);
  // pooled users sign in
  for (const em of [L.plus('alhira-t1-1'), L.plus('roshan-acct2'), L.plus('roshan-par5')]) { const { error } = await anon().auth.signInWithPassword({ email: em, password: U.get('seedpool').pw }); res(!error, 'sanity-pool-signin', em.split('@')[0].slice(-22) + (error ? ' ' + error.message : ' ok')); }
  // timings at volume
  const b = await L.launch(); const T = []; const probe = [['alhira', 'alhira-admin1', ['/api/admin/students', '/api/admin/classes', '/api/accountant/challans?month=2026-12', '/api/accountant/payments', '/api/teacher/attendance?date=2026-12-18']], ['roshan', 'roshan-owner', ['/api/executive/overview', '/api/executive/campuses', '/api/executive/staff']], ['roshan', 'roshan-acct1', ['/api/accountant/challans?month=2026-12', '/api/accountant/payments', '/api/accountant/payroll?month=2026-11']]];
  for (const [slug, tag, paths] of probe) { const ctx = await U.session(b, slug, tag); for (const p of paths) { const ms = []; let st = 0; for (let i = 0; i < 5; i++) { const r = await L.api(ctx, 'GET', p); ms.push(r.ms); st = r.status; } ms.sort((a, z) => a - z); T.push(`${tag} ${p} ${st} median ${ms[2]}ms max ${ms[4]}ms`); } }
  T.forEach(t => L.log(/ 200 /.test(t) ? 'INFO' : 'FAIL', 'sanity-timing', t)); fs.writeFileSync(path.join(L.OUT, 'manifest.json'), JSON.stringify(man, null, 1)); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
