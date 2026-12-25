// Every trigger and RPC with an allowed and a refused case. The school, users and rows exist only inside ONE rolled-back transaction.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'); const L = require('./lib.cjs'); L.guard('db-func-probe'); L.need(['STAGING_DB_URL']);
const u = new URL(L.env.STAGING_DB_URL); const env = { ...process.env, PGHOST: u.hostname, PGPORT: u.port, PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: u.pathname.slice(1) };
const id = n => `'00000000-0000-4000-a000-${String(n).padStart(12, '0')}'`;
const [SCH, CAM, SES, C1, C2, P1, P2, CS1, CS2, ST1, ST2, CH1, CH2, SL1, SL2, SLO] = Array.from({ length: 16 }, (_, i) => id(100 + i));
const who = { owner: [1, 'group'], admin: [2, 'admin'], acct: [3, 'accountant'], teacher: [4, 'teacher'], parent: [5, 'parent'], teacher2: [6, 'teacher'] };
const U = k => id(who[k][0]);
const setup = `
insert into schools(id,slug,name,city,principal_email,plan,monthly_fee_pkr,student_limit,status) values(${SCH},'qa-probe-tx','QA Probe','Lahore','probe@example.com','Growth',1,50,'Active');
insert into campuses(id,school_id,slug,name,city,head_name) values(${CAM},${SCH},'main','Main','Lahore','');
insert into academic_sessions(id,school_id,name,start_date,end_date,is_default) values(${SES},${SCH},'2026-27','2026-04-01','2027-03-31',true);
${Object.entries(who).map(([k, [n, r]]) => `insert into auth.users(id,instance_id,aud,role,email,raw_app_meta_data) values(${id(n)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated','probe-${k}@example.com',jsonb_build_object('role','${r}','school_id',${SCH},'campus_id',${r === 'group' ? 'null' : CAM}));
insert into profiles(id,school_id,campus_id,role,full_name,email,is_active,must_change_password) values(${id(n)},${SCH},${r === 'group' ? 'null' : CAM},'${r}','QA ${k}','probe-${k}@example.com',true,false) on conflict (id) do update set school_id=excluded.school_id,campus_id=excluded.campus_id,role=excluded.role,must_change_password=false;`).join('\n')}
insert into classes_sections(id,school_id,campus_id,session_id,grade,section,teacher_id,capacity) values(${C1},${SCH},${CAM},${SES},'Class One','A',${U('teacher')},30),(${C2},${SCH},${CAM},${SES},'Class Two','A',null,30);
insert into timetable_periods(id,school_id,campus_id,session_id,position,label,start_time,end_time,is_break) values(${P1},${SCH},${CAM},${SES},1,'P1','08:00','08:40',false),(${P2},${SCH},${CAM},${SES},2,'P2','08:40','09:20',false);
insert into class_subjects(id,school_id,campus_id,session_id,class_id,subject,teacher_id) values(${CS1},${SCH},${CAM},${SES},${C1},'Math',${U('teacher')}),(${CS2},${SCH},${CAM},${SES},${C2},'Urdu',null);
insert into timetable_slots(id,school_id,campus_id,session_id,class_id,day,period_id,class_subject_id) values(${SLO},${SCH},${CAM},${SES},${C1},1,${P1},${CS1});
insert into students(id,admission_no,school_id,campus_id,session_id,class_id,class_name,full_name,guardian_name,is_active) values(${ST1},'P-1',${SCH},${CAM},${SES},${C1},'Class One-A','Probe One','G',true),(${ST2},'P-2',${SCH},${CAM},${SES},${C1},'Class One-A','Probe Two','G',true);
insert into attendance(school_id,campus_id,session_id,student_id,att_date,status) values(${SCH},${CAM},${SES},${ST1},'2026-12-01','Present');
insert into fee_challans(id,challan_no,school_id,campus_id,session_id,student_id,billing_month,due_date,tuition_pkr,paid_pkr,status) values(${CH1},'PROBE-1',${SCH},${CAM},${SES},${ST1},'2026-11','2026-11-10',1000,0,'Unpaid'),(${CH2},'PROBE-2',${SCH},${CAM},${SES},${ST2},'2026-11','2026-11-10',1000,400,'Partial');
insert into payroll_slips(id,slip_no,school_id,campus_id,session_id,staff_id,payroll_month,base_salary_pkr,net_payable_pkr,status) values(${SL1},'PR-1',${SCH},${CAM},${SES},${U('teacher')},'2026-11',1000,1000,'Draft'),(${SL2},'PR-2',${SCH},${CAM},${SES},${U('acct')},'2026-11',1000,1000,'Draft');`;
const approved = `insert into promotion_batches(id,school_id,campus_id,session_id,status,created_by,approved_by,submitted_at,approved_at) values(${id(200)},${SCH},${CAM},${SES},'approved',${U('admin')},${U('admin')},now(),now()); insert into promotion_items(batch_id,student_id,from_class,action,to_class) select ${id(200)},id,class_name,'promote','Class Two-A' from students where school_id=${SCH};`;
const left = `update students set is_active=false,status='left',left_on=current_date where id=${ST2};`;
const items = `(select jsonb_agg(jsonb_build_object('student_id',id,'action','promote','to_class','Class Two-A')) from students where school_id=${SCH} and is_active)`;
const slot = (i, cls, day, per, cs) => `insert into timetable_slots(id,school_id,campus_id,session_id,class_id,day,period_id,class_subject_id) values(${id(i)},${SCH},${CAM},${SES},${cls},${day},${per},${cs})`;
const ptime = (s, e) => `insert into timetable_period_times(school_id,campus_id,session_id,period_id,class_id,day,start_time,end_time,skip) values(${SCH},${CAM},${SES},${P2},${C1},1,'${s}','${e}',false)`;
const slipIns = st => `insert into payroll_slips(slip_no,school_id,campus_id,session_id,staff_id,payroll_month,base_salary_pkr,net_payable_pkr,status) values('PR-N',${SCH},${CAM},${SES},${U('teacher2')},'2026-11',1,1,'${st}')`;
const sal = who_ => `insert into staff_salaries(school_id,campus_id,staff_id,base_salary_pkr,allowances_pkr,default_deduction_pkr,working_days_per_month) values(${SCH},${CAM},${U(who_)},1,0,0,26)`;
const pay = (amt) => `select sg_record_fee_payment(${CH1},${amt},'Cash','2026-12-01','PR-REC',null,false)`;
// [object, case, identity, expectation: 'ok' | 'no' (refused: error or 0 rows), sql, extra fixture]
const T = 'trigger:', F = 'function:';
const cases = [
  [T + 'class_subjects.trg_class_subject_teacher_guard', 'teacher without clash', 'admin', 'ok', `update class_subjects set teacher_id=${U('teacher2')} where id=${CS2}`],
  [T + 'class_subjects.trg_class_subject_teacher_guard', 'teacher clash', 'admin', 'no', `update class_subjects set teacher_id=${U('teacher')} where id=${CS2}`, slot(201, C2, 1, P1, CS2) + ';'],
  [T + 'fee_challans.sg_guard_fee_challan_money', 'edit discount', 'acct', 'ok', `update fee_challans set discount_amount_pkr=100 where id=${CH1}`],
  [T + 'fee_challans.sg_guard_fee_challan_money', 'hand-edit paid amount', 'acct', 'no', `update fee_challans set paid_pkr=900 where id=${CH1}`],
  [T + 'fee_challans.sg_guard_fee_challan_money', 'delete paid voucher', 'acct', 'no', `delete from fee_challans where id=${CH2}`],
  [T + 'payroll_slips.sg_guard_payroll_slip', 'new draft', 'acct', 'ok', slipIns('Draft')],
  [T + 'payroll_slips.sg_guard_payroll_slip', 'new slip already approved', 'acct', 'no', slipIns('Approved')],
  [T + 'payroll_slips.sg_guard_payroll_slip', 'pay a draft', 'acct', 'no', `update payroll_slips set status='Paid' where id=${SL1}`],
  [T + 'payroll_slips.sg_guard_payroll_slip', 'own payslip', 'acct', 'no', `update payroll_slips set bonus_pkr=5 where id=${SL2}`],
  [T + 'profiles.trg_enforce_profile_guards', 'owner renames a teacher', 'owner', 'ok', `update profiles set full_name='x' where id=${U('teacher')}`],
  [T + 'profiles.trg_enforce_profile_guards', 'admin promotes to owner', 'admin', 'no', `update profiles set role='group' where id=${U('teacher')}`],
  [T + 'profiles.trg_enforce_profile_guards', 'self role change', 'teacher', 'no', `update profiles set role='admin' where id=${U('teacher')}`],
  [T + 'profiles.trg_enforce_profile_guards', 'last campus admin deactivated', 'owner', 'no', `update profiles set is_active=false where id=${U('admin')}`],
  [T + 'staff_salaries.sg_guard_staff_salary_self', 'salary of another', 'acct', 'ok', sal('teacher')],
  [T + 'staff_salaries.sg_guard_staff_salary_self', 'own salary', 'acct', 'no', sal('acct')],
  [T + 'students.trg_enforce_student_cap', 'under the limit', 'admin', 'ok', `insert into students(admission_no,school_id,campus_id,session_id,class_name,full_name,guardian_name,is_active) values('P-3',${SCH},${CAM},${SES},'Class One-A','Three','G',true)`],
  [T + 'students.trg_enforce_student_cap', 'over the limit', 'admin', 'no', `insert into students(admission_no,school_id,campus_id,session_id,class_name,full_name,guardian_name,is_active) values('P-3',${SCH},${CAM},${SES},'Class One-A','Three','G',true)`, `update schools set student_limit=2 where id=${SCH};`],
  [T + 'timetable_period_times.trg_period_times_guard', 'free time', 'admin', 'ok', ptime('10:00', '10:40')],
  [T + 'timetable_period_times.trg_period_times_guard', 'overlapping time', 'admin', 'no', ptime('08:10', '08:50')],
  [T + 'timetable_periods.trg_period_default_times_guard', 'move later', 'admin', 'ok', `update timetable_periods set start_time='09:30',end_time='10:00' where id=${P2}`],
  [T + 'timetable_periods.trg_period_default_times_guard', 'move onto period 1', 'admin', 'no', `update timetable_periods set start_time='08:10',end_time='08:50' where id=${P2}`],
  [T + 'timetable_slots.trg_timetable_slot_guard', 'valid lesson', 'admin', 'ok', slot(202, C1, 2, P1, CS1)],
  [T + 'timetable_slots.trg_timetable_slot_guard', 'subject of another class', 'admin', 'no', slot(203, C1, 3, P1, CS2)],
  [T + 'timetable_slots.trg_timetable_slot_guard', 'teacher clash', 'admin', 'no', slot(204, C2, 1, P1, CS2), `update class_subjects set teacher_id=${U('teacher2')} where id=${CS2}; update class_subjects set teacher_id=${U('teacher')} where id=${CS2};`],
  [F + 'sg_record_fee_payment', 'accountant records', 'acct', 'ok', pay(500)],
  [F + 'sg_record_fee_payment', 'teacher refused', 'teacher', 'no', pay(500)],
  [F + 'sg_record_fee_payment', 'overpayment refused', 'acct', 'no', pay(5000)],
  [F + 'sg_principal_set_accountant_salary', 'owner sets', 'owner', 'ok', `select sg_principal_set_accountant_salary(${U('acct')},1000,0,0,26)`],
  [F + 'sg_principal_set_accountant_salary', 'admin refused', 'admin', 'no', `select sg_principal_set_accountant_salary(${U('acct')},1000,0,0,26)`],
  [F + 'sg_principal_payslip_action', 'owner approves', 'owner', 'ok', `select sg_principal_payslip_action(${SL2},'approve',null,null)`],
  [F + 'sg_principal_payslip_action', 'accountant refused', 'acct', 'no', `select sg_principal_payslip_action(${SL2},'approve',null,null)`],
  [F + 'sg_alumni_move', 'admin moves', 'admin', 'ok', `select sg_alumni_move(array[${ST2}]::uuid[],'left')`],
  [F + 'sg_alumni_move', 'teacher refused', 'teacher', 'no', `select sg_alumni_move(array[${ST2}]::uuid[],'left')`],
  [F + 'sg_alumni_restore', 'admin restores', 'admin', 'ok', `select sg_alumni_restore(${ST2})`, left],
  [F + 'sg_alumni_restore', 'accountant refused', 'acct', 'no', `select sg_alumni_restore(${ST2})`, left],
  [F + 'sg_promotion_recommend', 'class teacher', 'teacher', 'ok', `select sg_promotion_recommend(${ST1},'promote','')`],
  [F + 'sg_promotion_recommend', 'other teacher refused', 'teacher2', 'no', `select sg_promotion_recommend(${ST1},'promote','')`],
  [F + 'sg_promotion_save', 'admin submits', 'admin', 'ok', `select sg_promotion_save(${items},true)`],
  [F + 'sg_promotion_save', 'owner refused', 'owner', 'no', `select sg_promotion_save(${items},true)`],
  [F + 'sg_promotion_reopen', 'admin reopens', 'admin', 'ok', `select sg_promotion_reopen()`, approved],
  [F + 'sg_promotion_reopen', 'teacher refused', 'teacher', 'no', `select sg_promotion_reopen()`, approved],
  [F + 'sg_promotion_pending', 'admin sees pending campus', 'admin', 'ok', `select 1 where cardinality(sg_promotion_pending())>0`],
  [F + 'sg_promotion_pending', 'parent sees none', 'parent', 'no', `select 1 where cardinality(sg_promotion_pending())>0`],
  [F + 'sg_promotion_start_year', 'admin starts', 'admin', 'ok', `select sg_promotion_start_year('2027-28','2027-04-01','2028-03-31')`, approved],
  [F + 'sg_promotion_start_year', 'owner refused', 'owner', 'no', `select sg_promotion_start_year('2027-28','2027-04-01','2028-03-31')`, approved],
  [F + 'sg_save_period_times', 'admin saves', 'admin', 'ok', `select sg_save_period_times(${C1},2,jsonb_build_array(jsonb_build_object('period_id',${P1},'start','08:00','end','08:30')),'{}')`],
  [F + 'sg_save_period_times', 'teacher refused', 'teacher', 'no', `select sg_save_period_times(${C1},2,jsonb_build_array(jsonb_build_object('period_id',${P1},'start','08:00','end','08:30')),'{}')`],
  [F + 'campus_attendance_summary', 'admin sees figures', 'admin', 'ok', `select 1 where campus_attendance_summary(${SCH},${CAM})<>'{}'::jsonb`],
  [F + 'campus_attendance_summary', 'parent sees nothing', 'parent', 'no', `select 1 where campus_attendance_summary(${SCH},${CAM})<>'{}'::jsonb`],
];
const lit = s => '$q$' + s + '$q$';
const sql = `begin;
${setup}
create temp table res(n int, out text) on commit drop;
create function pg_temp.run(p_uid uuid, p_sql text, p_fix text) returns text language plpgsql as $f$
declare n bigint; meta jsonb; begin
  begin
    if p_fix <> '' then execute p_fix; end if;
    select raw_app_meta_data into meta from auth.users where id=p_uid;
    perform set_config('request.jwt.claims', jsonb_build_object('sub',p_uid,'role','authenticated','app_metadata',meta)::text, true);
    perform set_config('request.jwt.claim.sub', p_uid::text, true);
    set local role authenticated;
    execute p_sql; get diagnostics n = row_count;
    set constraints all immediate;
    raise exception using errcode = 'QA000', message = n::text;
  exception when sqlstate 'QA000' then return sqlerrm; when others then return 'E' || sqlstate || ' ' || sqlerrm; end;
end $f$;
${cases.map((c, i) => `insert into res values(${i}, pg_temp.run(${U(c[2])}, ${lit(c[4])}, ${lit(c[5] || '')}));`).join('\n')}
select json_agg(out order by n) from res;
rollback;`;
const got = JSON.parse(execFileSync('psql', ['-qAt', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { env, input: sql, encoding: 'utf8', timeout: 500000 }).trim().split('\n').filter(l => !/^\s*$/.test(l)).slice(-200).join('\n').replace(/^[^[]*/, ''));
const res = cases.map((c, i) => ({ obj: c[0], check: c[1], as: c[2], expect: c[3], got: got[i], ok: c[3] === 'ok' ? /^[1-9]/.test(got[i]) : /^(0$|E)/.test(got[i]) }));
fs.writeFileSync(path.join(L.OUT, 'logs', 'db-func-probe.json'), JSON.stringify(res, null, 1));
for (const r of res) console.log(r.ok ? 'PASS' : 'FAIL', r.obj, '|', r.check, '|', r.got.slice(0, 90));
console.log(`cases ${res.length}, failed ${res.filter(r => !r.ok).length}`);
