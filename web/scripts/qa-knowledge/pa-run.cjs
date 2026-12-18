// Runs a design-qa / qa-knowledge script for the Parent role signed in as the pa-setup fixture parent.
// Usage: SA_OUT=<dir with pa.json> APP_URL=http://localhost:3014 node scripts/qa-knowledge/pa-run.cjs <ux-checks.cjs|controls-sweep.cjs|layout-audit.cjs|...>
const fs = require('fs'), path = require('path'), Module = require('module');
const L = require('./sa-lib.cjs');
const F = JSON.parse(fs.readFileSync(path.join(L.OUT, 'pa.json'), 'utf8'));
process.env.ROLE = 'parent'; process.env.QA_ALLOW_SUPABASE = '1'; process.env.NEXT_PUBLIC_BACKEND = process.env.NEXT_PUBLIC_BACKEND || '';
const orig = Module.prototype.require;
Module.prototype.require = function (id) { const m = orig.apply(this, arguments); if (/design-qa\/roles\.cjs$/.test(id) && m.ROLES && m.ROLES.parent) { const R = m.ROLES.parent; R.loginPath = `/${F.A.slug}/login`; R.email = F.U.p1.email; R.password = F.password; } return m; };
const script = process.argv[2]; process.argv.splice(2, 1);
require(path.join(__dirname, script));
