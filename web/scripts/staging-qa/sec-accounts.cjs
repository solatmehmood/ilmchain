// Step 5c: account states. Creates tagged throwaway auth users in stg-cap-growth through the admin API (no e-mail sent).
const path = require('path'), crypto = require('crypto'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('sec-accounts'); const S = L.serviceClient();
const { createClient } = require(path.join(L.WEB, 'node_modules/@supabase/supabase-js'));
(async () => {
  const sc = (await S.from('schools').select('id').eq('slug', 'stg-cap-growth').single()).data.id;
  const campus = (await S.from('campuses').select('id').eq('school_id', sc).eq('slug', 'campus-1').single()).data.id;
  const stamp = Date.now().toString(36), pw = 'Stg' + crypto.randomBytes(6).toString('hex') + '#7';
  const mkUser = async (tag, profile) => { const email = L.plus(`sec-${tag}-${stamp}`); const r = await S.auth.admin.createUser({ email, password: pw, email_confirm: true }); if (r.error) throw r.error;
    if (profile) { const p = await S.from('profiles').insert({ id: r.data.user.id, email, full_name: 'QA-STG ' + tag, school_id: sc, campus_id: campus, ...profile }); if (p.error) throw p.error; } return { email, id: r.data.user.id }; };
  // 1) what a self-registered account (no profile) can see: public signup is enabled
  const ghost = await mkUser('ghost'); const c = createClient(g.supa, L.env.STAGING_SUPABASE_ANON_KEY, { auth: { persistSession: false } }); await c.auth.signInWithPassword({ email: ghost.email, password: pw });
  const tables = ['schools','campuses','profiles','students','parent_students','attendance','exam_marks','fee_challans','fee_payments','fee_structures','discount_rules','payroll_slips','staff_salaries','expenses','assets','issues','notices','diary_entries','tests','online_classes','notification_logs','plan_configs','platform_settings','video_guides','classes_sections','class_subjects','academic_sessions','timetable_periods','syllabus_topics','monthly_activities','promotion_batches','student_enrollments','staff_attendance'];
  const seen = []; for (const t of tables) { const r = await c.from(t).select('*', { count: 'exact', head: true }); if (r.count) seen.push(`${t}=${r.count}`); }
  console.log('no-profile account reads:', seen.join(' ') || 'nothing');
  const w = []; for (const t of ['schools','profiles','students','issues','notices']) { const r = await c.from(t).insert(t === 'schools' ? {} : { school_id: sc }); if (!r.error || r.error.code !== '42501') w.push(`${t}:${r.error ? r.error.code : 'INSERTED'}`); }
  console.log('no-profile account writes not refused by RLS:', w.join(' ') || 'none');
  // 2) account states against the API
  const b = await L.launch();
  const login = async email => { const ctx = await L.newContext(b); await L.uiLogin(ctx, '/stg-cap-growth/login', email, pw).catch(() => {}); return ctx; };
  const probe = async (label, ctx) => { const r = await L.api(ctx, 'GET', '/api/admin/students'), x = await L.api(ctx, 'POST', '/api/admin/classes', {}); console.log(label, 'read', r.status, 'write', x.status, (r.json?.error || x.json?.error || '').slice(0, 70)); };
  const forced = await mkUser('forced', { role: 'admin', must_change_password: true }); await probe('forced-password user', await login(forced.email));
  const live = await mkUser('deact', { role: 'admin', must_change_password: false }); const cx = await login(live.email); await probe('active user (control)', cx);
  await S.from('profiles').update({ is_active: false }).eq('id', live.id); await new Promise(r => setTimeout(r, 9000)); await probe('same session after deactivation (+9s)', cx);
  U.save('stg-sec-note', live.email, pw); await b.close();
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
