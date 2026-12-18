// Runs layout-audit.cjs for the Parent role signed in as the pa-setup fixture parent (the stock role config points at the Beaconwood demo login).
// layout-audit clears the require cache per role, so the roles module is patched on every load.
// Usage: SA_OUT=<dir with pa.json> APP_URL=http://localhost:3014 SHOTS=<dir> [WIDTHS=...] node scripts/qa-knowledge/pa-audit.cjs
const fs = require('fs'), path = require('path'), Module = require('module');
const L = require('./sa-lib.cjs');
const F = JSON.parse(fs.readFileSync(path.join(L.OUT, 'pa.json'), 'utf8'));
process.env.ROLE = 'parent';
const orig = Module.prototype.require;
Module.prototype.require = function (id) { const m = orig.apply(this, arguments); if (/design-qa\/roles\.cjs$/.test(id) && m.ROLES && m.ROLES.parent) { const R = m.ROLES.parent; R.loginPath = `/${F.A.slug}/login`; R.email = F.U.p1.email; R.password = F.password; } return m; };
require('./layout-audit.cjs');
