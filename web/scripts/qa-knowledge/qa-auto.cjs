// One-command QA run for a role. Phase 1 (parallel, read-only): inventory, ux-checks, layout-audit, keyboard walk. Phase 2: fuzzer (writes to fixtures, restores tables).
// Phase 3: prints a merged SUMMARY and the commands to finish with qa-gate. Usage (from web/): ROLE=superadmin APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/qa-auto.cjs
// Tip: run against a production build (npm run build && next start -p 3011) for 3-5x faster pages than the dev server. Each child logs to <OUT>/auto-<name>.log.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const OUT = process.env.OUT || path.resolve(__dirname, '../../../docs/progress/qa'); fs.mkdirSync(OUT, { recursive: true });
const run = (name, file, env = {}) => new Promise(res => { const t0 = Date.now(), log = fs.createWriteStream(path.join(OUT, `auto-${name}.log`)); const c = spawn('node', [path.join(__dirname, file)], { env: { ...process.env, OUT, ...env }, cwd: path.resolve(__dirname, '../..') }); let tail = ''; c.stdout.on('data', d => { log.write(d); tail = (tail + d).slice(-4000); }); c.stderr.on('data', d => log.write(d)); c.on('close', code => { const sum = (tail.match(/^SUMMARY.*$/gm) || []).pop() || `exit ${code}`; res({ name, code, secs: Math.round((Date.now() - t0) / 1000), sum }); }); });
(async () => { const t0 = Date.now();
  // QA_EXTRA_ONLY=a.cjs,b.cjs: run only these extra judgement scripts (valid-save flows) under qa:run's snapshot/restore; skips inventory/ux/layout/fuzz.
  if (process.env.QA_EXTRA_ONLY) { for (const f of process.env.QA_EXTRA_ONLY.split(',')) { const r = await run('extra-' + f.replace(/\.cjs$/, ''), f); console.log(`${r.name.padEnd(18)} ${String(r.secs).padStart(4)}s exit=${r.code} ${r.sum}`); } return; }
  const p1 = await Promise.all([run('inventory', 'element-inventory.cjs'), run('ux', 'ux-checks.cjs'), run('layout', 'layout-audit.cjs'), ...(fs.existsSync(path.join(__dirname, 'kbd-walk.cjs')) ? [run('kbd', 'kbd-walk.cjs')] : [])]);
  const p2 = await run('fuzz', 'qa-fuzz.cjs');
  [...p1, p2].forEach(r => console.log(`${r.name.padEnd(10)} ${String(r.secs).padStart(4)}s exit=${r.code} ${r.sum}`));
  console.log(`SUMMARY qa-auto: total ${Math.round((Date.now() - t0) / 1000)}s. Next: node scripts/qa-knowledge/qa-gate.cjs --role=\${ROLE:-superadmin} --init (once), merge auto findings into results, fill judgement rows, run qa:gate.`);
})();
