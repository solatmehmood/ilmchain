// Probe GET endpoints per role on the launch school: status, time, size, top-level shape. LOCAL only.
const fs = require('fs'); const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW);
const S = JSON.parse(fs.readFileSync('/tmp/qa-launch/seed.json', 'utf8')); const APP = L.APP;
async function login(b, email) { const c = await b.newContext(), p = await c.newPage(); await p.goto(APP + '/qa-alnoor/login', { waitUntil: 'networkidle' });
  for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(200); if ((await p.inputValue('input[type=email]')) === email) break; }
  await p.fill('input[type=password]', L.TP); await p.keyboard.press('Enter'); await p.waitForURL(u => !new URL(u).pathname.endsWith('/login'), { timeout: 30000 }); await p.close(); return c; }
const shape = j => j && typeof j === 'object' ? Object.entries(j).map(([k, v]) => k + (Array.isArray(v) ? `[${v.length}]` : '')).join(',') : String(j);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const T = { acct1: ['/api/accountant/challans', '/api/accountant/payments', '/api/accountant/challans?slim=1&arrears=1', '/api/accountant/payroll?month=2026-12', '/api/admin/students'],
    admin1: ['/api/admin/students', '/api/teacher/attendance?date=' + S.today, '/api/teacher/attendance?month=' + S.today.slice(0, 7), '/api/teacher/exam-marks', '/api/admin/expenses-assets', '/api/admin/classes', '/api/admin/tests', '/api/teacher/online-classes'],
    owner: ['/api/executive/overview', '/api/executive/campuses', '/api/executive/staff', '/api/executive/issues', '/api/executive/expenses', '/api/executive/notices'],
    parent1: ['/api/parent/children'], t_0_4_A: ['/api/teacher/attendance?date=' + S.today, '/api/teacher/exam-marks', '/api/teacher/diary'] };
  for (const [k, urls] of Object.entries(T)) { const c = await login(b, S.U[k].email); for (const u of urls) { const t = Date.now(); const r = await c.request.fetch(APP + u); const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {}
    console.log(k.padEnd(8), String(r.status()), String(Date.now() - t).padStart(5) + 'ms', (txt.length / 1024).toFixed(0).padStart(6) + 'KB', u.slice(0, 70).padEnd(70), shape(j).slice(0, 150)); } }
  await b.close();
})();
