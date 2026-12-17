// School Admin UI write flows with DB read-back (local Supabase fixture from ad-setup.cjs; restore the DB afterwards). Mail keys must be blank on the server under test.
// Prints OBS lines: toasts, DB rows, what survives a reload. Judged by the QA report, not by the script.
// Usage: SA_OUT=<scratch with ad.json> APP_URL=http://localhost:3013 [STEPS=<regex>] node scripts/qa-knowledge/ad-flows.cjs
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { sb } = L;
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ad.json'), 'utf8'));
const { chromium } = require(L.PW);
const [C1] = X.A.campuses, S = X.A.id;
let br, p;
const obs = m => console.log('  OBS ' + m);
async function login(who) {
  const c = await br.newContext({ viewport: { width: 1440, height: 1000 } }), q = await c.newPage(); q.setDefaultTimeout(10000);
  await c.addInitScript(() => { window.__t = []; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && (n.matches('.toast') || n.closest?.('#toasts'))) { const t = (n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim(); if (t) window.__t.push(t); } }))).observe(document, { childList: true, subtree: true }); });
  await q.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await q.fill('input[type=email]', X.U[who].email); await q.waitForTimeout(300); if (await q.inputValue('input[type=email]') === X.U[who].email) break; }
  await q.fill('input[type=password]', X.password); await q.keyboard.press('Enter');
  await q.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 });
  return q;
}
const go = async (s, q = p) => { await q.goto(`${L.APP}/admin${s ? '/' + s : ''}`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1800); };
const open = async t => { await p.locator('#content button', { hasText: t }).first().click(); await p.waitForTimeout(900); };
const fill = async (name, v) => p.locator(`.drawer [name="${name}"]:visible, [name="${name}"]:visible`).last().fill(v);
const clearT = () => p.evaluate(() => { window.__t = []; });
const toasts = async () => JSON.stringify(await p.evaluate(() => window.__t));
const submit = async t => { await clearT(); await p.locator('button:visible', { hasText: t }).last().click(); await p.waitForTimeout(3200); obs('toasts ' + await toasts()); };
const text = async (q = p) => (await q.locator('#content').innerText()).replace(/\s+/g, ' ');
const around = (t, re, n = 260) => { const i = t.search(re); return i < 0 ? `(no match for ${re})` : t.slice(Math.max(0, i - 40), i + n); };
const step = async (name, fn) => { if (process.env.STEPS && !new RegExp(process.env.STEPS).test(name)) return; console.log(`\n----- ${name}`); try { await fn(); } catch (e) { console.log('  NOT-RUN ' + String(e.message).split('\n').slice(0, 5).join(' | ')); } await p.keyboard.press('Escape').catch(() => {}); };
(async () => {
  br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  p = await login('admin');

  await step('attendance: default view', async () => {
    await go('attendance');
    obs('page opened with no interaction: ' + around(await text(), /ROLL/));
    const db = (await sb.from('attendance').select('status').eq('campus_id', C1).eq('att_date', X.today)).data;
    obs(`DB today, this campus: ${db.length} marks, ${db.filter(r => r.status === 'Absent').length} absent`);
    await p.locator('#content input[placeholder^="Select"]').first().click();
    await p.waitForTimeout(500);
    await p.getByText('Class Two-A', { exact: true }).last().click(); await p.waitForTimeout(2500);
    obs('after picking Class Two-A (DB: 2 present, 2 absent): ' + around(await text(), /Unmarked/, 520));
  });
  await step('attendance: student figures', async () => {
    await go('students'); obs('students page: ' + around(await text(), /Average Attendance/, 90));
    await go('reports'); obs('reports page: ' + around(await text(), /Average Attendance/, 90));
    await go(''); obs('overview: ' + around(await text(), /Attendance Today/, 70));
  });
  await step('admit student: all fields', async () => {
    await go('students'); await open('Add Student');
    await fill('name', 'QA-Test Admitted One');
    await p.locator('button:visible', { hasText: /^Male$/ }).last().click();
    await fill('dob', '2018-03-09');
    await fill('guardian', 'QA-Test Admit Guardian');
    await fill('phone', '+92 300 7654321');
    await fill('email', 'qa-test-admit@ilmchain.test');
    await fill('address', 'QA-Test House 9, Lahore');
    await submit('Admit student');
    const r = (await sb.from('students').select('*').eq('full_name', 'QA-Test Admitted One')).data;
    obs(`DB rows ${r.length}: ${JSON.stringify(r[0] || null)}`);
    if (r[0]) obs('challans for new student: ' + JSON.stringify((await sb.from('fee_challans').select('billing_month,tuition_pkr,status').eq('student_id', r[0].id)).data));
    await go('students');
    await p.getByText('QA-Test Admitted One', { exact: true }).first().click(); await p.waitForTimeout(1200);
    obs('student drawer after reload: ' + (await p.locator('.drawer:visible').last().innerText()).replace(/\s+/g, ' ').slice(0, 700));
  });
  await step('admit student: invalid phone / double click', async () => {
    await go('students'); await open('Add Student');
    await fill('name', 'QA-Test Bad Phone'); await fill('guardian', 'x'); await fill('phone', 'abcdef');
    await submit('Admit student');
    obs('DB after phone "abcdef": ' + JSON.stringify((await sb.from('students').select('guardian_phone,guardian_name').eq('full_name', 'QA-Test Bad Phone')).data));
    await go('students'); await open('Add Student');
    await fill('name', 'QA-Test Double Click'); await fill('guardian', 'QA-Test G'); await fill('phone', '+92 300 1230000');
    await clearT(); await p.locator('button:visible', { hasText: 'Admit student' }).last().dblclick(); await p.waitForTimeout(4000);
    obs('toasts ' + await toasts());
    obs('DB rows after double click: ' + (await sb.from('students').select('id').eq('full_name', 'QA-Test Double Click')).data.length);
  });
  await step('import CSV', async () => {
    await go('students'); await open('Import CSV');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('button:visible', { hasText: 'Download Sample CSV' }).last().click()]);
    const f = path.join(L.OUT, dl.suggestedFilename()); await dl.saveAs(f);
    const raw = fs.readFileSync(f);
    obs(`sample file ${dl.suggestedFilename()} zip=${raw.slice(0, 2).toString() === 'PK'} head=${JSON.stringify(raw.toString().slice(0, 400))}`);
    const head = raw.toString().split(/\r?\n/)[0], cols = head.split(',');
    const row = name => cols.map(c => { const k = c.toLowerCase(); if (/name/.test(k) && /guard/.test(k)) return 'QA-Test Import Guardian'; if (/name/.test(k) && !/class/.test(k)) return name; if (/class/.test(k)) return 'Class One-A'; if (/phone/.test(k)) return '+92 300 5556677'; if (/email/.test(k)) return 'qa-test-import@ilmchain.test'; if (/concession.*type/.test(k)) return 'None'; return ''; }).join(',');
    await p.locator('input[type=file]').last().setInputFiles({ name: 'qa.csv', mimeType: 'text/csv', buffer: Buffer.from([head, row('QA-Test Imported One'), row('=1+2 QA-Test Formula')].join('\n')) });
    await p.waitForTimeout(1500);
    obs('preview: ' + (await p.locator('.drawer:visible, .modal:visible').last().innerText()).replace(/\s+/g, ' ').slice(0, 700));
    await submit(/Import .*Students/);
    obs('DB imported: ' + JSON.stringify((await sb.from('students').select('full_name,class_name').or('full_name.ilike.*Imported One*,full_name.ilike.*Formula*')).data));
  });
  await step('sections: add, delete populated', async () => {
    await go('setup'); await open('Add Section');
    await fill('room', 'QA-77'); await submit('Add section');
    obs('DB new section: ' + JSON.stringify((await sb.from('classes_sections').select('grade,section,room,capacity').eq('room', 'QA-77')).data));
    await go('setup');
    const row = p.locator('#content tr', { hasText: 'Class Two-A' }).last();
    obs('row buttons: ' + JSON.stringify(await row.locator('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') || b.title || b.innerText))));
    const del = row.locator('button[aria-label*="elete" i], button[title*="elete" i]').first();
    if (await del.count()) {
      await del.click(); await p.waitForTimeout(900);
      obs('confirm: ' + (await p.locator('body').innerText()).replace(/\s+/g, ' ').match(/.{0,200}Yes, Delete.{0,40}/)?.[0]);
      await submit('Yes, Delete');
    } else obs('no delete button on a populated section row');
    obs('DB Class Two-A after: ' + JSON.stringify((await sb.from('classes_sections').select('grade,section').eq('campus_id', C1).eq('grade', 'Class Two')).data));
    obs('students still labelled Class Two-A: ' + (await sb.from('students').select('id').eq('campus_id', C1).eq('class_name', 'Class Two-A')).data.length);
  });
  await step('event: add, reload, second admin same campus', async () => {
    await go('setup'); await open('Add Event');
    await fill('title', 'QA-Test Science Fair'); await submit('Add to calendar');
    await go('setup'); obs('after reload has event: ' + (await text()).includes('QA-Test Science Fair'));
    obs('storage: ' + JSON.stringify((await sb.from('platform_settings').select('key,value').ilike('key', '%' + S + '%')).data).slice(0, 700));
    const q = await login('admin2'); await go('setup', q);
    obs('other campus admin sees it: ' + (await text(q)).includes('QA-Test Science Fair')); await q.context().close();
  });
  await step('session: edit', async () => {
    await go('setup'); obs('shown before edit (DB session is 2026-04-01..2027-03-31): ' + around(await text(), /Academic session/, 90));
    await open('Edit Session'); await fill('start', '2026-04-01'); await fill('end', '2027-03-31');
    await submit('Save changes');
    await go('setup'); obs('after reload: ' + around(await text(), /Academic session/, 90));
    obs('DB academic_sessions: ' + JSON.stringify((await sb.from('academic_sessions').select('name,start_date,end_date').eq('school_id', S)).data));
    await go(''); obs('overview header: ' + around(await text(), /Week/, 40));
  });
  await step('rules: edit', async () => {
    await go('setup'); await open('Edit Rules');
    await fill('sibling', '12'); await fill('lateFine', '750'); await submit('Save rules');
    obs('DB: ' + JSON.stringify((await sb.from('discount_rules').select('*').eq('campus_id', C1)).data));
    await go('setup'); obs('after reload: ' + around(await text(), /Discount And Conc|Discount/, 500));
  });
  await step('rules: out of range', async () => {
    await go('setup'); await open('Edit Rules');
    await fill('sibling', '250'); await fill('lateFine', '-5'); await submit('Save rules');
    obs('DB after 250% / -5: ' + JSON.stringify((await sb.from('discount_rules').select('*').eq('campus_id', C1)).data));
  });
  await step('profile: campus profile edit', async () => {
    await go('setup'); await open('Edit Profile');
    await fill('name', 'QA-Test Renamed By East Admin'); await fill('phone', '+92 42 1234567');
    await submit('Save changes');
    obs('DB schools.name (school-wide): ' + JSON.stringify((await sb.from('schools').select('name').eq('id', S).single()).data));
  });
  await step('test: schedule with all fields', async () => {
    await go('test-schedule'); await open('Schedule Test');
    await fill('title', 'QA-Test Practical X'); await fill('time', '11:30'); await fill('dur', '45'); await fill('topics', 'QA-Test syllabus chapters 4 and 5');
    const k = p.locator('.drawer:visible .field', { hasText: 'Type' }).locator('input[placeholder^="Select"]');
    await k.click(); await p.waitForTimeout(400); await p.getByText('Practical', { exact: true }).last().click();
    await submit('Add to schedule');
    obs('DB: ' + JSON.stringify((await sb.from('tests').select('*').eq('title', 'QA-Test Practical X')).data));
    await go('test-schedule'); await p.locator('#content button', { hasText: /^List$/ }).click(); await p.waitForTimeout(800);
    obs('list after reload: ' + around(await text(), /QA-Test Practical X/, 200));
  });
  await step('test: remove + undo', async () => {
    await go('test-schedule'); await p.locator('#content button', { hasText: /^List$/ }).click(); await p.waitForTimeout(800);
    await p.getByText('QA-Test Quiz Upcoming').first().click(); await p.waitForTimeout(1000);
    await submit('Remove');
    obs('DB after Remove: ' + (await sb.from('tests').select('id').eq('title', 'QA-Test Quiz Upcoming')).data.length + ' row(s)');
    const u = p.locator('#toasts button', { hasText: 'Undo' }).last();
    if (await u.count()) { await clearT(); await u.click(); await p.waitForTimeout(3000); obs('undo toasts ' + await toasts()); } else obs('no Undo button');
    obs('DB after Undo: ' + (await sb.from('tests').select('id').eq('title', 'QA-Test Quiz Upcoming')).data.length + ' row(s)');
    await go('test-schedule'); obs('on page after reload: ' + (await text()).includes('QA-Test Quiz Upcoming'));
  });
  await step('ptm: create', async () => {
    await go('ptm'); await open('Schedule PTM');
    await fill('agenda', 'QA-Test PTM agenda'); await fill('venue', 'QA-Test Room 5');
    await p.locator('.drawer:visible input[name=kid]').first().check({ force: true });
    await submit('Schedule PTM');
    await go('ptm'); obs('after reload: ' + around(await text(), /WHEN/, 300));
  });
  await step('ptm: end before start', async () => {
    await go('ptm'); await open('Schedule PTM');
    await fill('agenda', 'QA-Test PTM backwards'); await fill('start', '15:00'); await fill('end', '14:00');
    await p.locator('.drawer:visible input[name=kid]').first().check({ force: true });
    await submit('Schedule PTM');
  });
  await step('siblings: link with portal login', async () => {
    await go('siblings'); await open('Link Siblings');
    await fill('parent', 'QA-Test Family Parent'); await fill('phone', '+92 300 4445566'); await fill('email', 'qa-test-family@ilmchain.test');
    obs('portal checkbox checked by default: ' + await p.locator('.drawer:visible input[name=portal]').isChecked());
    for (const id of ['QAAD-3', 'QAAD-4']) await p.locator(`.drawer:visible input[name=kid][value="${id}"]`).check({ force: true });
    await submit('Link siblings');
    obs('DB family_id: ' + JSON.stringify((await sb.from('students').select('admission_no,family_id').in('admission_no', ['QAAD-3', 'QAAD-4'])).data));
    obs('DB profile for portal email: ' + JSON.stringify((await sb.from('profiles').select('id,role').eq('email', 'qa-test-family@ilmchain.test')).data));
    obs('notification_logs for that email: ' + JSON.stringify((await sb.from('notification_logs').select('*').limit(20)).data).slice(0, 500));
    await go('siblings'); obs('after reload: ' + around(await text(), /Linked Families/, 500));
    const q = await login('admin'); await go('siblings', q);
    obs('second browser: ' + around(await text(q), /Linked Families/, 300)); await q.context().close();
  });
  await step('expense: running cost, decimal, past month, vendor', async () => {
    await go('expenses'); await open('Record Expense');
    await fill('date', X.prev + '-12'); await fill('desc', 'QA-Test Internet prev'); await fill('vendor', 'QA-Test Vendor PTCL'); await fill('amount', '99.9'); await fill('invoice', 'QA-INV-77');
    await submit('Save record');
    obs('DB: ' + JSON.stringify((await sb.from('expenses').select('*').eq('title', 'QA-Test Internet prev')).data));
    await go('expenses'); obs('list after reload: ' + around(await text(), /QA-Test Internet prev/, 130));
  });
  await step('expense: one-time purchase dated previous month', async () => {
    await go('expenses'); await open('Record Expense');
    await p.locator('.drawer:visible button', { hasText: 'One-time purchase' }).click(); await p.waitForTimeout(500);
    await fill('date', X.prev + '-12'); await fill('desc', 'QA-Test Desks prev'); await fill('amount', '30000'); await fill('qty', '12'); await fill('location', 'QA-Test Hall');
    await submit('Save record');
    obs('DB: ' + JSON.stringify((await sb.from('assets').select('*').eq('name', 'QA-Test Desks prev')).data));
    await go('expenses'); obs('list after reload: ' + around(await text(), /QA-Test Desks prev/, 130));
  });
  await step('expense: huge amount', async () => {
    await go('expenses'); await open('Record Expense');
    await fill('desc', 'QA-Test Huge'); await fill('amount', '99999999999');
    await submit('Save record');
    obs('DB: ' + JSON.stringify((await sb.from('expenses').select('amount_pkr').eq('title', 'QA-Test Huge')).data));
  });
  await step('expense: row drawer actions', async () => {
    await go('expenses');
    await p.getByText('QA-Test Water East', { exact: true }).first().click(); await p.waitForTimeout(1000);
    const d = p.locator('.drawer:visible').last();
    obs('drawer: ' + (await d.innerText()).replace(/\s+/g, ' ').slice(0, 500));
    obs('buttons: ' + JSON.stringify(await d.locator('button').evaluateAll(bs => bs.map(b => (b.innerText || b.getAttribute('aria-label') || '') + (b.disabled ? ' [disabled]' : '')))));
  });
  await step('complaint: empty reply, then reply with email box', async () => {
    await go('complaints');
    await p.locator('#content tr', { hasText: 'QA-Test Gate congestion' }).locator('button', { hasText: 'View / Reply' }).click(); await p.waitForTimeout(900);
    obs('drawer: ' + (await p.locator('.drawer:visible').last().innerText()).replace(/\s+/g, ' ').slice(0, 800));
    await submit('Save And Update');
    await p.locator('.drawer:visible textarea').last().fill('QA-Test admin reply');
    obs('email box checked by default: ' + await p.locator('.drawer:visible input[type=checkbox]').last().isChecked());
    await submit('Save And Update');
    obs('DB: ' + JSON.stringify((await sb.from('issues').select('status,official_response').eq('subject', 'QA-Test Gate congestion')).data));
  });
  await step('staff: add teacher', async () => {
    await go('setup'); await open('Add Staff');
    await fill('name', 'QA-Test New Teacher'); await fill('email', 'qa-test-ad-newteacher@ilmchain.test');
    await submit('Add staff');
    obs('after submit overlay: ' + (await p.locator('.drawer:visible, .modal:visible').allInnerTexts()).join(' ').replace(/Password\s*\S+/g, 'Password ***').replace(/\s+/g, ' ').slice(0, 600));
    obs('DB: ' + JSON.stringify((await sb.from('profiles').select('role,campus_id,is_active,title,phone,must_change_password').eq('email', 'qa-test-ad-newteacher@ilmchain.test')).data));
    obs('class One-A teacher_id still fixture teacher: ' + ((await sb.from('classes_sections').select('teacher_id').eq('id', X.classes[0].id).single()).data.teacher_id === X.U.teacher.id));
  });
  await step('staff: list row actions', async () => {
    await go('setup');
    const row = p.locator('#content tr', { hasText: 'QA-Test New Teacher' }).last();
    obs('row: ' + (await row.innerText()).replace(/\s+/g, ' '));
    obs('row controls: ' + JSON.stringify(await row.locator('button, select, input').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') || b.title || b.innerText || b.value))));
    obs('inactive fixture row: ' + (await p.locator('#content tr', { hasText: 'QA-Test Admin Inactive' }).last().innerText().catch(() => 'not listed')).replace(/\s+/g, ' '));
  });
  await step('staff: delete + undo', async () => {
    await go('setup');
    const row = p.locator('#content tr', { hasText: 'QA-Test New Teacher' }).last();
    const before = (await sb.from('profiles').select('id').eq('email', 'qa-test-ad-newteacher@ilmchain.test').maybeSingle()).data;
    await row.locator('button[aria-label*="elete" i], button[title*="elete" i], button[aria-label*="emove" i], button[title*="emove" i]').first().click(); await p.waitForTimeout(900);
    await clearT();
    const yes = p.locator('button:visible', { hasText: /Yes, Delete|Delete/ }).last(); await yes.click(); await p.waitForTimeout(2500);
    obs('toasts ' + await toasts());
    obs('DB right after delete: ' + JSON.stringify((await sb.from('profiles').select('id,is_active').eq('email', 'qa-test-ad-newteacher@ilmchain.test')).data));
    const u = p.locator('#toasts button', { hasText: 'Undo' }).last();
    if (await u.count()) { await clearT(); await u.click(); await p.waitForTimeout(3500); obs('undo toasts ' + await toasts()); } else obs('no Undo button');
    obs(`DB after Undo (before id ${before?.id}): ` + JSON.stringify((await sb.from('profiles').select('id,is_active').eq('email', 'qa-test-ad-newteacher@ilmchain.test')).data));
    await go('setup'); obs('listed after reload: ' + (await text()).includes('QA-Test New Teacher'));
  });
  await step('staff attendance: mark absent', async () => {
    await go('attendance');
    await p.locator('#content button', { hasText: /^Staff/ }).first().click(); await p.waitForTimeout(1500);
    obs('staff tab: ' + around(await text(), /Unmarked/, 700));
    const row = p.locator('#content tr', { hasText: 'QA-Test Teacher' }).first();
    await row.locator('button', { hasText: /^(A|Absent)$/ }).first().click(); await p.waitForTimeout(700);
    const save = p.locator('#content button', { hasText: /^Save/ }).first();
    if (await save.count()) await submit(/^Save/); else { await p.waitForTimeout(2500); obs('no save button; toasts ' + await toasts()); }
    obs('DB staff_attendance: ' + JSON.stringify((await sb.from('staff_attendance').select('staff_id,status,attendance_date').eq('school_id', S)).data));
  });
  await step('student attendance: mark and save', async () => {
    await go('attendance');
    await p.locator('#content input[placeholder^="Select"]').first().click(); await p.waitForTimeout(500);
    await p.getByText('Class Two-A', { exact: true }).last().click(); await p.waitForTimeout(2000);
    await p.locator('#content button', { hasText: 'Mark All Present' }).click(); await p.waitForTimeout(600);
    await submit('Save Attendance');
    obs('DB Class Two-A today: ' + JSON.stringify((await sb.from('attendance').select('status,students!inner(class_name)').eq('campus_id', C1).eq('att_date', X.today).eq('students.class_name', 'Class Two-A')).data));
  });
  await step('settings: save toast count, clear phone, letters in phone', async () => {
    await go('settings');
    const ph = p.locator('#content input[type=tel], #content input[placeholder^="+92"]').first();
    await ph.fill('+92 300 1010101'); await submit('Save Changes');
    obs('DB phone: ' + JSON.stringify((await sb.from('profiles').select('phone').eq('id', X.U.admin.id).single()).data));
    await go('settings');
    await ph.fill(''); await submit('Save Changes');
    obs('DB phone after clearing: ' + JSON.stringify((await sb.from('profiles').select('phone').eq('id', X.U.admin.id).single()).data));
    await go('settings');
    await ph.fill('abcdef'); await submit('Save Changes');
    obs('DB phone after abcdef: ' + JSON.stringify((await sb.from('profiles').select('phone').eq('id', X.U.admin.id).single()).data));
  });
  await step('bell: read state after reload', async () => {
    await go(''); const b = p.locator('.topbar button:has(.bell-dot), .topbar [aria-label*="otification" i]').first();
    const badge = async () => (await b.innerText()).trim() || '0';
    obs('badge before: ' + await badge()); await b.click(); await p.waitForTimeout(800); await b.click(); await p.waitForTimeout(800);
    obs('badge after open+close: ' + await badge()); await go(''); obs('badge after reload: ' + await badge());
  });
  await br.close();
})().catch(e => { console.error('FLOWS FAIL', e.message); process.exit(1); });
