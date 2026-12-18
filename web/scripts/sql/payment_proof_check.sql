-- Checks for 202612240002_payment_proof.sql. LOCAL db only; everything rolls back.
--   docker exec -i supabase_db_ilmchain psql -U postgres -v ON_ERROR_STOP=1 < web/scripts/sql/payment_proof_check.sql
begin;
do $$
declare
  sch uuid := gen_random_uuid(); cam uuid := gen_random_uuid(); cam2 uuid := gen_random_uuid(); ses uuid := gen_random_uuid();
  acc uuid := gen_random_uuid(); c1 uuid := gen_random_uuid(); st1 uuid := gen_random_uuid();
  ch uuid := gen_random_uuid(); pay uuid := gen_random_uuid(); n int; v text;
begin
  insert into public.schools(id, slug, name, principal_email, monthly_fee_pkr, status) values (sch, 'pp-'||sch, 'PP School', 'p@pp.test', 1, 'Active');
  insert into public.campuses(id, school_id, slug, name) values (cam, sch, 'c', 'C'), (cam2, sch, 'd', 'D');
  insert into public.academic_sessions(id, school_id, name, start_date, end_date) values (ses, sch, '2026-27', '2026-08-01', '2027-06-30');
  insert into public.profiles(id, school_id, campus_id, role, full_name, email) values (acc, sch, cam, 'accountant', 'Acc', 'acc@pp.test');
  insert into public.classes_sections(id, school_id, campus_id, session_id, grade, section) values (c1, sch, cam, ses, 'G', 'A');
  insert into public.students(id, admission_no, school_id, campus_id, session_id, class_id, class_name, full_name, guardian_name) values (st1, 'A1', sch, cam, ses, c1, 'G-A', 'S', 'G');
  insert into public.fee_challans(id, challan_no, school_id, campus_id, session_id, student_id, billing_month, due_date, tuition_pkr) values (ch, 'CH-1', sch, cam, ses, st1, '2026-12', '2026-12-10', 1000);
  insert into public.fee_payments(id, receipt_no, school_id, campus_id, session_id, challan_id, student_id, amount_pkr, method) values (pay, 'RC-1', sch, cam, ses, ch, st1, 500, 'Cash');

  -- (a) column exists, existing row has null proof
  select proof_path into v from public.fee_payments where id = pay;
  if v is not null then raise exception 'FAIL a: proof_path should default to null'; end if;
  -- (b) own-campus path accepted
  update public.fee_payments set proof_path = sch::text || '/' || cam::text || '/1-1.webp' where id = pay;
  -- (c) other campus path rejected
  begin
    update public.fee_payments set proof_path = sch::text || '/' || cam2::text || '/1-1.webp' where id = pay;
    raise exception 'FAIL c: other-campus path accepted';
  exception when check_violation then null; end;
  -- (d) other school path rejected
  begin
    update public.fee_payments set proof_path = gen_random_uuid()::text || '/' || cam::text || '/1-1.webp' where id = pay;
    raise exception 'FAIL d: other-school path accepted';
  exception when check_violation then null; end;
  -- (e) clearing works
  update public.fee_payments set proof_path = null where id = pay;
  -- (f) a signed-in accountant cannot write the column directly (writes go through the API route)
  perform set_config('request.jwt.claims', json_build_object('sub', acc, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.fee_payments set proof_path = sch::text || '/' || cam::text || '/x.webp' where id = pay;
  get diagnostics n = row_count;
  reset role;
  if n <> 0 then raise exception 'FAIL f: client could write proof_path (% rows)', n; end if;
  -- (g) the same file cannot be on two payments
  insert into public.fee_payments(receipt_no, school_id, campus_id, session_id, challan_id, student_id, amount_pkr, method) values ('RC-2', sch, cam, ses, ch, st1, 100, 'Cash');
  update public.fee_payments set proof_path = sch::text || '/' || cam::text || '/dup.webp' where receipt_no = 'RC-1';
  begin
    update public.fee_payments set proof_path = sch::text || '/' || cam::text || '/dup.webp' where receipt_no = 'RC-2';
    raise exception 'FAIL g: same path accepted on two payments';
  exception when unique_violation then null; end;
  raise notice 'payment_proof_check OK';
end $$;
rollback;
