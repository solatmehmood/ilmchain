// Writes case results (cases-*.json in SA_OUT) into docs/qa-cases/admin/test-cases.md: one section per module, updated in place.
const fs = require('fs'), path = require('path');
const OUT = process.env.SA_OUT; const DOC = path.resolve(__dirname, '../../../../docs/qa-cases/admin/test-cases.md');
const TITLES = { shell: 'Sign in, menu, bell, quick search', settings: 'Account Settings', guides: 'How To Use', setup: 'School Setup', staff: 'Staff', students: 'Students And Admissions', siblings: 'Sibling Links', attendance: 'Attendance', timetable: 'Timetable', syllabus: 'Syllabus', online: 'Online Classes', tests: 'Tests And Exams', results: 'Results', ptm: 'Parent Meetings', expenses: 'Expenses And Assets', complaints: 'Complaints And Feedback', reports: 'School Reports', overview: 'Overview', promotion: 'Promotion', alumni: 'Alumni', security: 'Security', layout: 'Layout' };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
const cell = (s) => String(s).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
let doc = fs.readFileSync(DOC, 'utf8');
const RUN = '## Run 2 cases (2026-12-26, scripts in web/scripts/qa-knowledge/ad-cases)';
if (!doc.includes(RUN)) doc = doc.trimEnd() + '\n\n' + RUN + '\n';
let [old, run] = [doc.slice(0, doc.indexOf(RUN)), doc.slice(doc.indexOf(RUN) + RUN.length)];
const sections = new Map(run.split(/\n(?=### )/).filter((x) => x.startsWith('### ')).map((x) => [x.split('\n')[0].slice(4), x.trimEnd()]));
for (const [mod, title] of Object.entries(TITLES)) {
  const f = path.join(OUT, `cases-${mod}.json`); if (!fs.existsSync(f)) continue;
  const rows = JSON.parse(fs.readFileSync(f, 'utf8'));
  sections.set(title, [`### ${title}`, '', '| ID | Tag | Steps | Expected | Result |', '|---|---|---|---|---|', ...rows.map((r) => `| ${r.id} | ${r.tag} | ${cell(r.steps)} | ${cell(r.expected)} | ${r.result} ${today}${r.result === 'Fail' ? ': ' + cell(r.note) : ''} |`)].join('\n'));
}
fs.writeFileSync(DOC, old + RUN + '\n\n' + Object.values(TITLES).filter((t) => sections.has(t)).map((t) => sections.get(t)).join('\n\n') + '\n');
console.log('wrote', sections.size, 'sections');
