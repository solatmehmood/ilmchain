// One-command, safe, fast QA run: DB snapshot -> production build + server on a private port -> qa:auto (parallel scripted pass + fuzz) -> remove QA-created schools and users + verify -> stop server.
// Usage (from web/): ROLE=superadmin node scripts/qa-knowledge/qa-run.cjs [--no-build] [--port=3013]
// The owner's dev servers (:3010/:3011) are never touched. The prod server is started and stopped by this script only (by pid). At the end, even on failure, only QA-created schools and users are deleted; the local DB is never truncated or reloaded.
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const WEB = path.resolve(__dirname, '../..'); const PORT = (process.argv.find(a => a.startsWith('--port=')) || '--port=3013').split('=')[1]; const NOBUILD = process.argv.includes('--no-build');
const env = { ...process.env, QA_ALLOW_SUPABASE: '1', ROLE: process.env.ROLE || 'superadmin', APP_URL: `http://localhost:${PORT}` };
const load = f => { try { fs.readFileSync(path.join(WEB, f), 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Za-z0-9_]+)=(.*)$/); if (m && env[m[1]] === undefined) env[m[1]] = m[2].trim(); }); } catch {} }; load('.env.localdb.local');
const node = (f, a = [], e = {}) => spawnSync('node', [path.join(__dirname, f), ...a], { cwd: WEB, env: { ...env, ...e }, stdio: 'inherit' });
const t0 = Date.now(); let server = null; const step = n => console.log(`\n=== ${n} (+${Math.round((Date.now() - t0) / 1000)}s) ===`);
const cleanup = () => { if (server) { try { process.kill(-server.pid); } catch { try { process.kill(server.pid); } catch {} } server = null; } step('restore DB'); const r = node('qa-db.cjs', ['restore']); if (r.status !== 0) console.log('!! RESTORE/VERIFY FAILED: do not trust local data; run qa-db.cjs restore manually'); };
(async () => {
  step('snapshot DB'); if (node('qa-db.cjs', ['snapshot']).status !== 0) process.exit(2);
  process.on('SIGINT', () => { cleanup(); process.exit(130); });
  try {
    const benv = { ...env, NODE_ENV: 'production', NEXT_DIST_DIR: '.next-qa', NEXT_PUBLIC_BACKEND: 'supabase', NEXT_PUBLIC_APP_URL: env.APP_URL, BREVO_API_KEY: '', RESEND_API_KEY: '' };
    if (!NOBUILD || !fs.existsSync(path.join(WEB, '.next-qa'))) { step('production build (.next-qa)'); const b = spawnSync('npx', ['next', 'build'], { cwd: WEB, env: benv, stdio: 'inherit' }); if (b.status !== 0) throw new Error('build failed'); }
    step(`start prod server :${PORT}`); server = spawn('npx', ['next', 'start', '-p', PORT], { cwd: WEB, env: benv, detached: true, stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { const ok = spawnSync('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}', env.APP_URL + '/login']).stdout.toString(); if (ok === '200') break; spawnSync('sleep', ['1']); }
    step('qa:auto (parallel scripted pass + fuzz)'); node('qa-auto.cjs');
  } catch (e) { console.log('RUN ERROR', e.message); } finally { cleanup(); }
  console.log(`SUMMARY qa-run: total ${Math.round((Date.now() - t0) / 1000)}s. Findings: docs/progress/qa/auto-*.log, fuzz-<role>.json, inventory-<role>.json. Next: fill gate rows (qa-gate.cjs) with the findings + judgement lenses.`);
})();
