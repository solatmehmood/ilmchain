// QA completeness gate: refuses a PASS/COMPLETE verdict unless every inventory row is resolved and convergence was reached.
// Usage (from web/): node scripts/qa-knowledge/qa-gate.cjs --role=superadmin [--inventory=docs/progress/qa/inventory-<role>.json] [--results=docs/progress/qa/results-<role>.json] [--init]
//   --init  writes a results skeleton from the inventory (every row status null) for QA to fill.
// Results file: { role, round, passes:[{n, approach, newFindings}], rows:{ "<rowId>": { status:"PASS|FINDING|NA", reason?, evidence?, checks?:{ "bad-inputs":"PASS|FINDING|NA:<reason>", ... } } },
//                 findings:[{ id, round, origin:"NEW|RIPPLE|MISSED-EARLIER", ripple_of?, summary }] }
// Rules enforced: all rows resolved; NA needs a reason; every field row has the 5 checks; auto-check flags (iconOverlap, ...) cannot be PASS without a note;
// >= 3 passes and the last two have newFindings 0 (convergence); in round >= 2 any MISSED-EARLIER finding is a COMPLETENESS FAIL (round 1 must have found it).
// Exit 0 only when COMPLETE and no MISSED-EARLIER.
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=').slice(1).join('=') : d; };
const role = arg('role', 'superadmin'), base = path.resolve(__dirname, '../../../docs/progress/qa');
const invPath = arg('inventory', path.join(base, `inventory-${role}.json`)), resPath = arg('results', path.join(base, `results-${role}.json`));
if (!fs.existsSync(invPath)) { console.error('REFUSED: inventory missing: ' + invPath + ' (run element-inventory.cjs first)'); process.exit(2); }
const inv = JSON.parse(fs.readFileSync(invPath, 'utf8'));
const FIELD_CHECKS = ['bad-inputs', 'persist', 'list-shows', 'parity', 'mobile'];
const rows = []; // {id, kind, auto}
const take = (o) => { (o.controls || []).forEach(r => rows.push({ id: r.id, kind: 'control' })); (o.fields || []).forEach(r => rows.push({ id: r.id, kind: 'field', auto: Object.entries(r.auto || {}).filter(([, v]) => v).map(([k]) => k) })); (o.numbers || []).forEach(r => rows.push({ id: r.id, kind: 'number' })); };
inv.pages.forEach(p => { take(p); (p.drawers || []).forEach(d => { rows.push({ id: d.id, kind: 'drawer' }); take(d); }); });
if (process.argv.includes('--init')) {
  const skel = { role, round: 1, passes: [], rows: Object.fromEntries(rows.map(r => [r.id, { status: null, ...(r.kind === 'field' ? { checks: Object.fromEntries(FIELD_CHECKS.map(c => [c, null])) } : {}) }])), findings: [] };
  fs.writeFileSync(resPath, JSON.stringify(skel, null, 1)); console.log(`INIT results skeleton: ${rows.length} rows -> ${resPath}`); process.exit(0);
}
if (!fs.existsSync(resPath)) { console.error('INCOMPLETE: results file missing: ' + resPath + ' (run with --init, then fill it)'); process.exit(1); }
const res = JSON.parse(fs.readFileSync(resPath, 'utf8')); const problems = []; let filled = 0;
const okStatus = s => /^(PASS|FINDING)$/.test(s) || /^NA:\s*\S/.test(s);
for (const r of rows) {
  const x = (res.rows || {})[r.id];
  if (!x || !x.status) { problems.push(`UNFILLED ${r.id}`); continue; }
  if (x.status === 'NA' ? !x.reason : !okStatus(x.status)) { problems.push(`BAD-STATUS ${r.id} (${x.status}${x.status === 'NA' ? ' needs reason' : ''})`); continue; }
  if (r.kind === 'field') { const miss = FIELD_CHECKS.filter(c => { const v = (x.checks || {})[c]; return !v || !okStatus(v); }); if (miss.length) { problems.push(`FIELD-CHECKS-MISSING ${r.id}: ${miss.join(',')}`); continue; } }
  if (r.auto && r.auto.length && x.status === 'PASS' && !x.note) { problems.push(`AUTO-FLAG-PASSED-WITHOUT-NOTE ${r.id}: ${r.auto.join(',')}`); continue; }
  filled++;
}
const ids = new Set(rows.map(r => r.id)); const stale = Object.keys(res.rows || {}).filter(k => !ids.has(k)).length;
const passes = res.passes || []; const last2 = passes.slice(-2);
const converged = passes.length >= 3 && last2.length === 2 && last2.every(p => p.newFindings === 0);
if (!converged) problems.push(`NO-CONVERGENCE: need >= 3 passes and the last two with newFindings 0 (have ${passes.length}: ${passes.map(p => p.newFindings).join(',') || 'none'})`);
const missed = (res.findings || []).filter(f => f.origin === 'MISSED-EARLIER' && (res.round || 1) >= 2);
const ripple = (res.findings || []).filter(f => f.origin === 'RIPPLE').length, open = (res.findings || []).filter(f => !f.fixed).length;
problems.slice(0, 40).forEach(p => console.log('GAP ' + p)); if (problems.length > 40) console.log(`GAP ... and ${problems.length - 40} more`);
if (missed.length) { console.log(`COMPLETENESS-FAIL: ${missed.length} finding(s) existed in the previous round's code but were not reported then (round ${res.round}). Root-cause each in docs/qa-cases/_lessons.md and fix the tool/checklist:`); missed.forEach(f => console.log('  MISSED-EARLIER ' + f.id + ': ' + f.summary)); }
const complete = problems.length === 0;
console.log(`SUMMARY qa-gate ${role} round=${res.round || 1}: rows=${rows.length} filled=${filled} unresolved=${rows.length - filled} staleResultRows=${stale} passes=${passes.length} converged=${converged} findings=${(res.findings || []).length} (ripple ${ripple}, missedEarlier ${missed.length}, open ${open}) verdict=${complete && !missed.length ? 'COMPLETE' : missed.length ? 'COMPLETENESS-FAIL' : 'INCOMPLETE'}`);
process.exit(complete && !missed.length ? 0 : 1);
