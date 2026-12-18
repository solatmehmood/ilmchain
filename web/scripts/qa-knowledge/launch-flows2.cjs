// Phase 3 of the launch seed: academic + ops flows through REAL role APIs. LOCAL DB only. Records every status in /tmp/qa-launch/flows2.json.
const fs = require('fs'); const L = require('./sa-lib.cjs'); const { sb } = L; const { chromium } = require(L.PW);
const S = JSON.parse(fs.readFileSync('/tmp/qa-launch/seed.json', 'utf8')); const APP = L.APP;
let seed = 4242; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const iso = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(d); const today = iso(new Date()); const day = n => iso(new Date(Date.now() + n * 864e5));
const R = []; const rec = (name, r, extra) => { const ok = r.status < 300; R.push({ name, status: r.status, ok, err: ok ? undefined : JSON.stringify(r.json).slice(0, 160), ...extra }); if (!ok) console.log('FAIL', name, r.status, JSON.stringify(r.json).slice(0, 160)); };
async function login(b, email) { const c = await b.newContext(), p = await c.newPage(); await p.goto(APP + '/qa-alnoor/login', { waitUntil: 'networkidle' });
  for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(200); if ((await p.inputValue('input[type=email]')) === email) break; }
  await p.fill('input[type=password]', L.TP); await p.keyboard.press('Enter'); await p.waitForURL(u => !new URL(u).pathname.endsWith('/login'), { timeout: 30000 }); await p.close(); return c; }
const api = async (c, m, p, body) => { const r = await c.request.fetch(APP + p, { method: m, headers: body ? { 'Content-Type': 'application/json' } : undefined, data: body ? JSON.stringify(body) : undefined }); return { status: r.status(), json: await r.json().catch(() => null) }; };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const ukey = id => Object.keys(S.U).find(k => S.U[k].id === id);
  const students = (await sb.from('students').select('id,class_id').eq('school_id', S.school).range(0, 999)).data;
  const byCls = {}; students.forEach(s => (byCls[s.class_id] ||= []).push(s.id));
  const ctx = {}; const get = async k => ctx[k] ||= await login(b, S.U[k].email);
  const SUBJ = ['Mathematics', 'English', 'Urdu', 'Science'];
  const tcls = S.classes.filter(c => c.teacher);
  for (const c of tcls) { const t = await get(ukey(c.teacher)); const cn = c.cn;
    for (const term of ['First Term', 'Mid-Term']) for (const subj of SUBJ) {
      const entries = byCls[c.id].map(id => { const q = 40 + Math.floor(rnd() * 58); return { student_id: id, obtained_marks: rnd() < 0.07 ? Math.floor(rnd() * 39) : q, total_marks: 100 }; });
      rec(`marks ${term} ${cn} ${subj}`, await api(t, 'POST', '/api/teacher/exam-marks', { term, subject: subj, entries }), { cls: cn, term, subj, n: entries.length, sum: entries.reduce((a, e) => a + e.obtained_marks, 0) });
    }
    const tests = (await sb.from('tests').select('id').eq('school_id', S.school).eq('class_name', cn).eq('subject', 'Mathematics').limit(1)).data;
    if (tests[0]) rec('test complete', await api(t, 'PATCH', '/api/teacher/tests', { id: tests[0].id, status: 'Completed', avg_score: 32 + Math.floor(rnd() * 8), pass_pct: 70 + Math.floor(rnd() * 25) }));
    const ocs = (await sb.from('online_classes').select('id').eq('school_id', S.school).eq('class_name', cn).limit(1)).data;
    if (ocs[0]) rec('online complete', await api(t, 'PATCH', '/api/teacher/online-classes', { id: ocs[0].id, status: 'Completed', attendees_count: Math.floor(byCls[c.id].length * 0.85) }));
  }
  fs.writeFileSync('/tmp/qa-launch/flows2.json', JSON.stringify(R, null, 1)); const f = R.filter(x => !x.ok);
  console.log('flows', R.length, 'ok', R.length - f.length, 'failed', f.length); await b.close();
})().catch(e => { console.error('FLOWS CRASH', e.message); fs.writeFileSync('/tmp/qa-launch/flows2.json', JSON.stringify(R, null, 1)); process.exit(1); });
