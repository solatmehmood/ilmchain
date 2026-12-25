// Attacker-view probe with the PUBLISHABLE (anon) key against the staging project. Never uses the service key, never writes data.
//  1. every public table: anon GET must return 401/403 or zero rows
//  2. anon-executable public functions: each called via /rest/v1/rpc with dummy args (read-only helpers); status + body recorded
//  3. anon write grants and storage bucket exposure (needs STAGING_DB_URL)
// Optional: PROBE_JWT=<access token of a school-A user> repeats step 1 as that user and reports rows from OTHER schools (cross-tenant read).
// Usage: node scripts/staging-qa/rls-probe.cjs
const { execFileSync } = require('child_process'); const L = require('./lib.cjs'); const g = L.guard('rls-probe'); L.need(['STAGING_DB_URL']);
// PG* variables, never argv: a psql failure prints its command line, password and all.
const pgEnv = () => { const pu = new URL(L.env.STAGING_DB_URL); return { ...process.env, PGHOST: pu.hostname, PGPORT: pu.port, PGUSER: decodeURIComponent(pu.username), PGPASSWORD: decodeURIComponent(pu.password), PGDATABASE: pu.pathname.slice(1) }; };
const q = sql => execFileSync('psql', ['-Atc', sql], { env: pgEnv(), encoding: 'utf8', timeout: 60000 }).trim().split('\n').filter(Boolean);
const H = (jwt) => ({ apikey: L.env.STAGING_SUPABASE_ANON_KEY, Authorization: 'Bearer ' + (jwt || L.env.STAGING_SUPABASE_ANON_KEY) });
(async () => {
  let bad = 0; const f = (m) => { bad++; L.log('FINDING', 'rls', m); };
  const tables = q("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1");
  let leaked = 0, vacuous = 0;
  for (const t of tables) {
    const total = Number(q(`select count(*) from public."${t}"`)[0] || 0); // counted as postgres (bypasses RLS) so we know whether "0 rows for anon" can prove anything
    if (total === 0) { vacuous++; L.log('VACUOUS', 'rls', `${t} is EMPTY: an anon/JWT read of 0 rows proves nothing. Re-run after seeding; do not mark table/policy ledger rows from this`); continue; }
    const r = await fetch(`${g.supa}/rest/v1/${t}?select=*&limit=3`, { headers: H() }); const body = await r.text(); let n = 0; try { n = JSON.parse(body).length || 0; } catch { }
    if (r.status === 200 && n > 0) { leaked++; f(`anon can read ${t}: ${n} row(s) returned`); } else L.log('PASS', 'rls', `anon GET ${t}: ${r.status}${r.status === 200 ? ' (0 rows)' : ''}`);
  }
  const fns = q("select p.proname||'|'||pg_get_function_identity_arguments(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and has_function_privilege('anon',p.oid,'execute') and p.prorettype <> 'trigger'::regtype order by 1");
  const Z = '00000000-0000-0000-0000-000000000000';
  for (const row of fns) {
    const [name, args] = row.split('|'); const body = {}; (args ? args.split(',') : []).forEach(a => { const [n, t] = a.trim().split(/\s+/); body[n] = /uuid/.test(t) ? Z : /int/.test(t) ? 1 : /date/.test(t) ? '2026-01-01' : 'x'; });
    const r = await fetch(`${g.supa}/rest/v1/rpc/${name}`, { method: 'POST', headers: { ...H(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const t = (await r.text()).slice(0, 100);
    L.log(r.status === 200 && !/null|false|^\[\]$|^$/.test(t) ? 'FINDING' : 'INFO', 'rls', `anon rpc ${name}(${args}) -> ${r.status} ${t}  (hardening: revoke execute from anon if no anon policy needs it)`);
  }
  const w = q("select table_name||':'||privilege_type from information_schema.role_table_grants where grantee='anon' and table_schema='public' and privilege_type in ('INSERT','UPDATE','DELETE')");
  (w.length ? f(`anon write grants: ${w.join(',')}`) : L.log('PASS', 'rls', 'no anon write grants'));
  q("select id||' public='||public from storage.buckets").forEach(b => L.log(/public=true/.test(b) ? 'INFO' : 'PASS', 'rls', `bucket ${b} (public buckets must hold only logos/avatars; verify no sensitive file names)`));
  if (process.env.PROBE_JWT) {
    const mine = process.env.PROBE_SCHOOL_ID;
    for (const t of tables) {
      const r = await fetch(`${g.supa}/rest/v1/${t}?select=school_id&limit=1000`, { headers: H(process.env.PROBE_JWT) }); if (r.status !== 200) continue; const js = await r.json().catch(() => []);
      const other = js.filter(x => x.school_id && mine && x.school_id !== mine).length; (other ? f(`JWT user reads ${other} row(s) of OTHER schools in ${t}`) : L.log('PASS', 'rls', `JWT read ${t}: ${js.length} rows, none of another school`));
    }
  }
  console.log(`tables probed with data: ${tables.length - vacuous}/${tables.length}; VACUOUS (empty): ${vacuous}`);
  if (bad) { console.log(`RLS PROBE: ${bad} finding(s)`); process.exit(1); }
  if (vacuous) { console.log('RLS PROBE VACUOUS: proves nothing for empty tables; re-run after seeding (with PROBE_JWT + PROBE_SCHOOL_ID per school)'); process.exit(4); }
  console.log('RLS PROBE OK'); process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(3); });
