// Teacher portal E2E on the Supabase backend: lists load from the DB; attendance, marks, diary (homework + notice), online class,
// test and feedback saved through the UI are verified in the DATABASE and after reload. Restores or deletes what it touches.
// Usage (dev server with NEXT_PUBLIC_BACKEND=supabase; demo, parent and teacher seeds run):
//   APP_URL=http://127.0.0.1:3012 node --env-file=.env.local scripts/qa-knowledge/supabase-teacher-check.cjs
process.env.ROLE = 'teacher';
const { PW } = require('../design-qa/roles.cjs'); const { chromium } = require(PW);
const APP = process.env.APP_URL || 'http://127.0.0.1:3012';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();
const ST2 = '55555555-5555-5555-5555-555555555502', TAG = 'QA Teacher';
const res = []; const rec = (n, ok, d = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' :: ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const del = (q) => fetch(`${U}/rest/v1/${q}`, { method: 'DELETE', headers: H });
const patch = (q, body) => fetch(`${U}/rest/v1/${q}`, { method: 'PATCH', headers: H, body: JSON.stringify(body) });
const like = (col) => `${col}=like.${encodeURIComponent(TAG + '*')}`;
async function cleanup() {
  await del('diary_entries?' + like('title'));
  await del('tests?' + like('title'));
  await del('issues?' + like('subject'));
  await del('online_classes?class_date=gte.2026-12-10&meeting_url=like.https%3A%2F%2Fzoom.us%2Fj%2F8*&id=not.in.(cccccccc-cccc-cccc-cccc-cccccccccc01,cccccccc-cccc-cccc-cccc-cccccccccc02)');
  await del(`attendance?student_id=eq.${ST2}&att_date=eq.2026-12-05`);
  await patch(`attendance?student_id=eq.${ST2}&att_date=eq.2026-12-08`, { status: 'Present', note: null });
  await patch(`exam_marks?student_id=eq.${ST2}&term=eq.Mid-Term&subject=eq.Mathematics`, { obtained_marks: 79, grade: 'B' });
}
(async () => {
  await cleanup();
  const me = (await rest('profiles?select=id&email=eq.sarah.ahmed@beacons.edu'))[0].id;
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404 \(Not Found\)/.test(m.text())) errs.push(m.text().slice(0, 150)); });
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) errs.push('API ' + r.status() + ' ' + r.url().replace(APP, '')); });
  const open = async (path) => { await p.goto(APP + path, { waitUntil: 'networkidle', timeout: 90000 }); await sleep(2500); };
  const text = () => p.locator('body').innerText();
  const add = async (button, form, fill) => { await p.click(`.page-head button:has-text("${button}")`); await p.waitForSelector(form); await fill(); await p.click(`button[form=${form.slice(1)}]`); await sleep(3500); };
  await p.goto(APP + '/beacons/login', { waitUntil: 'networkidle', timeout: 90000 });
  await p.fill('input[type=email]', 'sarah.ahmed@beacons.edu'); await p.fill('input[type=password]', 'Beacons@2026'); await p.keyboard.press('Enter');
  await p.waitForURL(/\/teacher/, { timeout: 60000 });

  // attendance
  await open('/teacher/attendance');
  rec('students loaded from DB', (await text()).includes('Hoorain Raza') && (await text()).includes('Ayaan Malik'));
  await p.click('#att-body tr:has-text("Hoorain Raza") .att-btns button.A');
  await p.click('button:has-text("Save Attendance") >> nth=0'); await sleep(3500);
  const att = (await rest(`attendance?select=status,marked_by&student_id=eq.${ST2}&att_date=eq.2026-12-08`))[0];
  rec('attendance saved to DB', att?.status === 'Absent' && att?.marked_by === me, JSON.stringify(att));
  await open('/teacher/attendance');
  rec('attendance survives reload', (await p.locator('#att-body tr:has-text("Hoorain Raza") .att-btns button.on').getAttribute('class'))?.startsWith('A'));

  // Leave status persistence (stored as status='Absent', note='Leave')
  await p.click('#att-body tr:has-text("Hoorain Raza") .att-btns button.Lv');
  await p.click('button:has-text("Save Attendance") >> nth=0'); await sleep(3500);
  const attLv = (await rest(`attendance?select=status,note&student_id=eq.${ST2}&att_date=eq.2026-12-08`))[0];
  rec('Leave status saved to DB', attLv?.status === 'Absent' && attLv?.note === 'Leave', JSON.stringify(attLv));
  await open('/teacher/attendance');
  rec('Leave status survives reload', (await p.locator('#att-body tr:has-text("Hoorain Raza") .att-btns button.on').getAttribute('class'))?.startsWith('Lv'));

  // marks
  await open('/teacher/exams');
  const inp = 'input[aria-label="Written marks for Hoorain Raza"]';
  rec('marks loaded from DB', (await p.inputValue(inp)) === '55', await p.inputValue(inp));
  await p.fill(inp, '60'); await p.click('button:has-text("Save Marks")'); await sleep(3500);
  const mk = (await rest(`exam_marks?select=obtained_marks,grade&student_id=eq.${ST2}&term=eq.Mid-Term&subject=eq.Mathematics`))[0];
  rec('marks saved to DB', Number(mk?.obtained_marks) === 84, JSON.stringify(mk));
  await open('/teacher/exams');
  rec('marks total survives reload', (await p.locator('tr:has-text("Hoorain Raza") td[id^=mt-]').innerText()).trim() === '84');

  // diary: homework and notice
  await open('/teacher/diary');
  rec('diary loaded from DB', (await text()).includes('Nouns & Verbs'));
  await add('Post Diary', '#diary-form', async () => { await p.fill('#diary-form input[name=title]', TAG + ' Homework'); await p.fill('#diary-form textarea', 'Synthetic.'); });
  await add('Post Diary', '#diary-form', async () => { await p.click('#diary-form button:has-text("Notice")'); await p.fill('#diary-form input[name=title]', TAG + ' Notice'); await p.fill('#diary-form textarea', 'Synthetic.'); });
  const dy = await rest('diary_entries?select=title,subject,entry_date,posted_by&' + like('title'));
  rec('homework + notice saved to DB', dy.length === 2 && dy.every(x => x.posted_by === me && x.entry_date === '2026-12-08'), JSON.stringify(dy.map(x => [x.title, x.subject])));
  await open('/teacher/diary');
  rec('diary survives reload', (await text()).includes(TAG + ' Homework') && (await text()).includes(TAG + ' Notice'));

  // online class
  await open('/teacher/online');
  const n0 = (await rest('online_classes?select=id&teacher_id=eq.' + me)).length;
  await add('Schedule Online Class', '#oc-form', async () => {});
  const oc = await rest('online_classes?select=class_date,class_time,platform&teacher_id=eq.' + me);
  rec('online class saved to DB', oc.length === n0 + 1, JSON.stringify(oc));

  // test
  await open('/teacher/tests');
  rec('tests loaded from DB', (await text()).includes('Reading Comprehension Quiz'));
  await add('Schedule Test', '#ts-form', async () => { await p.fill('#ts-form input[name=title]', TAG + ' Test'); await p.fill('#ts-form textarea[name=topics]', 'Synthetic.'); await p.fill('#ts-form input[name=date]', '2026-12-15'); });
  const ts = (await rest('tests?select=test_date,total_marks&' + like('title')))[0];
  rec('test saved to DB', ts?.test_date === '2026-12-15', JSON.stringify(ts));
  await open('/teacher/tests');
  rec('test survives reload', (await text()).includes(TAG + ' Test'));

  // feedback
  await open('/teacher/feedback');
  await add('Submit Feedback', '#fb-form', async () => { await p.fill('#fb-form input[name=subject]', TAG + ' Feedback'); await p.fill('#fb-form textarea', 'Synthetic.'); });
  const fb = (await rest('issues?select=status,reporter_id,reporter_role&' + like('subject')))[0];
  rec('feedback saved to DB as this teacher', fb?.reporter_id === me && fb?.reporter_role === 'teacher', JSON.stringify(fb));
  await p.reload({ waitUntil: 'networkidle' }); await sleep(2500);
  rec('feedback survives reload', (await text()).includes(TAG + ' Feedback'));

  await cleanup();
  rec('no console / API errors', errs.length === 0, errs.slice(0, 5).join(' || '));
  await b.close();
  const bad = res.filter(x => !x).length; console.log(`\n${res.length - bad}/${res.length} passed`); process.exit(bad ? 1 : 0);
})().catch(async e => { console.error('CRASH', e.message); await cleanup().catch(() => {}); process.exit(2); });
