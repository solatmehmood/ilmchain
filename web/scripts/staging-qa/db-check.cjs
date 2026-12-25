// Staging database schema check against supabase/migrations. READ-ONLY (psql, STAGING_DB_URL = session pooler string, URL-encoded password).
// Reports: tables, functions, triggers, RLS enabled, policies not wrapped for init-plan, tables without any policy, extra/missing columns added by migrations.
// Usage: cd web && node scripts/staging-qa/db-check.cjs
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const L = require('./lib.cjs'); L.guard('db-check'); L.need(['STAGING_DB_URL']);
// The connection goes through PG* variables, never argv: a psql failure prints the command line, password and all.
const pu = new URL(L.env.STAGING_DB_URL); const pgEnv = { ...process.env, PGHOST: pu.hostname, PGPORT: pu.port, PGUSER: decodeURIComponent(pu.username), PGPASSWORD: decodeURIComponent(pu.password), PGDATABASE: pu.pathname.slice(1) };
const q = sql => execFileSync('psql', ['-Atc', sql], { env: pgEnv, encoding: 'utf8', timeout: 60000 }).trim();
const rows = sql => q(sql).split('\n').filter(Boolean);
let bad = 0; const ok = m => L.log('PASS', 'db', m), no = m => { bad++; L.log('FAIL', 'db', m); };
const mig = path.join(L.WEB, '../supabase/migrations'); const files = fs.readdirSync(mig).filter(f => f.endsWith('.sql')).sort();
const all = files.map(f => fs.readFileSync(path.join(mig, f), 'utf8')).join('\n');
const names = (re) => new Set([...all.matchAll(re)].map(m => m[1].toLowerCase()));
const wantT = names(/create table (?:if not exists )?(?:public\.)?"?(\w+)"?/gi);
const wantF = names(/create (?:or replace )?function (?:public\.)?"?(\w+)"?/gi);
const haveT = new Set(rows("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE'"));
const haveF = new Set(rows("select lower(proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'"));
const dropped = names(/drop table (?:if exists )?(?:public\.)?"?(\w+)"?/gi);
const mt = [...wantT].filter(t => !haveT.has(t) && !dropped.has(t)), mf = [...wantF].filter(f => !haveF.has(f));
(mt.length ? no : ok)(`tables ${haveT.size} live / ${wantT.size} in migrations; missing: ${mt.join(',') || 'none'}`);
(mf.length ? no : ok)(`functions ${haveF.size} live / ${wantF.size} in migrations; missing: ${mf.join(',') || 'none'}`);
// columns added by migrations
const cols = [...all.matchAll(/alter table (?:public\.)?"?(\w+)"?\s+add column (?:if not exists )?"?(\w+)"?/gi)].map(m => [m[1].toLowerCase(), m[2].toLowerCase()]);
const haveC = new Set(rows("select table_name||'.'||column_name from information_schema.columns where table_schema='public'"));
const mc = cols.filter(([t, c]) => !haveC.has(t + '.' + c)); (mc.length ? no : ok)(`columns added by ALTER: ${cols.length}; missing: ${mc.map(x => x.join('.')).join(',') || 'none'}`);
// RLS
const norls = rows("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity");
(norls.length ? no : ok)(`tables without RLS: ${norls.join(',') || 'none'}`);
const nopol = rows("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity and not exists (select 1 from pg_policies p where p.schemaname='public' and p.tablename=c.relname)");
L.log(nopol.length ? 'INFO' : 'PASS', 'db', `RLS tables with zero policies (service-role only): ${nopol.join(',') || 'none'}`);
const bare = rows("select tablename||'.'||policyname from pg_policies where schemaname='public' and (coalesce(qual,'')||coalesce(with_check,'')) ~* '(sg_\\w+\\(\\)|auth\\.uid\\(\\))' and (coalesce(qual,'')||coalesce(with_check,'')) !~* 'select (public\\.)?(sg_\\w+\\(\\)|auth\\.uid\\(\\))'");
L.log(bare.length ? 'FINDING' : 'PASS', 'db', `policies calling auth/sg_* helpers without a (select ...) wrapper: ${bare.join(', ') || 'none'}`);
const anonw = rows("select table_name||':'||privilege_type from information_schema.role_table_grants where grantee='anon' and table_schema='public' and privilege_type in ('INSERT','UPDATE','DELETE')");
L.log(anonw.length ? 'INFO' : 'PASS', 'db', `anon write grants (RLS still applies; verify by test): ${anonw.length}`);
L.log('INFO', 'db', `policies=${q("select count(*) from pg_policies where schemaname='public'")} triggers=${q('select count(*) from pg_trigger where not tgisinternal')} migration files=${files.length} (latest ${files[files.length - 1]})`);
console.log(bad ? `DB CHECK FAILED (${bad})` : 'DB CHECK OK'); process.exit(bad ? 1 : 0);
