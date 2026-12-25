// Coverage ledger for the staging E2E skill: every checklist item, page x role x school, page guard, API method x role, DB table/policy/function/trigger/bucket,
// migration, role walk, campus-isolation row and layout width is ONE row that must be resolved with evidence. `gate` computes the verdict.
// Durable location (git-trackable, holds no secrets): docs/qa-staging-<date>/run/  (override STG_OUT; date override STG_DATE).
//   node scripts/staging-qa/ledger.cjs init [--accept-shrink "<reason>"]   build/refresh (keeps statuses; new rows OPEN; needs STAGING_DB_URL)
//   node scripts/staging-qa/ledger.cjs status | list [kind|stale|all] [status] | report
//   node scripts/staging-qa/ledger.cjs mark <id> PASS "<evidence>"            EXACT id; evidence must be an existing file (under repo/OUT) or contain the id
//   node scripts/staging-qa/ledger.cjs mark <id|prefix*> NA|NOTRUN|FAIL "<reason>" [--sev blocker|major|minor|cosmetic] [--owner-accepted "<where the owner agreed>"]
//   node scripts/staging-qa/ledger.cjs resolve-stale <id|*> "<what changed / why result still holds or is reset>"
//   node scripts/staging-qa/ledger.cjs gate                                   exit 0 only for GO / GO WITH CONDITIONS
// Statuses: OPEN | PASS | FAIL | NA | NOTRUN. NOTRUN in ANY kind keeps the verdict PARTIAL unless the row has --owner-accepted.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const WEB = path.resolve(__dirname, '../..'), ROOT = path.resolve(WEB, '..');
const runDate = () => { // oldest docs/qa-staging-* holding a ledger: a date change at midnight must not start a new, empty ledger
  try { const d = path.join(ROOT, 'docs'); const f = fs.readdirSync(d).filter(n => /^qa-staging-\d{4}-\d{2}-\d{2}$/.test(n) && fs.existsSync(path.join(d, n, 'run', 'ledger.json'))).sort(); if (f.length) return f[0].slice('qa-staging-'.length); } catch { /* none */ }
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date()); };
const today = process.env.STG_DATE || runDate();
const OUT = process.env.STG_OUT || path.join(ROOT, 'docs', `qa-staging-${today}`, 'run'); fs.mkdirSync(OUT, { recursive: true });
const FILE = path.join(OUT, 'ledger.json');
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { rows: [], baseline: {} }; } };
const save = d => fs.writeFileSync(FILE, JSON.stringify(d, null, 1));
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const hash = t => crypto.createHash('md5').update(t.toLowerCase().replace(/\s+/g, ' ')).digest('hex').slice(0, 8);
function envOf(f) { const o = {}; try { fs.readFileSync(f, 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) o[m[1]] = m[2].trim(); }); } catch { } return o; }
const E = envOf(path.join(WEB, '.env.staging-full.local'));
// PG* variables, never argv: a psql failure prints its command line, password and all.
const pgEnv = () => { const pu = new URL(E.STAGING_DB_URL); return { ...process.env, PGHOST: pu.hostname, PGPORT: pu.port, PGUSER: decodeURIComponent(pu.username), PGPASSWORD: decodeURIComponent(pu.password), PGDATABASE: pu.pathname.slice(1) }; };
const psql = sql => execFileSync('psql', ['-Atc', sql], { env: pgEnv(), encoding: 'utf8', timeout: 60000 }).trim().split('\n').filter(Boolean);
const ROLES = ['superadmin', 'owner', 'admin', 'accountant', 'teacher', 'parent'];
const ROLE_OF_PREFIX = { 'super-admin': 'superadmin', executive: 'owner', admin: 'admin', accountant: 'accountant', teacher: 'teacher', parent: 'parent' };
const API_ROLE_KEY = { superadmin: 'super_admin', owner: 'group', admin: 'admin', accountant: 'accountant', teacher: 'teacher', parent: 'parent' };

// ---- checklist lines (SKILL.md + references). Long bullets are split at "; " so each clause is its own row. Ids come from the TEXT.
function checklistRows() {
  const dir = path.join(ROOT, '.claude/skills/staging-e2e-qa'); const rows = []; const used = new Set();
  const files = ['SKILL.md', ...fs.readdirSync(path.join(dir, 'references')).sort().map(f => 'references/' + f)];
  for (const f of files) {
    let inCode = false; const tag = slug(f.replace('references/', '').replace('.md', ''));
    for (const l of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (l.startsWith('```')) { inCode = !inCode; continue; } if (inCode) continue;
      if (/^#{1,4}\s/.test(l)) continue;
      let m = l.match(/^\s*(?:[-*]|\d+\.)\s+(.{12,})/);
      if (!m && /^\|/.test(l) && !/^\|[\s:|-]+\|?$/.test(l) && !/^\|\s*(#|Step|Phase|Check|Key|Thing|Origin write|Action|Severity|Figure|Automated)\b/i.test(l)) m = [0, l.replace(/\|/g, ' / ').trim()];
      if (!m) continue;
      const text = m[1].replace(/\*\*/g, '').trim(); const head = text.slice(0, 40);
      const parts = text.length > 170 ? text.split(/;\s+/).filter(x => x.length >= 12) : [text];
      parts.forEach((p, i) => { let id = `chk:${tag}:${hash(p)}`; while (used.has(id)) id += 'x'; used.add(id); rows.push({ id, kind: 'check', text: (parts.length > 1 ? `[${head}…] ` : '') + p.slice(0, 220), source: f }); });
    }
  }
  return rows;
}
// ---- pages: page x role x school, plus one guard row per page (other roles + anonymous must not open it)
function pageRows() {
  const base = path.join(WEB, 'src/app'); const rows = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name === 'page.tsx') {
    const r = '/' + path.relative(base, d).replace(/\([^)]*\)\/?/g, '').replace(/\\/g, '/'); const seg = r.split('/')[1]; const role = ROLE_OF_PREFIX[seg]; const src = path.relative(ROOT, p);
    if (role) { for (const s of (role === 'superadmin' ? ['platform'] : ['A', 'B'])) rows.push({ id: `page:${role}:${s}:${r}`, kind: 'page', text: `page ${r} as ${role} in ${s}: renders, every control, every state, reload, console clean`, source: src });
      rows.push({ id: `pageguard:${r}`, kind: 'pageguard', text: `page ${r}: anonymous and the 5 other roles (and other-school users) are redirected/refused; URL tampering gives no access`, source: src }); }
    else rows.push({ id: `page:public:${r || '/'}`, kind: 'page', text: `public page ${r || '/'}: renders, no private data, no demo data, console clean`, source: src });
  } } })(base);
  return rows;
}
// ---- API: method x role (anonymous + 6 roles) with the expectation derived from the route's allowedRoles
function apiRows() {
  const base = path.join(WEB, 'src/app/api'); const rows = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name === 'route.ts') {
    const src = fs.readFileSync(p, 'utf8'); const r = '/api/' + path.relative(base, d); const ar = [...src.matchAll(/allowedRoles\s*:\s*\[([^\]]*)\]/g)].map(m => m[1]).join(',');
    const allowed = new Set([...ar.matchAll(/['"]([a-z_]+)['"]/g)].map(m => m[1])); const methods = [...src.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g)].map(m => m[1]);
    for (const m of methods) {
      rows.push({ id: `api:${m}:${r}:input`, kind: 'api', text: `${m} ${r}: bad input (empty/invalid JSON/wrong types/oversize/malformed uuid) -> 4xx clean text, never 5xx; tenant scoping; concurrency; timing`, source: path.relative(ROOT, p) });
      for (const role of ['anonymous', ...ROLES]) { const key = API_ROLE_KEY[role]; const exp = role === 'anonymous' ? 'deny (401)' : allowed.size ? (allowed.has(key) ? 'allow' : 'deny (403)') : 'see code (no allowedRoles found)';
        rows.push({ id: `api:${m}:${r}:${role}`, kind: 'apicell', text: `${m} ${r} as ${role}: expected ${exp}; actual status/body recorded`, source: path.relative(ROOT, p) }); }
    }
  } } })(base);
  return rows;
}
function dbRows() {
  const rows = [];
  psql("select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1").forEach(t => rows.push({ id: 'table:' + t, kind: 'table', text: `table ${t}: RLS on; anon, same-school other-campus, other-school and wrong-role access blocked WITH DATA PRESENT; written only by the flows that should write it`, source: 'db' }));
  psql("select tablename||'.'||policyname||' ('||cmd||')' from pg_policies where schemaname='public' order by 1").forEach(p => rows.push({ id: 'policy:' + p, kind: 'policy', text: `policy ${p}: allowed role can, other role/tenant cannot (proved with data, not on an empty table)`, source: 'db' }));
  psql("select p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 1").forEach(f => rows.push({ id: 'function:' + f, kind: 'function', text: `function ${f}: exercised by a flow or probe; execute privilege justified`, source: 'db' }));
  psql("select c.relname||'.'||t.tgname from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and not t.tgisinternal order by 1").forEach(t => rows.push({ id: 'trigger:' + t, kind: 'trigger', text: `trigger ${t}: allowed case and rejected case both exercised`, source: 'db' }));
  psql("select id||' public='||public from storage.buckets order by 1").forEach(b => rows.push({ id: 'bucket:' + b.split(' ')[0], kind: 'bucket', text: `storage bucket ${b}: upload type/size, read by right role only, cross-tenant blocked, signed URL expiry`, source: 'db' }));
  return rows;
}
const migrationRows = () => fs.readdirSync(path.join(ROOT, 'supabase/migrations')).filter(f => f.endsWith('.sql')).sort().map(f => ({ id: 'migration:' + f.replace('.sql', ''), kind: 'migration', text: `migration ${f}: applied on staging AND in the ordered production list; the behaviour it adds is exercised`, source: 'supabase/migrations/' + f }));
function matrixRows() {
  const rows = []; const CAMPUS_ROLES = ['admin', 'accountant', 'teacher', 'parent'];
  const scopes = r => r === 'superadmin' ? ['platform'] : CAMPUS_ROLES.includes(r) ? ['A', 'B-gulberg', 'B-dha', 'B-johar'] : ['A', 'B'];
  for (const r of ROLES) for (const s of scopes(r)) { rows.push({ id: `walk:${r}:${s}`, kind: 'walk', text: `role ${r} in ${s}: operator walk + every page + every control + every form (counts recorded)`, source: 'matrix' });
    if (r !== 'superadmin') rows.push({ id: `sec:${r}:${s}`, kind: 'sec', text: `role ${r} in ${s}: cannot reach other roles' pages/APIs, other school, other campus, other family (IDOR with tampered ids)`, source: 'matrix' }); }
  for (const w of [375, 768, 1024, 1280, 1366, 1440, 1920]) for (const r of ROLES) rows.push({ id: `layout:${r}:${w}`, kind: 'layout', text: `layout audit ${r} @${w}px: SUMMARY line + every screenshot opened and judged against the rubric`, source: 'matrix' });
  return rows;
}

function init(a) {
  if (!E.STAGING_DB_URL) { console.error('STAGING_DB_URL missing in .env.staging-full.local: init refuses (DB rows would silently vanish).'); process.exit(2); }
  const accIdx = a.indexOf('--accept-shrink'); const accept = accIdx >= 0 ? a[accIdx + 1] : '';
  const prev = load(); const old = new Map(prev.rows.map(r => [r.id, r]));
  const fresh = [...checklistRows(), ...pageRows(), ...apiRows(), ...dbRows(), ...migrationRows(), ...matrixRows()];
  const seen = new Set(); const rows = [];
  for (const r of fresh) { if (seen.has(r.id)) continue; seen.add(r.id); const o = old.get(r.id); rows.push({ ...r, status: o ? o.status : 'OPEN', evidence: o ? o.evidence : '', sev: o ? o.sev : '', accepted: o ? o.accepted : '', at: o ? o.at : '' }); }
  const counts = {}; rows.forEach(r => counts[r.kind] = (counts[r.kind] || 0) + 1);
  const baseline = { ...(prev.baseline || {}) }; const shrunk = Object.keys(baseline).filter(k => (counts[k] || 0) < baseline[k]);
  if (shrunk.length && !accept) { console.error(`REFUSED: row count shrank for kind(s): ${shrunk.map(k => `${k} ${baseline[k]} -> ${counts[k] || 0}`).join(', ')}. Investigate (env missing? route removed?). Use --accept-shrink "<reason>" only if intended.`); process.exit(2); }
  for (const k of Object.keys(counts)) baseline[k] = accept ? counts[k] : Math.max(baseline[k] || 0, counts[k]);
  if (accept) fs.appendFileSync(path.join(OUT, 'results.log'), `SHRINK ACCEPTED ${new Date().toISOString()}: ${accept}\n`);
  // Resolved rows whose source line changed are KEPT as stale (never dropped silently); the gate refuses until each is reviewed.
  const gone = [...old.values()].filter(r => !seen.has(r.id) && !r.stale && r.status !== 'OPEN'); const stale = [...old.values()].filter(r => r.stale && !seen.has(r.id));
  gone.forEach(r => rows.push({ ...r, stale: true })); stale.forEach(r => rows.push(r));
  save({ created: prev.created || new Date().toISOString(), updated: new Date().toISOString(), baseline, rows });
  console.log(`ledger: ${rows.filter(r => !r.stale).length} live rows, ${rows.filter(r => r.stale).length} stale (need resolve-stale) -> ${FILE}`); status();
}
function status() {
  const d = load(); const live = d.rows.filter(r => !r.stale); const kinds = [...new Set(live.map(r => r.kind))]; const st = ['OPEN', 'PASS', 'FAIL', 'NA', 'NOTRUN'];
  console.log(['kind'.padEnd(10), ...st.map(s => s.padStart(7)), 'total'.padStart(7)].join(' '));
  for (const k of kinds) { const rs = live.filter(r => r.kind === k); console.log([k.padEnd(10), ...st.map(s => String(rs.filter(r => r.status === s).length).padStart(7)), String(rs.length).padStart(7)].join(' ')); }
  console.log(['TOTAL'.padEnd(10), ...st.map(s => String(live.filter(r => r.status === s).length).padStart(7)), String(live.length).padStart(7)].join(' '));
}
function list(kind, st) { const d = load(); if (kind === 'stale') { d.rows.filter(r => r.stale).forEach(r => console.log(`${r.id}\t${r.status}\t${r.stale_reviewed ? 'reviewed' : 'UNREVIEWED'}\t${r.text}`)); return; } d.rows.filter(r => !r.stale && (!kind || kind === 'all' || r.kind === kind) && r.status === (st || 'OPEN')).forEach(r => console.log(`${r.id}\t${r.text}`)); }
function evidenceOk(ev, id) {
  if (ev.includes(id)) return true;
  return ev.split(/\s+/).some(tok => { const t = tok.replace(/^["'(]|["'),.;]$/g, ''); if (t.length < 4 || !/[\/.]/.test(t)) return false; return [t, path.join(ROOT, t), path.join(WEB, t), path.join(OUT, t)].some(c => { try { return fs.statSync(c).isFile() && fs.statSync(c).size > 0; } catch { return false; } }); });
}
function mark(a) {
  const own = a.indexOf('--owner-accepted'); const accepted = own >= 0 ? a[own + 1] : ''; if (own >= 0) a.splice(own, 2);
  const si = a.indexOf('--sev'); const sev = si >= 0 ? a[si + 1] : ''; if (si >= 0) a.splice(si, 2);
  const [sel, st, ...rest] = a; const ev = rest.join(' ').trim();
  if (!['PASS', 'FAIL', 'NA', 'NOTRUN'].includes(st)) { console.error('status must be PASS|FAIL|NA|NOTRUN'); process.exit(2); }
  if (ev.length < 8) { console.error('evidence/reason required (>= 8 chars: a file path under the repo/OUT for PASS, or a real reason)'); process.exit(2); }
  const wild = sel.endsWith('*'); if (st === 'PASS' && wild) { console.error('PASS needs an EXACT row id (no wildcard). Each row is its own proof.'); process.exit(2); }
  if (st === 'FAIL' && !['blocker', 'major', 'minor', 'cosmetic'].includes(sev)) { console.error('FAIL needs --sev blocker|major|minor|cosmetic'); process.exit(2); }
  const d = load(); const pre = wild ? sel.slice(0, -1) : null; let n = 0;
  for (const r of d.rows) { if (r.stale) continue; if (!(wild ? r.id.startsWith(pre) : r.id === sel)) continue;
    if (st === 'PASS' && !evidenceOk(ev, r.id)) { console.error(`PASS rejected for ${r.id}: evidence must name an existing non-empty file (repo/OUT path) or include the row id. Save command output/screenshot/SQL to a file first.`); process.exit(2); }
    r.status = st; r.evidence = ev; r.sev = st === 'FAIL' ? sev : ''; r.accepted = st === 'NOTRUN' ? accepted : ''; r.at = new Date().toISOString(); n++; }
  save(d); console.log(`marked ${n} row(s) ${st}`); if (!n) process.exit(1);
}
function resolveStale(a) { const [sel, ...rest] = a; const why = rest.join(' ').trim(); if (why.length < 8) { console.error('reason required'); process.exit(2); } const d = load(); let n = 0; d.rows.forEach(r => { if (r.stale && (sel === '*' || r.id === sel)) { r.stale_reviewed = true; r.stale_note = why; n++; } }); save(d); console.log(`reviewed ${n} stale row(s)`); }
function gate() {
  const d = load(); const stale = d.rows.filter(r => r.stale); const unrev = stale.filter(r => !r.stale_reviewed); const staleFail = stale.filter(r => r.status === 'FAIL' && !r.stale_reviewed);
  const live = d.rows.filter(r => !r.stale); const open = live.filter(r => r.status === 'OPEN'); const fails = live.filter(r => r.status === 'FAIL');
  const bl = fails.filter(r => r.sev === 'blocker'), mj = fails.filter(r => r.sev === 'major'); const notrun = live.filter(r => r.status === 'NOTRUN'), badNotrun = notrun.filter(r => !r.accepted);
  const counts = {}; live.forEach(r => counts[r.kind] = (counts[r.kind] || 0) + 1); const shrunk = Object.keys(d.baseline || {}).filter(k => (counts[k] || 0) < d.baseline[k]);
  console.log(`rows ${live.length} | OPEN ${open.length} | PASS ${live.filter(r => r.status === 'PASS').length} | FAIL ${fails.length} (blocker ${bl.length}, major ${mj.length}) | NA ${live.filter(r => r.status === 'NA').length} | NOTRUN ${notrun.length} (owner-accepted ${notrun.length - badNotrun.length}) | stale unreviewed ${unrev.length}`);
  let v;
  if (shrunk.length) v = `PARTIAL (ledger shrank: ${shrunk.join(',')})`; else if (open.length || badNotrun.length || unrev.length) v = 'PARTIAL'; else if (bl.length || staleFail.length) v = 'NO-GO'; else if (mj.length) v = 'GO WITH CONDITIONS (owner must accept each major)'; else v = 'GO (the owner still signs off the prod-readiness checklist in go-no-go.md)';
  console.log('LEDGER VERDICT: ' + v);
  if (open.length) console.log('first OPEN rows:\n' + open.slice(0, 10).map(r => '  ' + r.id).join('\n'));
  if (badNotrun.length) console.log(`NOTRUN without --owner-accepted: ${badNotrun.length} (any kind blocks GO)`);
  if (unrev.length) console.log(`stale rows to review: ${unrev.length} (list stale; then resolve-stale)`);
  process.exit(/^GO/.test(v) ? 0 : 1);
}
function report() { const d = load(); const md = ['| id | kind | status | sev | evidence / reason | check |', '|---|---|---|---|---|---|', ...d.rows.map(r => `| ${r.id}${r.stale ? ' (stale)' : ''} | ${r.kind} | ${r.status} | ${r.sev} | ${(r.evidence || '').replace(/\|/g, '/')}${r.accepted ? ' [owner-accepted: ' + r.accepted + ']' : ''} | ${r.text.replace(/\|/g, '/')} |`)].join('\n'); fs.writeFileSync(path.join(OUT, 'ledger.md'), md + '\n'); console.log('wrote ' + path.join(OUT, 'ledger.md')); }
const [cmd, ...a] = process.argv.slice(2);
({ init: () => init(a), status, list: () => list(a[0], a[1]), mark: () => mark(a), 'resolve-stale': () => resolveStale(a), gate, report }[cmd] || (() => { console.error('usage: init|status|list|mark|resolve-stale|gate|report'); process.exit(2); }))();
