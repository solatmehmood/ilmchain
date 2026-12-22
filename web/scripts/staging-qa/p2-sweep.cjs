// Phase 2 driver: runs the staging controls sweep for role/school combos. Usage: node p2-sweep.cjs <slug> <roleKey> <tag> [PAGES]
// roleKey: superadmin|group|admin|accountant|teacher|parent ; tag = users-file tag (or SA for super admin)
const { spawnSync } = require('child_process'); const path = require('path');
const L = require('./lib.cjs'); const U = require('./users.cjs'); L.guard('p2-sweep');
const [slug, role, tag, pages] = process.argv.slice(2);
const cred = tag === 'SA' ? { email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD } : U.get(tag); const login = tag === 'SA' ? '/login' : `/${slug}/login`;
const out = path.join(L.OUT, 'walk', `${slug}-${tag}${pages ? "-part" : ""}`); require('fs').mkdirSync(out, { recursive: true });
const r = spawnSync('node', [path.join(__dirname, 'controls-sweep-stg.cjs')], { env: { ...process.env, ROLE: role, SWEEP_EMAIL: cred.email, SWEEP_PW: cred.pw, SWEEP_LOGIN: login, OUT: out, ...(pages ? { PAGES: pages } : {}) }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 10800000 });
require('fs').writeFileSync(path.join(out, 'stdout.log'), (r.stdout || '') + '\n' + (r.stderr || ''));
console.log(`${slug}/${tag}: exit ${r.status}`); console.log((r.stdout || '').split('\n').filter(l => /SUMMARY|FINDING|enumerated|exercised|TOTAL/.test(l)).slice(-25).join('\n').slice(0, 3500)); if (r.status === null) console.log('timeout/kill', r.signal);
