// Writes results from <SA_OUT>/cases-*.json into the School Owner case file. Usage: SA_OUT=… node record.cjs
const fs = require('fs'), path = require('path');
const file = path.join(__dirname, '../../../../docs/qa-cases/executive/test-cases.md');
let md = fs.readFileSync(file, 'utf8'); const dir = process.env.SA_OUT;
for (const f of fs.readdirSync(dir).filter((x) => /^cases-.*\.json$/.test(x))) for (const r of JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
  md = md.replace(new RegExp(`^(\\| ${r.id} \\|.*\\| )[^|]*( \\|)$`, 'm'), `$1${r.result} ${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" })}$2`);
fs.writeFileSync(file, md);
const rows = md.split('\n').filter((l) => /^\| SO-/.test(l)); const n = (w) => rows.filter((l) => new RegExp(`\\| ${w}[^|]*\\|$`).test(l)).length;
console.log('total', rows.length, 'pass', n('Pass'), 'fail', n('Fail'), 'not run', n('Not run'));
