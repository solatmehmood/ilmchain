// Local-DB safety net for QA runs: snapshot data (public + auth) before a run, restore + verify after. LOCAL DOCKER DB ONLY (container supabase_db_skolgrid).
// Usage (from web/): node scripts/qa-knowledge/qa-db.cjs snapshot|restore|verify|status [--dir=/tmp/qa-db]
// snapshot: pg_dump --data-only of public+auth + per-table row count and content hash -> <dir>/snap.sql, snap.json (and writes the sentinel read by qa-fuzz).
// restore : TRUNCATE public+auth tables (except migration bookkeeping) then reload snap.sql in one transaction; then verify. verify: compare current vs snap.json (exit 1 on diff).
// Never run against a remote DB: the container name is fixed and the guard checks the app env host.
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs'); guard('qa-db');
const C = process.env.QA_DB_CONTAINER || 'supabase_db_skolgrid';
const dirArg = (process.argv.find(a => a.startsWith('--dir=')) || '').split('=')[1]; const DIR = dirArg || process.env.QA_DB_DIR || '/tmp/qa-db'; fs.mkdirSync(DIR, { recursive: true });
const SNAP = path.join(DIR, 'snap.sql'), META = path.join(DIR, 'snap.json');
const psql = (sql, input) => execFileSync('docker', ['exec', '-i', C, 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-At', ...(input ? [] : ['-c', sql])], { input, maxBuffer: 1 << 30, encoding: 'utf8' });
const tables = () => psql(`select table_schema||'.'||table_name from information_schema.tables where table_type='BASE TABLE' and ((table_schema='public') or (table_schema='auth' and table_name not in ('schema_migrations','flow_state','audit_log_entries','one_time_tokens','refresh_tokens','sessions','mfa_amr_claims'))) order by 1`).trim().split('\n').filter(Boolean);
const state = () => { const out = {}; for (const t of tables()) { const [s, n] = t.split('.'); out[t] = psql(`select count(*)||':'||coalesce(md5(string_agg(x::text, '|' order by x::text)),'') from ${s}."${n}" x`).trim(); } return out; };
const cmd = process.argv[2];
if (cmd === 'snapshot') {
  const T = tables(); const args = ['exec', C, 'pg_dump', '-U', 'supabase_admin', '-d', 'postgres', '--data-only', '--disable-triggers', '--no-owner', ...T.flatMap(t => ['-t', t.replace('.', '."') + '"'])];
  const sql = execFileSync('docker', args, { maxBuffer: 1 << 30, encoding: 'utf8' }); fs.writeFileSync(SNAP, sql); const st = state(); fs.writeFileSync(META, JSON.stringify({ at: new Date().toISOString(), tables: T, state: st }, null, 1));
  console.log(`SNAPSHOT ok: ${T.length} tables, ${(sql.length / 1024).toFixed(0)} KB, rows ${Object.values(st).reduce((a, v) => a + parseInt(v), 0)} -> ${SNAP}`);
} else if (cmd === 'restore' || cmd === 'verify') {
  if (!fs.existsSync(META)) { console.error('no snapshot: run snapshot first'); process.exit(2); }
  const meta = JSON.parse(fs.readFileSync(META, 'utf8'));
  if (cmd === 'restore') { const trunc = `begin; set session_replication_role = replica; truncate ${meta.tables.map(t => t.replace('.', '."') + '"').join(', ')} cascade;\n`; psql('', trunc + fs.readFileSync(SNAP, 'utf8') + '\ncommit;\n'); console.log('RESTORE loaded snapshot'); }
  const now = state(), diff = Object.keys(meta.state).filter(k => now[k] !== meta.state[k]);
  console.log(diff.length ? `VERIFY FAIL: ${diff.length} table(s) differ: ${diff.join(', ')}` : `VERIFY ok: ${Object.keys(now).length} tables identical to snapshot (${meta.at})`); process.exit(diff.length ? 1 : 0);
} else if (cmd === 'status') { console.log(fs.existsSync(META) ? JSON.parse(fs.readFileSync(META, 'utf8')).at : 'no snapshot'); } else { console.error('usage: qa-db.cjs snapshot|restore|verify|status'); process.exit(2); }
