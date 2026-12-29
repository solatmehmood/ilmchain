-- Owner overview: one grouped read instead of 14 attendance counts per campus. RLS still applies (security invoker).
create or replace function public.sg_campus_attendance_weeks(p_school uuid, p_session uuid)
returns table (campus_id uuid, week date, marked bigint, present bigint)
language sql stable security invoker set search_path = public as $$
  select a.campus_id, date_trunc('week', a.att_date::timestamp)::date, count(*),
         count(*) filter (where a.status in ('Present', 'Late'))
  from public.attendance a
  where a.school_id = p_school and (p_session is null or a.session_id = p_session or a.session_id is null)
  group by 1, 2
$$;
revoke all on function public.sg_campus_attendance_weeks(uuid, uuid) from public, anon;
grant execute on function public.sg_campus_attendance_weeks(uuid, uuid) to authenticated;
