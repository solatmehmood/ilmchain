// Phase 3 of the launch seed: academic + ops flows through REAL role APIs. LOCAL DB only. Records every status in /tmp/qa-launch/flows.json.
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
  // teachers: exam marks Term 1 (4 subjects), tests, diary, online classes
  const tcls = S.classes.filter(c => c.teacher);
  for (const c of tcls) { const t = await get(ukey(c.teacher)); const cn = c.cn;
    for (const [si, subj] of SUBJ.entries()) {
      const entries = byCls[c.id].map(id => { const q = 40 + Math.floor(rnd() * 58); return { student_id: id, obtained_marks: rnd() < 0.07 ? Math.floor(rnd() * 39) : q, total_marks: 100 }; });
      rec(`marks ${cn} ${subj}`, await api(t, 'POST', '/api/teacher/exam-marks', { term: 'Term 1', subject: subj, entries }), { cls: cn, subj, n: entries.length, sum: entries.reduce((a, e) => a + e.obtained_marks, 0) });
    }
    for (const [i, subj] of ['Mathematics', 'English'].entries()) {
      const done = await api(t, 'POST', '/api/teacher/tests', { class_name: cn, subject: subj, test_date: day(-7 - i), title: `Monthly Test ${subj} (Nov)`, total_marks: 50 }); rec(`test done ${cn}`, done);
      const id = done.json?.test?.id || done.json?.data?.id || done.json?.id; if (id) rec('test complete', await api(t, 'PATCH', '/api/teacher/tests', { id, status: 'Completed', avg_score: 32 + Math.floor(rnd() * 8), pass_pct: 70 + Math.floor(rnd() * 25) }));
      rec(`test upcoming ${cn}`, await api(t, 'POST', '/api/teacher/tests', { class_name: cn, subject: subj, test_date: day(3 + i), title: `Weekly Quiz ${subj}`, total_marks: 25 }));
    }
    rec(`diary ${cn}`, await api(t, 'POST', '/api/teacher/diary', { class_name: cn, subject: 'Mathematics', entry_date: today, title: 'Exercise 5.2', instructions: 'Solve Q1 to Q10 from the textbook and revise tables of 12.', entry_type: 'Homework', due_date: day(2) }));
    const oc = await api(t, 'POST', '/api/teacher/online-classes', { class_name: cn, subject: 'Science', class_date: day(-2), class_time: '04:00 PM', platform: 'Zoom', meeting_url: 'https://zoom.us/j/9876543210', duration_min: 40 }); rec(`online past ${cn}`, oc);
    const oid = oc.json?.class?.id || oc.json?.data?.id || oc.json?.id; if (oid) rec('online complete', await api(t, 'PATCH', '/api/teacher/online-classes', { id: oid, status: 'Completed', attendees_count: Math.floor(byCls[c.id].length * 0.85) }));
    rec(`online upcoming ${cn}`, await api(t, 'POST', '/api/teacher/online-classes', { class_name: cn, subject: 'English', class_date: day(1), class_time: '05:00 PM', platform: 'Google Meet', meeting_url: 'https://meet.google.com/abc-defg-hij', duration_min: 40 }));
  }
  // admin: expenses + assets (both campuses)
  for (const k of ['admin1', 'admin2']) { const a = await get(k);
    for (const [m, mult] of [['2026-10', 1], ['2026-11', 1.05], ['2026-12', 1.1]]) for (const [cat, title, amt] of [['Utilities', 'Electricity bill', 185000], ['Utilities', 'Gas and water', 42000], ['Maintenance', 'Classroom repairs', 65000], ['Stationery', 'Chalk, markers, registers', 28000], ['Transport', 'Van fuel', 96000]])
      rec(`expense ${k} ${m}`, await api(a, 'POST', '/api/admin/expenses-assets', { kind: 'expense', expense_month: m, expense_date: m + '-12', category: cat, title: `${title} ${m}`, amount_pkr: Math.round(amt * mult), status: m === '2026-12' && cat === 'Transport' ? 'Pending' : 'Paid' }));
    rec(`asset ${k}`, await api(a, 'POST', '/api/admin/expenses-assets', { kind: 'asset', name: 'Interactive projector', category: 'Electronics', qty: 6, value_pkr: 540000, purchase_date: '2026-06-15' }));
  }
  // parents: complaints/feedback
  for (const [i, t] of [['Complaint', 'Van arrives late every morning'], ['Suggestion', 'Add a Saturday remedial class'], ['Feedback', 'Great communication from class teacher'], ['Complaint', 'Fee challan shows a wrong late fine']].entries()) rec('feedback', await api(await get('parent' + (i + 1)), 'POST', '/api/parent/feedback', { type: t[0], subject: t[1], detail: t[1] + '. Please look into this at the earliest. Thank you.' }));
  // owner: notices + PTM
  const o = await get('owner');
  rec('notice winter', await api(o, 'POST', '/api/executive/notices', { kind: 'Notice', title: 'Winter vacation schedule', summary: 'School closed 22 Dec to 31 Dec', body: 'Classes resume 1 January 2027.', audience: 'All', notify: false }));
  rec('notice ptm', await api(o, 'POST', '/api/executive/notices', { kind: 'PTM', title: 'Parent-Teacher Meeting Term 1', summary: 'PTM on ' + day(6), body: 'Please collect result cards.', audience: 'Parents', is_ptm: true, event_date: day(6), notify: false }));
  // payroll: salaries then Dec run (accountant 1)
  const a1 = await get('acct1'); const staff = (await sb.from('profiles').select('id,role,campus_id').eq('school_id', S.school).in('role', ['teacher', 'admin', 'accountant'])).data.filter(p => p.campus_id === S.CAMP[0]);
  for (const p of staff) rec('salary', await api(a1, 'PATCH', '/api/accountant/payroll/salaries', { staff_id: p.id, base_salary_pkr: p.role === 'teacher' ? 45000 + Math.floor(rnd() * 20) * 1000 : 70000, allowances_pkr: 5000, working_days_per_month: 26, bank_name: 'HBL', bank_account: 'PK36HABB0000' + Math.floor(1e9 + rnd() * 8e9) }));
  const gen = await api(a1, 'POST', '/api/accountant/payroll', { payroll_month: '2026-12', role: 'all', use_attendance_deductions: false }); rec('payroll generate', gen, { body: JSON.stringify(gen.json).slice(0, 200) });
  fs.writeFileSync('/tmp/qa-launch/flows.json', JSON.stringify(R, null, 1)); const f = R.filter(x => !x.ok);
  console.log('flows', R.length, 'ok', R.length - f.length, 'failed', f.length); await b.close();
})().catch(e => { console.error('FLOWS CRASH', e.message); fs.writeFileSync('/tmp/qa-launch/flows.json', JSON.stringify(R, null, 1)); process.exit(1); });
