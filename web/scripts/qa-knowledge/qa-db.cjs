// Local-DB cleanup for QA runs. QA shares the owner's local database (app on :3011), so nothing here may truncate or reload it. LOCAL DOCKER DB ONLY (container supabase_db_skolgrid).
// Usage (from web/): node scripts/qa-knowledge/qa-db.cjs snapshot|restore|verify|status [--dir=/tmp/qa-db]
// snapshot: records the start time of the run (<dir>/snap.json) and writes a backup dump of public+auth (<dir>/snap.sql, never loaded automatically).
// restore : deletes ONLY what QA created after the snapshot: schools with a qa- slug or QA-Test name, their users, and qa-test-*@ilmchain.test users without a school. Everything else stays. Then verifies.
// verify  : exit 1 if any such QA school or user is still present.
// Rows a QA script edits outside its own schools (e.g. platform_settings) are not reverted here; the script must put them back itself.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs'); guard('qa-db');
const C = process.env.QA_DB_CONTAINER || 'supabase_db_skolgrid';
const dirArg = (process.argv.find(a => a.startsWith('--dir=')) || '').split('=')[1]; const DIR = dirArg || process.env.QA_DB_DIR || '/tmp/qa-db'; fs.mkdirSync(DIR, { recursive: true });
const SNAP = path.join(DIR, 'snap.sql'), META = path.join(DIR, 'snap.json');
const psql = sql => execFileSync('docker', ['exec', '-i', C, 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', '-q'], { input: sql, maxBuffer: 1 << 30, encoding: 'utf8' });
const select = since => `
  create temp table qa_schools as select id from public.schools where created_at > '${since}' and (slug like 'qa-%' or name ilike 'QA-Test%');
  create temp table qa_users as select u.id from auth.users u left join public.profiles p on p.id = u.id
    where u.created_at > '${since}' and (p.school_id in (select id from qa_schools) or (p.school_id is null and u.email ilike 'qa-test-%@ilmchain.test'));`;
const cmd = process.argv[2];
if (cmd === 'snapshot') {
  const at = psql(`select to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');`).trim();
  const sql = execFileSync('docker', ['exec', C, 'pg_dump', '-U', 'supabase_admin', '-d', 'postgres', '--data-only', '--no-owner', '-n', 'public', '-n', 'auth'], { maxBuffer: 1 << 30, encoding: 'utf8' });
  fs.writeFileSync(SNAP, sql); fs.writeFileSync(META, JSON.stringify({ at }, null, 1));
  console.log(`SNAPSHOT ok: run starts ${at}, backup ${(sql.length / 1024).toFixed(0)} KB -> ${SNAP}`);
} else if (cmd === 'restore' || cmd === 'verify') {
  if (!fs.existsSync(META)) { console.error('no snapshot: run snapshot first'); process.exit(2); }
  const { at } = JSON.parse(fs.readFileSync(META, 'utf8'));
  if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(at || '')) { console.error('invalid snapshot time: run snapshot again'); process.exit(2); }
  if (cmd === 'restore') {
    psql(`begin; ${select(at)}
      delete from public.platform_settings where key in (select 'school_extra:' || id from qa_schools union select 'ptms:' || id from qa_schools);
      delete from public.schools where id in (select id from qa_schools);
      delete from public.profiles where id in (select id from qa_users);
      delete from auth.users where id in (select id from qa_users);
      commit;`);
    console.log('RESTORE removed QA schools and users only');
  }
  const [s, u] = psql(`${select(at)} select (select count(*) from qa_schools) || ':' || (select count(*) from qa_users);`).trim().split(':');
  const bad = s !== '0' || u !== '0';
  console.log(bad ? `VERIFY FAIL: ${s} QA school(s), ${u} QA user(s) left since ${at}` : `VERIFY ok: no QA schools or users left since ${at}`); process.exit(bad ? 1 : 0);
} else if (cmd === 'status') { console.log(fs.existsSync(META) ? JSON.parse(fs.readFileSync(META, 'utf8')).at : 'no snapshot'); } else { console.error('usage: qa-db.cjs snapshot|restore|verify|status'); process.exit(2); }
