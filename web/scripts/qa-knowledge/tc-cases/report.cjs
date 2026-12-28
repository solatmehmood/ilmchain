// Writes case results (cases-*.json in SA_OUT) into docs/qa-cases/teacher/test-cases.md: a row with the same ID is replaced, a new ID is added under its module heading.
const fs = require('fs'), path = require('path');
const OUT = process.env.SA_OUT, DOC = path.resolve(__dirname, '../../../../docs/qa-cases/teacher/test-cases.md');
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
const cell = (s) => String(s).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
let lines = fs.readFileSync(DOC, 'utf8').trimEnd().split('\n');
for (const f of fs.readdirSync(OUT).filter((f) => /^cases-.*\.json$/.test(f)).sort()) {
  for (const r of JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'))) {
    const line = `| ${r.id} | ${r.tag} | ${cell(r.steps)} | ${cell(r.expected)} | ${r.result} ${today}${r.result === 'Fail' ? ': ' + cell(r.note) : ''} |`;
    const i = lines.findIndex((l) => l.startsWith(`| ${r.id} |`));
    if (i >= 0) lines[i] = line; else lines.push(line);
  }
}
fs.writeFileSync(DOC, lines.join('\n') + '\n');
console.log('report written');
