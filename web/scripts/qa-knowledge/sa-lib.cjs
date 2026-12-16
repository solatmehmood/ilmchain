// Shared helpers for the Super Admin live-DB QA run (sa-setup / sa-api / sa-login / sa-integrity / sa-cleanup).
// LOCAL DB ONLY: aborts unless every host is 127.0.0.1/localhost. Never prints secrets.
const fs = require('fs'), path = require('path');
const WEB = path.resolve(__dirname, '../..');
const OUT = process.env.SA_OUT || '/tmp/claude-1000/s/729105805039/scratchpad/sa';
const APP = process.env.APP_URL || 'http://localhost:3011';
function loadEnv(f) { try { fs.readFileSync(f, 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Za-z0-9_]+)=(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, ''); }); } catch {} }
loadEnv(path.join(WEB, '.env.localdb.local')); loadEnv(path.join(WEB, '.env.qa.local'));
const SUPA = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(SUPA) || !/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(APP)) { console.error('ABORT: not a local host', APP, SUPA.replace(/\/\/.*@/, '//')); process.exit(2); }
const { createClient } = require(path.join(WEB, 'node_modules/@supabase/supabase-js'));
const sb = createClient(SUPA, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const anon = createClient(SUPA, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const PW = process.env.PLAYWRIGHT_CORE || (process.env.HOME + '/.nvm/versions/node/v26.15.0/lib/node_modules/@playwright/cli/node_modules/playwright-core');
const TP = 'QaTest!Pass2026x';                       // throwaway-user password (local DB only)
const IDS = path.join(OUT, 'ids.json');
const ids = () => { try { return JSON.parse(fs.readFileSync(IDS, 'utf8')); } catch { return { users: [], schools: [], settings: [], guides: [] }; } };
const saveIds = o => fs.writeFileSync(IDS, JSON.stringify(o, null, 1));
const LOG = path.join(OUT, 'results.log');
const res = { PASS: 0, FINDING: 0, INFO: 0 };
function log(level, section, msg) { res[level] = (res[level] || 0) + 1; const l = `${level} [${section}] ${msg}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); }
const ok = (s, m) => log('PASS', s, m), bad = (s, m) => log('FINDING', s, m), info = (s, m) => log('INFO', s, m);
const chk = (cond, s, pass, fail) => cond ? ok(s, pass) : bad(s, fail);
module.exports = { WEB, OUT, APP, SUPA, sb, anon, PW, TP, ids, saveIds, log, ok, bad, info, chk, res, loadEnv };
