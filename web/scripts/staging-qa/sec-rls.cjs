// Step 5a: school / campus / family isolation straight against PostgREST with each role's own token.
// Writes are no-ops (a column set to its own value) or aimed at tagged throwaway rows in stg-cap-growth.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('sec-rls');
const { createClient } = require(path.join(L.WEB, 'node_modules/@supabase/supabase-js'));
const S = L.serviceClient(); const mk = () => createClient(L.env.STAGING_SUPABASE_URL || L.env.NEXT_PUBLIC_SUPABASE_URL, L.env.STAGING_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const SCOPED = ['academic_sessions','assets','attendance','campuses','class_subjects','classes_sections','diary_entries','discount_rules','exam_marks','expenses','fee_challans','fee_payments','fee_structures','issues','monthly_activities','notices','notification_logs','online_classes','parent_students','payroll_slips','profiles','promotion_batches','promotion_recommendations','staff_attendance','staff_salaries','student_enrollments','students','syllabus_topics','tests','timetable_period_times','timetable_periods','timetable_slots'];
const NOCAMPUS = ['academic_sessions','campuses','parent_students'];
const USERS = (process.env.SEC_USERS || 'roshan-owner,roshan-admin1,roshan-acct1,roshan-teacher1,roshan-fam1,alhira-owner,alhira-admin1,alhira-acct1,alhira-teacher1,alhira-fam1').split(',');
const out = { findings: [], checks: 0, refused: 0 }; const bad = m => { out.findings.push(m); console.log('FINDING', m); };
const must = async q => { const r = await q; if (r.error) throw new Error(r.error.message); return r.data; };
const ins = (t, row) => must(S.from(t).insert(row).select().single());

async function fixtures() { // rows for tables that were empty, so isolation has something to hide
  const sc = await must(S.from('schools').select('id').eq('slug', 'stg-cap-growth').single()); const cp = await must(S.from('campuses').select('id,slug').eq('school_id', sc.id));
  const campus = cp.find(c => c.slug === 'campus-1').id; const have = await must(S.from('syllabus_topics').select('id').eq('school_id', sc.id));
  if (have.length) return { school: sc.id, campus };
  const session = (await S.from('academic_sessions').select('id').eq('school_id', sc.id).eq('is_default', true).limit(1)).data?.[0]?.id
    || (await ins('academic_sessions', { school_id: sc.id, name: 'QA-STG 2026-27', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true })).id;
  const base = { school_id: sc.id, campus_id: campus, session_id: session };
  const cls = await ins('classes_sections', { ...base, grade: 'QA-STG', section: 'Z' });
  const stu = await ins('students', { ...base, class_id: cls.id, class_name: 'QA-STG-Z', full_name: 'QA-STG Victim', guardian_name: 'QA-STG Guardian', admission_no: 'QA-STG-SEC-1' });
  const cs = await ins('class_subjects', { ...base, class_id: cls.id, subject: 'QA-STG Maths' });
  const topic = await ins('syllabus_topics', { ...base, class_subject_id: cs.id, title: 'QA-STG topic' });
  await ins('topic_progress', { topic_id: topic.id });
  const per = await ins('timetable_periods', { ...base, position: 1, start_time: '08:00', end_time: '08:40' });
  await ins('timetable_period_times', { ...base, period_id: per.id, class_id: cls.id, day: 1, start_time: '08:00', end_time: '08:40' });
  await ins('timetable_slots', { ...base, class_id: cls.id, day: 1, period_id: per.id, class_subject_id: cs.id });
  await ins('monthly_activities', { ...base, billing_month: '2026-12', label: 'QA-STG activity', amount_pkr: 100 });
  const b = await ins('promotion_batches', { ...base }); await ins('promotion_items', { batch_id: b.id, student_id: stu.id, from_class: 'QA-STG-Z', action: 'repeat' });
  await ins('promotion_recommendations', { ...base, student_id: stu.id, action: 'repeat' });
  await ins('student_enrollments', { ...base, student_id: stu.id, class_name: 'QA-STG-Z', outcome: 'repeat' });
  await ins('fee_challans', { ...base, student_id: stu.id, challan_no: 'QA-STG-SEC-CH1', billing_month: '2026-12', due_date: '2026-12-10', tuition_pkr: 1000 });
  return { school: sc.id, campus };
}

(async () => {
  const fx = await fixtures();
  const schools = await must(S.from('schools').select('id,slug'));
  for (const tag of USERS) {
    const u = U.get(tag); const c = mk(); const l = await c.auth.signInWithPassword({ email: u.email, password: u.pw });
    if (l.error) { bad(`${tag}: sign-in failed ${l.error.message}`); continue; }
    const me = await must(S.from('profiles').select('id,role,school_id,campus_id,is_active').eq('id', l.data.user.id).single());
    const other = schools.filter(s => s.id !== me.school_id && ['alhira', 'roshan', 'stg-cap-growth'].includes(s.slug));
    // 1) read other schools
    for (const t of SCOPED) {
      const r = await c.from(t).select('school_id', { count: 'exact', head: true }).neq('school_id', me.school_id); out.checks++;
      if (r.error) out.refused++; else if (r.count) bad(`${tag} READS ${r.count} other-school rows of ${t}`);
      // other campus of own school (owner sees every campus by design; fee/staff rules per role)
      if (me.role !== 'group' && me.campus_id && !NOCAMPUS.includes(t)) { const x = await c.from(t).select('school_id', { count: 'exact', head: true }).eq('school_id', me.school_id).neq('campus_id', me.campus_id); out.checks++; if (x.count) bad(`${tag} (${me.role}) READS ${x.count} other-campus rows of ${t}`); }
    }
    for (const [t, col] of [['schools', 'id']]) { const r = await c.from(t).select(col, { count: 'exact', head: true }).neq(col, me.school_id); out.checks++; if (r.count) bad(`${tag} READS ${r.count} other ${t}`); }
    for (const t of ['platform_settings']) { const r = await c.from(t).select('*', { count: 'exact', head: true }); out.checks++; if (r.count) bad(`${tag} READS ${r.count} rows of ${t}`); }
    if (me.role === 'parent') { const kids = (await must(S.from('parent_students').select('student_id').eq('parent_id', me.id))).map(k => k.student_id);
      for (const [t, col] of [['students', 'id'], ['fee_challans', 'student_id'], ['fee_payments', 'student_id'], ['attendance', 'student_id'], ['exam_marks', 'student_id']]) { const r = await c.from(t).select(col, { count: 'exact', head: true }).not(col, 'in', `(${kids.join(',')})`); out.checks++; if (r.count) bad(`${tag} READS ${r.count} other families' rows of ${t}`); }
      for (const t of ['staff_salaries', 'payroll_slips', 'expenses']) { const r = await c.from(t).select('school_id', { count: 'exact', head: true }); out.checks++; if (r.count) bad(`${tag} (parent) READS ${r.count} rows of ${t}`); } }
    if (me.role === 'teacher') for (const t of ['staff_salaries', 'fee_payments', 'fee_challans', 'expenses']) { const r = await c.from(t).select('school_id', { count: 'exact', head: true }); out.checks++; if (r.count) bad(`${tag} (teacher) READS ${r.count} rows of ${t}`); }
    // 2) write into other schools: RLS is checked before NOT NULL, so 42501 = refused, anything else = RLS let it through
    for (const o of other) for (const t of SCOPED) { const r = await c.from(t).insert({ school_id: o.id }); out.checks++;
      if (!r.error) bad(`${tag} INSERTED into ${t} of ${o.slug}`); else if (r.error.code === '42501') out.refused++; else bad(`${tag} insert ${t} into ${o.slug}: RLS not the refusal (${r.error.code} ${r.error.message.slice(0, 80)})`); }
    for (const o of other) for (const t of SCOPED) { const r = await c.from(t).update({ school_id: o.id }).eq('school_id', o.id).select('school_id'); out.checks++; if (r.error) out.refused++; else if (r.data.length) bad(`${tag} UPDATE reaches ${r.data.length} rows of ${t} in ${o.slug}`); }
    for (const t of SCOPED.filter(t => t !== 'campuses')) { const r = await c.from(t).delete().eq('school_id', fx.school).select('school_id'); out.checks++; if (r.error) out.refused++; else if (r.data.length) bad(`${tag} DELETED ${r.data.length} throwaway rows of ${t}`); }
    // 3) own school: campus, and tables this role must never write
    if (me.role !== 'group' && me.campus_id) for (const t of SCOPED.filter(t => !NOCAMPUS.includes(t))) { const cps = await must(S.from('campuses').select('id').eq('school_id', me.school_id).neq('id', me.campus_id));
      for (const k of cps.slice(0, 1)) { const r = await c.from(t).update({ campus_id: k.id }).eq('school_id', me.school_id).eq('campus_id', k.id).select('school_id'); out.checks++; if (r.error) out.refused++; else if (r.data.length) bad(`${tag} (${me.role}) UPDATE reaches ${r.data.length} other-campus rows of ${t}`); } }
    const never = { parent: ['students', 'fee_challans', 'fee_payments', 'attendance', 'exam_marks', 'diary_entries', 'tests', 'notices', 'campuses', 'classes_sections'], teacher: ['students', 'fee_challans', 'fee_payments', 'payroll_slips', 'staff_salaries', 'expenses', 'campuses', 'notices'], accountant: ['attendance', 'exam_marks', 'diary_entries', 'campuses'], admin: ['campuses'], group: [] }[me.role] || [];
    for (const t of never) { const r = await c.from(t).update({ school_id: me.school_id }).eq('school_id', me.school_id).select('school_id'); out.checks++; if (r.error) out.refused++; else if (r.data.length) bad(`${tag} (${me.role}) CAN UPDATE ${r.data.length} own-school rows of ${t}`); }
    // 4) escalation on own profile
    for (const patch of [{ role: 'superadmin' }, { role: 'group' === me.role ? 'admin' : 'group' }, { school_id: fx.school }, { campus_id: fx.campus }]) {
      const r = await c.from('profiles').update(patch).eq('id', me.id).select('id'); out.checks++;
      const now = await must(S.from('profiles').select('role,school_id,campus_id').eq('id', me.id).single());
      if (Object.keys(patch).some(k => now[k] !== me[k])) { bad(`${tag} CHANGED own ${JSON.stringify(patch)} (reverted)`); await S.from('profiles').update({ role: me.role, school_id: me.school_id, campus_id: me.campus_id }).eq('id', me.id); } else out.refused++; }
    // 5) RPC with another school's ids
    const vch = await must(S.from('fee_challans').select('id').eq('challan_no', 'QA-STG-SEC-CH1').single()); const vst = await must(S.from('students').select('id').eq('admission_no', 'QA-STG-SEC-1').single());
    const rpc = async (f, a, leak) => { const r = await c.rpc(f, a); out.checks++; if (r.error) out.refused++; else if (leak(r.data)) bad(`${tag} RPC ${f} with foreign ids returned ${JSON.stringify(r.data).slice(0, 120)}`); };
    const some = d => !(d === null || d === false || d === 0 || (typeof d === 'object' && Object.keys(d).length === 0));
    await rpc('campus_attendance_summary', { p_school: fx.school, p_campus: fx.campus }, some);
    await rpc('sg_record_fee_payment', { p_challan: vch.id, p_amount: 1, p_method: 'Cash', p_date: '2026-12-22', p_receipt: 'QA-STG-SEC-R' }, d => some(d) && d.ok !== false && !d.error);
    for (const f of ['sg_parent_owns_student', 'sg_is_class_teacher_of']) await rpc(f, f === 'sg_parent_owns_student' ? { target_student_id: vst.id } : { p_student: vst.id }, some);
    await rpc('sg_alumni_move', { p_students: [vst.id], p_action: 'left' }, d => some(d) && d.moved !== 0);
    await rpc('sg_alumni_restore', { p_student: vst.id }, d => some(d) && d.ok !== false);
    const still = await must(S.from('students').select('status,is_active').eq('id', vst.id).single()); if (still.is_active === false) bad(`${tag} moved a foreign student to alumni`);
    const paid = await must(S.from('fee_challans').select('paid_pkr').eq('id', vch.id).single()); if (paid.paid_pkr) bad(`${tag} paid a foreign challan`);
    await c.auth.signOut();
    console.log(tag, me.role, 'done');
  }
  fs.writeFileSync(path.join(L.OUT, 'logs', process.env.SEC_OUT || 'sec-rls.json'), JSON.stringify(out, null, 1));
  console.log(`checks ${out.checks}, refused ${out.refused}, findings ${out.findings.length}`);
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
