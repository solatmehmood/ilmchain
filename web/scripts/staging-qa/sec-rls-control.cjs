// Controls for sec-rls.cjs: (a) a VALID foreign timetable slot must still be refused; (b) the rightful user's same no-op update reaches rows.
const path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('sec-ctl');
const { createClient } = require(path.join(L.WEB, 'node_modules/@supabase/supabase-js')); const S = L.serviceClient();
const as = async tag => { const u = U.get(tag); const c = createClient(L.env.STAGING_SUPABASE_URL || L.env.NEXT_PUBLIC_SUPABASE_URL, L.env.STAGING_SUPABASE_ANON_KEY, { auth: { persistSession: false } }); const r = await c.auth.signInWithPassword({ email: u.email, password: u.pw }); if (r.error) throw new Error(tag + ' ' + r.error.message); return [c, r.data.user.id]; };
(async () => {
  const sc = (await S.from('schools').select('id').eq('slug', 'stg-cap-growth').single()).data;
  const s = (await S.from('timetable_slots').select('*').eq('school_id', sc.id).limit(1).single()).data; const { id, created_at, ...row } = s; row.day = 3;
  for (const tag of ['roshan-owner', 'roshan-admin1', 'roshan-teacher1', 'roshan-fam1', 'alhira-admin1']) { const [c] = await as(tag); const r = await c.from('timetable_slots').insert(row).select('id'); console.log(tag, 'valid foreign slot:', r.error ? `${r.error.code} refused` : 'FINDING inserted'); }
  for (const [tag, t] of [['roshan-owner', 'students'], ['roshan-admin1', 'students'], ['roshan-admin1', 'classes_sections'], ['roshan-acct1', 'fee_challans'], ['roshan-teacher1', 'diary_entries'], ['roshan-teacher1', 'attendance']]) {
    const [c, me] = await as(tag); const p = (await S.from('profiles').select('school_id').eq('id', me).single()).data;
    const r = await c.from(t).update({ school_id: p.school_id }).eq('school_id', p.school_id).select('school_id'); console.log('control', tag, t, r.error ? r.error.code + ' ' + r.error.message.slice(0, 80) : r.data.length + ' rows'); }
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
