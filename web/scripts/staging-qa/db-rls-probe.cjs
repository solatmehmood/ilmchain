// Every RLS policy exercised with data, as real identities, inside ONE transaction that is rolled back. Nothing persists.
// SELECT: anon and other tenants see nothing, someone entitled sees rows. Writes: other tenants change 0 rows / are refused, someone entitled succeeds.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('db-rls-probe'); L.need(['STAGING_DB_URL']);
const u = new URL(L.env.STAGING_DB_URL); const env = { ...process.env, PGHOST: u.hostname, PGPORT: u.port, PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: u.pathname.slice(1) };
const psql = sql => execFileSync('psql', ['-qAt', '-v', 'ON_ERROR_STOP=1', '-f', '-'], { env, input: sql, encoding: 'utf8', timeout: 500000, maxBuffer: 1 << 28 });
// tag aliases kept for the SQL below: alhira = school A logins, roshan = school B logins
const emails = []; for (const [tag, x] of [['alhira', 'A'], ['roshan', 'B']]) for (const [t, k] of [['owner', `${x}_OWNER`], ['admin1', `${x}_ADMIN1`], ['acct1', `${x}_ACCT1`], ['teacher1', `${x}1_T1`], ['fam1', `${x}1_P1`]]) { const e = U.get(k).email; if (e) emails.push([`${tag}-${t}`, e]); }
emails.push(['superadmin', L.env.STAGING_SA_EMAIL]);
const lit = s => "'" + String(s).replace(/'/g, "''") + "'";
const sql = `begin;
create temp table idn(tag text, uid uuid, meta jsonb, school uuid) on commit drop;
insert into idn select v.tag, a.id, a.raw_app_meta_data, p.school_id from (values ${emails.map(([t, e]) => `(${lit(t)},${lit(e)})`).join()}) v(tag,email) join auth.users a on lower(a.email)=lower(v.email) join public.profiles p on p.id=a.id;
insert into idn values ('anon', null, '{}', null);
create temp table res(obj text, check_name text, ok boolean, info text) on commit drop;
-- runs one statement as an identity and always rolls its effect back; returns row count or 'E'||sqlstate
create function pg_temp.run(p_uid uuid, p_meta jsonb, p_sql text) returns text language plpgsql as $f$
declare n bigint; begin
  begin
    perform set_config('request.jwt.claims', case when p_uid is null then '{"role":"anon"}' else jsonb_build_object('sub',p_uid,'role','authenticated','app_metadata',p_meta)::text end, true);
    perform set_config('request.jwt.claim.sub', coalesce(p_uid::text,''), true);
    execute 'set local role ' || case when p_uid is null then 'anon' else 'authenticated' end;
    execute p_sql; get diagnostics n = row_count;
    raise exception using errcode = 'QA000', message = n::text;
  exception when sqlstate 'QA000' then return sqlerrm; when others then return 'E' || sqlstate; end;
end $f$;
-- rows for tables that hold none yet (rolled back with everything else)
insert into video_guides(target_role,title,summary,video_url) select 'admin','qa probe','qa','https://example.com/v' where not exists (select 1 from video_guides);
insert into platform_settings(key,value) select 'qa_probe','{}'::jsonb where not exists (select 1 from platform_settings);
insert into storage.objects(bucket_id,name,owner) select b, x.school::text || '/' || x.campus::text || '/qa-probe.png', x.uid from (select i.school, i.uid, p.campus_id campus from idn i join profiles p on p.id=i.uid where i.tag='alhira-admin1') x, unnest(array['logos','receipts','student-photos','video-guides']) b;
insert into storage.objects(bucket_id,name,owner) select 'avatars', uid::text || '/qa-probe.png', uid from idn where tag='alhira-admin1';
do $d$
declare pol record; i record; v uuid; has_school boolean; key text; src text; n text; scope text; foreign_hits text; entitled text; anon text; row_j jsonb; a text;
begin
  for pol in select schemaname s, tablename t, policyname p, cmd from pg_policies where schemaname='public' order by 1,2,3 loop
    has_school := exists(select 1 from information_schema.columns where table_schema='public' and table_name=pol.t and column_name='school_id');
    key := case when has_school then 'school_id' when pol.t='schools' then 'id' else null end;
    v := null;
    if key is not null then execute format('select %I from public.%I x where exists (select 1 from idn where idn.school = x.%I) group by 1 order by count(*) desc limit 1', key, pol.t, key) into v; end if;
    scope := case when v is not null then format('%I = %L', key, v) else 'true' end;
    -- paid payslips are locked by a trigger, so the no-op update is tried on unpaid ones
    if pol.t='payroll_slips' and pol.cmd<>'SELECT' then
      select school_id into v from payroll_slips x where status<>'Paid' and exists (select 1 from idn where idn.school=x.school_id) limit 1;
      if v is not null then scope := format('school_id = %L and status <> ''Paid''', v); end if;
    end if;
    foreign_hits := ''; entitled := ''; anon := '';
    if pol.cmd = 'SELECT' then
      for i in select * from idn loop
        if i.tag='anon' then anon := pg_temp.run(i.uid,i.meta,format('select 1 from public.%I',pol.t));
        else
          if key is not null and i.tag<>'superadmin' then n := pg_temp.run(i.uid,i.meta,format('select 1 from public.%I where %I is distinct from %L', pol.t, key, i.school)); if n !~ '^(0|E42501)$' then foreign_hits := foreign_hits || i.tag || ':' || n || ' '; end if; end if;
          n := pg_temp.run(i.uid,i.meta,format('select 1 from public.%I where %s limit 1', pol.t, scope)); if n='1' then entitled := entitled || i.tag || ' '; end if;
        end if;
      end loop;
    else
      for i in select * from idn loop
        -- someone entitled: a no-op update on rows of the victim school
        a := case when pol.cmd='INSERT' then null else (select attname from pg_attribute where attrelid=format('public.%I',pol.t)::regclass and attnum>0 and not attisdropped and attgenerated='' order by attnum desc limit 1) end;
        if pol.cmd in ('ALL','UPDATE','DELETE') then
          n := case when pol.cmd='DELETE' then pg_temp.run(i.uid,i.meta,format('delete from public.%I where ctid in (select ctid from public.%I where %s limit 1)', pol.t, pol.t, scope))
                    else pg_temp.run(i.uid,i.meta,format('update public.%I set %I=%I where %s', pol.t, a, a, scope)) end;
          if i.tag<>'anon' and n ~ '^[1-9]' then entitled := entitled || i.tag || ' '; end if;
          if (i.tag='anon' or (v is not null and i.school is distinct from v and i.tag<>'superadmin')) and n !~ '^(0|E42501)$' then
            if i.tag='anon' then anon := n; else foreign_hits := foreign_hits || i.tag || ':' || n || ' '; end if; end if;
        end if;
        if pol.cmd in ('ALL','INSERT') then
          execute format('select to_jsonb(x) from public.%I x where %s limit 1', pol.t, scope) into row_j;
          if row_j is not null then
            if row_j ? 'id' and jsonb_typeof(row_j->'id')='string' and length(row_j->>'id')=36 then row_j := jsonb_set(row_j,'{id}',to_jsonb(gen_random_uuid())); end if;
            src := format('insert into public.%I select * from jsonb_populate_record(null::public.%I, %L::jsonb)', pol.t, pol.t, row_j);
            n := pg_temp.run(i.uid,i.meta,src);
            -- 23xxx = the row passed row level security and only a constraint stopped it
            if i.tag<>'anon' and n ~ '^(1|E23)' then entitled := entitled || i.tag || ' '; end if;
            if i.tag='anon' and n ~ '^(1|E23)' then anon := n; end if;
            if i.tag not in ('anon','superadmin') and v is not null and i.school is distinct from v and n ~ '^(1|E23)' then foreign_hits := foreign_hits || i.tag || ':ins ' ; end if;
          end if;
        end if;
      end loop;
      if anon='' then anon := '0'; end if;
    end if;
    insert into res values ('policy:'||pol.t||'.'||pol.p||' ('||pol.cmd||')', 'tenant', foreign_hits='' and anon ~ '^(0|E42501)$' and entitled<>'',
      'victim='||coalesce((select split_part(tag,'-',1)||coalesce('-'||nullif(split_part(tag,'-',2),'run'),'') from idn where school=v limit 1),'n/a')||' anon='||anon||' foreign='||coalesce(nullif(foreign_hits,''),'none')||' entitled='||coalesce(nullif(trim(entitled),''),'NOBODY'));
  end loop;
  for pol in select policyname p, cmd, coalesce(qual,with_check) q from pg_policies where schemaname='storage' order by 1 loop
    src := substring(pol.q from 'bucket_id = ''([a-z-]+)''');
    foreign_hits := ''; entitled := ''; anon := '';
    for i in select * from idn loop
      n := case when pol.cmd='SELECT' then pg_temp.run(i.uid,i.meta,format('select 1 from storage.objects where bucket_id=%L and name like ''%%qa-probe.png''', src))
                else pg_temp.run(i.uid,i.meta,format('update storage.objects set name=name where bucket_id=%L and name like ''%%qa-probe.png''', src)) end;
      if i.tag='anon' then anon := n; elsif n ~ '^[1-9]' then entitled := entitled || i.tag || ' '; end if;
    end loop;
    insert into res values ('policy:objects.'||pol.p||' ('||pol.cmd||')', 'storage', entitled<>'' and (pol.p like '%public_read' or anon ~ '^(0|E42501)$') and (pol.p like '%public_read' or pol.p like 'video_guides%' or entitled !~ '(roshan|stg-)'), 'bucket='||src||' anon='||anon||' entitled='||entitled);
  end loop;
end $d$;
select json_agg(res order by obj) from res;
select 'identities=' || count(*) from idn;
rollback;`;
const lines = psql(sql).trim().split('\n'); const ident = lines.pop(); const res = JSON.parse(lines.join('\n'));
fs.writeFileSync(path.join(L.OUT, 'logs', 'db-rls-probe.json'), JSON.stringify(res, null, 1));
for (const r of res) if (!r.ok) console.log('FAIL', r.obj, '|', r.info.slice(0, 260));
console.log(ident, `policies ${res.length}, failed ${res.filter(r => !r.ok).length}`);
