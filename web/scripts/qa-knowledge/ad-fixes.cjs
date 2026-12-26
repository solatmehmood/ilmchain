// School Admin regression checks for QA run 1 blockers (B1-B3) and majors (M1-M16). Asserts; exit 1 on any FAIL.
// Usage: SA_OUT=<scratch> APP_URL=http://localhost:3013 [STEPS=<regex>] node scripts/qa-knowledge/ad-fixes.cjs
// Needs a fresh ad-setup.cjs fixture on the LOCAL database; wrap in qa-db.cjs snapshot / restore.
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { sb } = L;
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ad.json'), 'utf8'));
const { chromium } = require(L.PW);
const [C1, C2] = X.A.campuses, S = X.A.id;
let br, p, pass = 0, fail = 0;
const ok = (name, cond, detail = '') => { cond ? pass++ : fail++; console.log(`  ${cond ? 'PASS' : 'FAIL'} ${name}${detail !== '' ? '  [' + String(detail).slice(0, 300) + ']' : ''}`); };
const watch = c => c.addInitScript(() => {
  window.__t = [];
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && (n.matches('.toast') || n.closest?.('#toasts'))) { const t = (n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim(); if (t) window.__t.push(t); } }))).observe(document, { childList: true, subtree: true });
});
async function login(who, slug = X.A.slug) {
  const c = await br.newContext({ viewport: { width: 1440, height: 1000 } }); await watch(c);
  const q = await c.newPage(); q.setDefaultTimeout(10000);
  await q.goto(`${L.APP}/${slug}/login`, { waitUntil: 'networkidle' });
  const e = X.U[who].email;
  for (let i = 0; i < 10; i++) { await q.fill('input[type=email]', e); await q.waitForTimeout(300); if (await q.inputValue('input[type=email]') === e) break; }
  await q.fill('input[type=password]', X.password); await q.getByRole('button', { name: /^Sign In$/ }).click();
  await q.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 });
  return q;
}
const go = async (s, q = p) => { await q.goto(`${L.APP}/admin${s ? '/' + s : ''}`, { waitUntil: 'networkidle' }); await q.waitForTimeout(2200); };
const text = async (q = p) => (await q.locator('#content').innerText()).replace(/\s+/g, ' ');
const open = async t => { await p.locator('#content button', { hasText: t }).first().click(); await p.waitForTimeout(900); };
const fill = (n, v) => p.locator(`[name="${n}"]:visible`).last().fill(v);
const pick = async (label, v) => {
  await p.locator('.drawer:visible .field', { hasText: label }).locator('input').last().click(); await p.waitForTimeout(400);
  await p.getByText(v, { exact: true }).last().click(); await p.waitForTimeout(200);
};
const submit = async (t, wait = 3500) => {
  await p.evaluate(() => { window.__t = []; });
  await p.locator('button:visible', { hasText: t }).last().click(); await p.waitForTimeout(wait);
  return (await p.evaluate(() => window.__t)).join(' | ');
};
const api = async (q, m, r, data) => (await q.context().request.fetch(`${L.APP}/api/${r}`, { method: m, data, headers: { 'Content-Type': 'application/json' }, failOnStatusCode: false })).status();
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const onlineRow = async (subject, date, time, n) => must(await sb.from('online_classes').insert({ school_id: S, campus_id: C1, session_id: X.A.session, class_name: 'Class One-A', subject, teacher_id: X.U.teacher.id, class_date: date, class_time: time, platform: 'Zoom', meeting_url: 'https://zoom.us/j/9', attendees_count: n, status: 'Scheduled' }));
const step = async (name, fn) => {
  if (process.env.STEPS && !new RegExp(process.env.STEPS).test(name)) return;
  console.log(`\n----- ${name}`);
  try { await fn(); } catch (e) { ok(name + ' ran', false, String(e.message).split('\n').slice(0, 4).join(' | ')); }
  await p.keyboard.press('Escape').catch(() => {}); await p.context().setOffline(false);
};
(async () => {
  br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  p = await login('admin');

  await step('M3 first class is selected on open', async () => {
    await go('attendance');
    ok('M3 students listed without picking a class', (await text()).includes('QA-Test Student 01'));
  });
  await step('M2 overview attendance today', async () => {
    await go('');
    await p.locator('#content', { hasText: /2\/2 sections marked/ }).waitFor({ timeout: 10000 }).catch(() => {});
    const t = await text();
    ok('M2 2/2 sections marked', /2\/2 sections marked/.test(t), (t.match(/Attendance Today.{0,60}/i) || [''])[0]);
  });
  await step('M1 students average', async () => {
    await go('students');
    const t = await text();
    ok('M1 average is 83%', /Average Attendance\s*83(\.3)?%/i.test(t), (t.match(/Average Attendance.{0,50}/i) || [''])[0]);
  });
  await step('M1b reports average', async () => {
    await go('reports');
    const t = await text();
    ok('M1b average is weighted 83%', /Average Attendance\s*83(\.3)?%/i.test(t), (t.match(/Average Attendance.{0,50}/i) || [''])[0]);
  });
  await step('B1 no alert claim', async () => {
    await go('attendance');
    await p.locator('#content input:not([type=hidden])').first().click(); await p.waitForTimeout(500);
    await p.getByText('Class Two-A', { exact: true }).last().click(); await p.waitForTimeout(2500);
    ok('B1 nothing claims alerts before a save', !/absence alert/i.test(await text()));
    await p.locator('#content tr', { hasText: 'QA-Test Student 09' }).getByText('Absent', { exact: true }).click();
    await submit('Save Attendance');
    const rows = must(await sb.from('attendance').select('status').eq('student_id', X.students[8].id).eq('att_date', X.today));
    ok('B1 mark stored', rows[0]?.status === 'Absent');
    ok('B1 nothing claims alerts after a save', !/absence alert/i.test(await text()));
  });
  await step('B2 empty school has no demo data', async () => {
    const q = await login('adminNew', 'qa-test-admin-new');
    for (const s of ['', 'setup']) {
      await go(s, q);
      const t = await text(q);
      ok(`B2 /admin/${s} no demo events`, !/Winter break/i.test(t));
      ok(`B2 /admin/${s} no demo session dates`, !/03 Aug|28 May/.test(t));
    }
    await q.context().close();
  });
  await step('B3 + M16 ended online class', async () => {
    const y = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10);
    await onlineRow('QA-Test Old Class', y, '10:00 AM', 3);
    await go('online');
    const tr = p.locator('#content tr', { hasText: 'QA-Test Old Class' });
    ok('M16 All tab lists a class from an earlier day', await tr.count() > 0);
    if (!await tr.count()) { await p.locator('#content button', { hasText: /History/ }).click(); await p.waitForTimeout(800); }
    ok('B3 page makes no join-log claim', !/recorded automatically|auto-marked present/i.test(await text()));
    ok('B3 list makes no host join claim', !/On Time|Joined 10:00/i.test(await tr.first().innerText()));
    await tr.first().locator('button').last().click(); await p.waitForTimeout(1200);
    const d = (await p.locator('.drawer:visible').last().innerText()).replace(/\s+/g, ' ');
    ok('B3 drawer makes no automatic-attendance claim', !/recorded automatically|auto-marked present/i.test(d), d);
    ok('B3 stored count shown', /3\s*\/\s*8/.test(d), d);
    ok('B3 no student is named present or absent', !/QA-Test Student 0/.test(d));
    ok('B3 no export of invented log', !/Export Log/i.test(d));
    ok('B3 no host join claim', !/On Time|Joined 10:00/i.test(d));
  });
  await step('M4 live status uses the real clock', async () => {
    const n = new Date(Date.now() - 10 * 60e3), h = n.getHours();
    if (n.getDate() !== new Date().getDate()) return console.log('  SKIP within 10 min of midnight');
    await onlineRow('QA-Test Running Now', X.today, `${h % 12 || 12}:${String(n.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`, 2);
    await go('online');
    const t = await p.locator('#content tr', { hasText: 'QA-Test Running Now' }).first().innerText();
    ok('M4 class started 10 min ago is Live', /\bLive\b/.test(t), t.replace(/\s+/g, ' '));
  });
  await step('M6 login email is read-only on edit', async () => {
    await go('setup');
    await p.locator('button[aria-label="Edit QA-Test Accountant"], button[title="Edit QA-Test Accountant"]').first().click(); await p.waitForTimeout(900);
    ok('M6 email input readonly', !(await p.locator('.drawer:visible input[name=email]').isEditable()));
  });
  await step('M8 purchase date', async () => {
    await go('expenses'); await open('Record Expense');
    await p.locator('.drawer:visible button.rcard', { hasText: /One-time purchase/i }).click();
    await fill('date', '2026-11-12'); await fill('desc', 'QA-Test November chairs'); await fill('amount', '4321');
    const t = await submit('Save record');
    const r = must(await sb.from('assets').select('created_at').eq('name', 'QA-Test November chairs'));
    ok('M8 stored with 12 Nov', r[0]?.created_at?.startsWith('2026-11-12'), JSON.stringify(r) + t);
  });
  await step('M9 test fields', async () => {
    await go('test-schedule'); await open('Schedule Test');
    await fill('title', 'QA-Test Chapter Nine'); await fill('topics', 'QA-Test pages 40 to 52');
    await fill('time', '11:30'); await fill('dur', '45');
    await pick('Type', 'Practical');
    await submit('Add to schedule');
    const r = must(await sb.from('tests').select('*').eq('title', 'QA-Test Chapter Nine'))[0];
    ok('M9 type stored', r?.test_type === 'Practical', JSON.stringify(r));
    ok('M9 time stored', String(r?.start_time || '').startsWith('11:30'));
    ok('M9 duration stored', r?.duration_min === 45);
    ok('M9 syllabus stored', r?.topics === 'QA-Test pages 40 to 52');
    await go('test-schedule'); await p.locator('#content button', { hasText: /^List$/ }).click(); await p.waitForTimeout(800);
    const row = await p.locator('#content tr', { hasText: 'QA-Test Chapter Nine' }).first().innerText();
    ok('M9 list after reload shows type, time, duration', /Practical/.test(row) && /11:30/.test(row) && /45/.test(row), row.replace(/\s+/g, ' '));
  });
  await step('M10 + M11 admit', async () => {
    const before = must(await sb.from('students').select('roll_no').eq('campus_id', C1).eq('class_name', 'Class One-A'));
    const next = Math.max(0, ...before.map(x => x.roll_no)) + 1;
    await go('students'); await open('Add Student');
    await fill('name', 'QA-Test Full Fields'); await p.locator('.drawer:visible').getByText('Male', { exact: true }).click();
    await fill('dob', '2019-03-04'); await fill('guardian', 'QA-Test Mother'); await pick('Relation', 'Mother');
    await fill('phone', '+92 300 7778899'); await fill('address', 'QA-Test Street 9');
    const t = await submit('Add Student', 4500);
    const r = must(await sb.from('students').select('*').eq('full_name', 'QA-Test Full Fields'))[0];
    ok('M10 gender stored', r?.gender === 'Male', JSON.stringify(r));
    ok('M10 date of birth stored', r?.date_of_birth === '2019-03-04');
    ok('M10 relation stored', r?.guardian_relation === 'Mother');
    ok('M10 address stored', r?.address === 'QA-Test Street 9');
    ok('M11 roll is next in class', r?.roll_no === next, `db ${r?.roll_no} expected ${next}`);
    ok('M11 toast shows the stored roll', new RegExp(`roll ${String(next).padStart(2, '0')}\\b`, 'i').test(t), t);
  });
  await step('M11 import + display', async () => {
    const before = must(await sb.from('students').select('roll_no').eq('campus_id', C1).eq('class_name', 'Class One-A'));
    const max = Math.max(...before.map(x => x.roll_no));
    const st = await api(p, 'POST', 'admin/students/import', { rows: [1, 2].map(i => ({ rowNum: i + 1, full_name: `QA-Test Imp ${i}`, class_name: 'Class One-A', guardian_name: 'QA-Test IG', guardian_phone: '+92 300 5556677', concession_type: 'None', concession_value: 0, concession_unit: 'pct', ...(i === 1 ? { gender: 'Female' } : {}) })) });
    const r = must(await sb.from('students').select('*').like('full_name', 'QA-Test Imp %').order('full_name'));
    ok('M11 imported rolls continue the class', JSON.stringify(r.map(x => x.roll_no)) === JSON.stringify([max + 1, max + 2]), st + ' ' + JSON.stringify(r.map(x => x.roll_no)));
    ok('M10 import keeps gender', r[0]?.gender === 'Female');
    must(await sb.from('students').update({ roll_no: 77 }).eq('id', r[1].id));
    await go('exams');
    const row = (await p.locator('#content tr', { hasText: 'QA-Test Imp 2' }).first().innerText()).replace(/\s+/g, ' ');
    ok('M11 exams shows the stored roll', /^\s*77\b/.test(row), row);
  });
  await step('M12 offline save', async () => {
    await go('expenses'); await open('Record Expense');
    await fill('desc', 'QA-Test offline'); await fill('amount', '500');
    await p.context().setOffline(true);
    const t = await submit('Save record');
    ok('M12 no success toast when the save fails', !/Expense Recorded/i.test(t), t);
    ok('M12 error is shown', t.length > 0, t);
    ok('M12 one plain message', await p.locator('.toast:visible').count() === 1 && /Could Not Reach The Server/i.test(t) && !/Failed To Fetch/i.test(t), t);
    ok('M12 drawer stays open with the input', await p.locator('.drawer:visible [name=desc]').count() > 0);
    ok('M12 nothing stored', must(await sb.from('expenses').select('id').eq('title', 'QA-Test offline')).length === 0);
  });
  await step('M13 modules off', async () => {
    const q = await login('adminOff', 'qa-test-admin-off');
    const calls = [
      ['POST', 'admin/expenses-assets', { kind: 'expense', category: 'Supplies', title: 'QA-Test off', amount_pkr: 10 }],
      ['POST', 'admin/expenses-assets', { kind: 'asset', category: 'Facility', name: 'QA-Test off', value_pkr: 10 }],
      ['POST', 'admin/tests', { class_name: 'X', subject: 'English', title: 'QA-Test off', test_date: X.today, total_marks: 10 }],
      ['PUT', 'admin/ptms', { ptms: [] }],
      ['POST', 'admin/students', { full_name: 'QA-Test off', class_name: 'X', guardian_name: 'G' }],
      ['POST', 'admin/students/import', { rows: [{ full_name: 'QA-Test off', class_name: 'X', guardian_name: 'G' }] }],
      ['POST', 'admin/families', { student_ids: [] }],
    ];
    for (const [m, r, b] of calls) { const s = await api(q, m, r, b); ok(`M13 ${m} ${r} ${b.kind || ''} refused`, s === 403, s); }
    await q.context().close();
  });
  await step('M14 session', async () => {
    await go('setup'); await open('Edit Session');
    await fill('start', '2026-05-11'); await fill('end', '2027-02-19'); await submit('Save changes');
    const r = must(await sb.from('academic_sessions').select('start_date,end_date').eq('id', X.A.session).single());
    ok('M14 stored in academic_sessions', r.start_date === '2026-05-11' && r.end_date === '2027-02-19', JSON.stringify(r));
    const q = await login('admin2'); await go('setup', q);
    ok('M14 other campus sees it', /11 May/.test(await text(q)));
    await q.context().close();
  });
  await step('M15 staff attendance scope', async () => {
    const post = id => api(p, 'POST', 'admin/staff-attendance', { date: X.today, entries: [{ staff_id: id, status: 'A' }] });
    ok('M15 own staff saves', await post(X.U.teacher.id) === 200);
    ok('M15 other campus refused', [403, 404].includes(await post(X.U.teacher2.id)));
    ok('M15 other school refused', [403, 404].includes(await post(X.U.teacherB.id)));
    ok('M15 no foreign rows', must(await sb.from('staff_attendance').select('id').in('staff_id', [X.U.teacher2.id, X.U.teacherB.id])).length === 0);
  });
  await step('M5 sibling link', async () => {
    const ids = [X.students[4].id, X.students[5].id], email = 'qa-test-ad-family@ilmchain.test';
    const adm = must(await sb.from('students').select('id,admission_no').in('id', ids));
    await go('siblings'); await open(/Link Siblings/i);
    for (const s of adm) await p.locator(`.drawer:visible input[name=kid][value="${s.admission_no}"]`).check({ force: true });
    await fill('parent', 'QA-Test Family Parent'); await fill('phone', '+92 300 1112233'); await fill('email', email);
    const t = await submit(/Link Siblings/i, 6000);
    const r = must(await sb.from('students').select('family_id').in('id', ids));
    ok('M5 family_id stored on both', r.length === 2 && r[0].family_id && r[0].family_id === r[1].family_id, JSON.stringify(r) + t);
    const par = must(await sb.from('profiles').select('id,role,campus_id').eq('email', email));
    ok('M5 admin is shown the parent login to hand over', /Parent login credentials/i.test(await p.locator('.drawer:visible').last().innerText().catch(() => '')));
    ok('M5 parent login created', par.length === 1 && par[0].role === 'parent');
    ok('M5 both children linked to it', par[0] && must(await sb.from('parent_students').select('student_id').eq('parent_id', par[0].id)).length === 2);
    await go('siblings');
    ok('M5 family survives reload', (await text()).includes('QA-Test Student 05'));
    const west = must(await sb.from('students').select('id').eq('campus_id', C2).limit(1))[0];
    ok('M5 other campus student refused', [403, 404].includes(await api(p, 'POST', 'admin/families', { student_ids: [ids[0], west.id] })));
    const staffMail = await api(p, 'POST', 'admin/families', { student_ids: ids, portal: true, parent: { name: 'X', phone: '+92 300 1112233', email: X.U.teacher.email } });
    ok('M5 a staff email cannot become the family login', staffMail === 409, staffMail);
  });
  await step('M7 delete + undo', async () => {
    const id = X.U.accountant.id;
    const n = async () => (await sb.from('notification_logs').select('id', { count: 'exact', head: true }).eq('recipient', X.U.accountant.email)).count;
    const logs0 = await n();
    const del = async () => {
      await go('setup');
      await p.locator('button[aria-label="Delete QA-Test Accountant"], button[title="Delete QA-Test Accountant"]').first().click(); await p.waitForTimeout(900);
      await p.locator('button:visible', { hasText: /Yes, Delete/ }).last().click(); await p.waitForTimeout(2500);
    };
    await del();
    const mid = must(await sb.from('profiles').select('is_active').eq('id', id));
    ok('M7 access ends at once, account kept for Undo', mid[0]?.is_active === false, JSON.stringify(mid));
    await p.locator('#toasts button', { hasText: 'Undo' }).last().click(); await p.waitForTimeout(4500);
    const back = must(await sb.from('profiles').select('id,is_active').eq('email', X.U.accountant.email));
    ok('M7 Undo restores the same account', back.length === 1 && back[0].id === id && back[0].is_active === true, JSON.stringify(back));
    ok('M7 Undo sends no credentials email', await n() === logs0);
    await del();
    await p.waitForTimeout(12500);
    ok('M7 without Undo the account is removed', must(await sb.from('profiles').select('id').eq('id', id)).length === 0);
  });
  await step('D1 only the Executive renames the school', async () => {
    const name = async () => must(await sb.from('schools').select('name').eq('id', S).single()).name;
    const orig = await name();
    const st = await api(p, 'PATCH', 'admin/branding', { name: 'QA-Test renamed by campus admin' });
    ok('D1 campus admin rename refused', st === 403, st);
    ok('D1 name unchanged in DB', await name() === orig, await name());
    ok('D1 campus admin still saves own campus profile', await api(p, 'PATCH', 'admin/branding', { profile: { motto: 'QA-Test east motto' } }) === 200);
    ok('D1 that profile is stored for this campus only', must(await sb.from('platform_settings').select('key').eq('key', `campus_profile:${S}:${C1}`)).length === 1);
    await go('setup'); await open('Edit Profile');
    ok('D1 name field is read-only for campus admin', !(await p.locator('.drawer:visible input[name=name]').isEditable()));
    const q = await login('group');
    await q.goto(`${L.APP}/executive/settings`, { waitUntil: 'networkidle' }); await q.waitForTimeout(2200);
    const f = q.locator('#sg-school-name');
    ok('D1 Executive has a school name field', await f.count() === 1);
    if (await f.count()) {
      await f.fill('QA-Test Renamed By Executive');
      await q.getByRole('button', { name: /Save School Name/i }).click(); await q.waitForTimeout(3000);
      ok('D1 Executive rename is stored', await name() === 'QA-Test Renamed By Executive', await name());
      await q.reload({ waitUntil: 'networkidle' }); await q.waitForTimeout(2200);
      ok('D1 Executive sees the new name after reload', await f.inputValue() === 'QA-Test Renamed By Executive');
    }
    await go('settings');
    ok('D1 campus admin settings has no school name field', await p.locator('#sg-school-name').count() === 0);
    await q.context().close();
    must(await sb.from('schools').update({ name: orig }).eq('id', S));
  });
  await step('D2 sample CSV is a plain CSV', async () => {
    await go('students'); await open('Import Students');
    const [d] = await Promise.all([p.waitForEvent('download'), p.locator('button:visible', { hasText: 'Download Sample CSV' }).first().click()]);
    const file = path.join(L.OUT, d.suggestedFilename()); await d.saveAs(file);
    const head = fs.readFileSync(file);
    ok('D2 file name ends in .csv', /\.csv$/i.test(d.suggestedFilename()), d.suggestedFilename());
    ok('D2 file content is not a zip', head.subarray(0, 2).toString() !== 'PK');
    await p.evaluate(() => { window.__t = []; });
    await p.locator('input[type=file][accept=".csv,text/csv"]').setInputFiles(file); await p.waitForTimeout(1500);
    ok('D2 the downloaded file is accepted by the import picker', (await p.locator('body').innerText()).includes(d.suggestedFilename()), (await p.evaluate(() => window.__t)).join(' | '));
    fs.unlinkSync(file);
  });
  await step('D3 unlinked child leaves the family parent login', async () => {
    const kids = [1, 2, 3].map(i => X.students[i].id), email = 'qa-test-ad-family3@ilmchain.test';
    const names = ['02', '03', '04'].map(n => `QA-Test Student ${n}`);
    // Student 02 also has their own guardian login, linked outside Sibling Links: it must never be touched.
    must(await sb.from('parent_students').insert({ parent_id: X.U.parent.id, student_id: kids[0], school_id: S }));
    const own = async () => must(await sb.from('parent_students').select('parent_id').eq('parent_id', X.U.parent.id).eq('student_id', kids[0])).length;
    const made = await api(p, 'POST', 'admin/families', { student_ids: kids, portal: true, parent: { name: 'QA-Test Family Three', phone: '+92 300 1112233', email } });
    ok('D3 family of three created', made === 201, made);
    const pid = must(await sb.from('profiles').select('id').eq('email', email).single()).id;
    const { error } = await sb.auth.admin.updateUserById(pid, { password: X.password }); if (error) throw new Error(error.message);
    must(await sb.from('profiles').update({ must_change_password: false }).eq('id', pid));
    X.U.family3 = { email };
    const q = await login('family3');
    const sees = async () => { const r = await q.context().request.get(`${L.APP}/api/parent/children`); return (await r.json()).children.map(c => c.full_name).sort(); };
    ok('D3 parent sees all three', (await sees()).join() === names.join(), await sees());
    await go('siblings');
    await p.locator('#content button[aria-label="Unlink QA-Test Student 02"]').click(); await p.waitForTimeout(4000);
    ok('D3 after unlink the parent sees two', (await sees()).join() === names.slice(1).join(), await sees());
    ok("D3 the child's own guardian login keeps access", await own() === 1);
    await p.locator('#toasts button', { hasText: 'Undo' }).last().click(); await p.waitForTimeout(4500);
    ok('D3 Undo gives the parent all three again', (await sees()).join() === names.join(), await sees());
    // Two left: unlinking one dissolves the family; only the clicked child leaves the login.
    await go('siblings');
    await p.locator('#content button[aria-label="Unlink QA-Test Student 02"]').click(); await p.waitForTimeout(4000);
    await go('siblings');
    await p.locator('#content button[aria-label="Unlink QA-Test Student 03"]').click(); await p.waitForTimeout(4000);
    ok('D3 last pair: only the clicked child leaves', (await sees()).join() === names[2], await sees());
    // Whole-family unlink from the Manage drawer.
    const again = await api(p, 'POST', 'admin/families', { student_ids: kids, portal: true, parent: { name: 'QA-Test Family Three', phone: '+92 300 1112233', email } });
    ok('D3 relinked', again === 201 && (await sees()).join() === names.join(), await sees());
    await go('siblings');
    await p.locator('#content .fam-card', { hasText: 'QA-Test Student 04' }).locator('button', { hasText: 'Manage' }).click(); await p.waitForTimeout(1000);
    await p.locator('button:visible', { hasText: 'Unlink family' }).click(); await p.waitForTimeout(4500);
    ok('D3 Unlink family removes all three from the login', (await sees()).length === 0, await sees());
    ok("D3 own guardian login still intact", await own() === 1);
    // A restore request cannot grant access to someone who is not a parent of this school, or to another campus's child.
    const bad1 = await api(p, 'POST', 'admin/families', { assign: { [kids[0]]: 'FAM-QA1' }, restore: [{ parent_id: X.U.teacher.id, student_id: kids[0], family_id: 'FAM-QA1' }] });
    ok('D3 restore for a non-parent is refused', bad1 >= 400 && bad1 < 500, bad1);
    const bad2 = await api(p, 'POST', 'admin/families', { assign: { [kids[0]]: 'FAM-QA1' }, restore: [{ parent_id: pid, student_id: X.students[12].id, family_id: 'FAM-QA1' }] });
    ok('D3 restore for another campus child is refused', bad2 >= 400 && bad2 < 500, bad2);
    // Manage > change the login email: the previous family login loses the children.
    const fam = await p.context().request.post(`${L.APP}/api/admin/families`, { data: { student_ids: kids, portal: true, parent: { name: 'QA-Test Family Three', phone: '+92 300 1112233', email } } });
    const fid = (await fam.json()).family_id;
    ok('D3 linked again before email change', (await sees()).join() === names.join(), await sees());
    const sw = await api(p, 'POST', 'admin/families', { student_ids: kids, family_id: fid, portal: true, parent: { name: 'QA-Test Family New', phone: '+92 300 1112233', email: 'qa-test-ad-family3b@ilmchain.test' } });
    ok('D3 after the login email changes, the old login sees none', sw === 201 && (await sees()).length === 0, `${sw} ${await sees()}`);
    await q.context().close();
  });

  // ---- Minors m1-m15 of QA run 1 ----
  const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  const resp = async (m, r, data) => { const x = await p.context().request.fetch(`${L.APP}/api/${r}`, { method: m, data, headers: { 'Content-Type': 'application/json' }, failOnStatusCode: false }); return `${x.status()} ${(await x.text()).slice(0, 220)}`; };
  const clean4xx = (name, r) => ok(name, /^4\d\d /.test(r) && !/syntax|out of range for type|integer|violates|TypeError/i.test(r), r);
  await step('m1 bad input answers 4xx', async () => {
    await go('');
    clean4xx('m1 numeric full_name', await resp('POST', 'admin/students', { full_name: 123, class_name: 'Class One-A', guardian_name: 'x' }));
    clean4xx('m1 huge expense', await resp('POST', 'admin/expenses-assets', { kind: 'expense', title: 'QA-Test huge', category: 'Utilities', amount_pkr: 99999999999 }));
    clean4xx('m1 huge asset', await resp('POST', 'admin/expenses-assets', { kind: 'asset', name: 'QA-Test huge', category: 'Facility', value_pkr: 99999999999 }));
    clean4xx('m1 numeric expense title', await resp('POST', 'admin/expenses-assets', { kind: 'expense', title: 5, category: 'Utilities', amount_pkr: 10 }));
    clean4xx('m1 class id not a uuid', await resp('DELETE', 'admin/classes?id=not-a-uuid'));
    clean4xx('m1 test id not a uuid', await resp('DELETE', 'admin/tests?id=not-a-uuid'));
    clean4xx('m1 expense id not a uuid', await resp('DELETE', 'admin/expenses-assets?kind=expense&id=not-a-uuid'));
  });
  await step('m2 other-campus delete is 404', async () => {
    const row = must(await sb.from('expenses').insert({ school_id: S, campus_id: C2, session_id: X.A.session, expense_month: X.today.slice(0, 7), expense_date: X.today, category: 'Utilities', title: 'QA-Test m2 other campus', amount_pkr: 5, status: 'Paid' }).select('id').single());
    await go('');
    const r = await resp('DELETE', `admin/expenses-assets?kind=expense&id=${row.id}`);
    ok('m2 answers 404', r.startsWith('404'), r);
    ok('m2 row untouched', (await sb.from('expenses').select('id').eq('id', row.id)).data.length === 1);
    await sb.from('expenses').delete().eq('id', row.id);
  });
  await step('m3 no raw ids', async () => {
    const row = must(await sb.from('expenses').insert({ school_id: S, campus_id: C1, session_id: X.A.session, expense_month: X.today.slice(0, 7), expense_date: X.today, category: 'Utilities', title: 'QA-Test m3 expense', amount_pkr: 7, status: 'Paid' }).select('id').single());
    await go('online');
    let t = await text();
    ok('m3 online rows', !UUID.test(t), (t.match(UUID) || [''])[0]);
    await p.locator('#content tr.click').first().click(); await p.waitForTimeout(1200);
    t = await p.locator('.drawer:visible').last().innerText();
    ok('m3 online drawer', !UUID.test(t), (t.match(UUID) || [''])[0]);
    await go('expenses');
    t = await text();
    ok('m3 expense rows', t.includes('QA-Test m3 expense') && !UUID.test(t), (t.match(UUID) || [''])[0]);
    await p.locator('#content tr', { hasText: 'QA-Test m3 expense' }).click(); await p.waitForTimeout(1200);
    t = await p.locator('.drawer:visible').last().innerText();
    ok('m3 expense drawer', !UUID.test(t), (t.match(UUID) || [''])[0]);
    await go('complaints');
    t = await text();
    ok('m3 complaint rows', !UUID.test(t), (t.match(UUID) || [''])[0]);
    await p.locator('#content tr.click').first().click(); await p.waitForTimeout(1200);
    t = await p.locator('.drawer:visible').last().innerText();
    ok('m3 complaint drawer', !UUID.test(t), (t.match(UUID) || [''])[0]);
    await p.locator('.drawer:visible textarea').last().fill('QA-Test reply m3');
    const notify = p.locator('.drawer:visible input[type=checkbox]');
    if (await notify.count() && await notify.first().isChecked()) await notify.first().uncheck({ force: true });
    const ts = await submit('Save And Update', 4500);
    ok('m3 response toast', /Response sent/i.test(ts) && !UUID.test(ts), ts);
    await sb.from('expenses').delete().eq('id', row.id);
  });
  await step('m4 fractional amount is refused', async () => {
    await go('expenses'); await open('Record Expense');
    await fill('desc', 'QA-Test m4 fraction'); await fill('amount', '99.9');
    await submit('Save record', 2500);
    ok('m4 nothing stored', (await sb.from('expenses').select('id').eq('title', 'QA-Test m4 fraction')).data.length === 0);
    const t = (await p.locator('.drawer:visible').count()) ? await p.locator('.drawer:visible').last().innerText() : '';
    ok('m4 the form says why', /whole/i.test(t), t.replace(/\s+/g, ' ').slice(-200));
    clean4xx('m4 API refuses 99.9', await resp('POST', 'admin/expenses-assets', { kind: 'expense', title: 'QA-Test m4 api', category: 'Utilities', amount_pkr: 99.9 }));
  });
  await step('m5 expense and asset details are stored', async () => {
    await go('expenses'); await open('Record Expense');
    await fill('desc', 'QA-Test m5 expense'); await fill('amount', '1200'); await fill('vendor', 'QA-Test Vendor Co'); await fill('invoice', 'INV-QA-77');
    await pick('Payment method', 'Cheque');
    await submit('Save record');
    const e = (await sb.from('expenses').select('*').eq('title', 'QA-Test m5 expense')).data[0] || {};
    ok('m5 vendor', e.vendor === 'QA-Test Vendor Co', e.vendor);
    ok('m5 payment method', e.payment_method === 'Cheque', e.payment_method);
    ok('m5 invoice no', e.invoice_no === 'INV-QA-77', e.invoice_no);
    await go('expenses');
    ok('m5 vendor in the list', (await text()).includes('QA-Test Vendor Co'));
    await p.locator('#content tr', { hasText: 'QA-Test m5 expense' }).click(); await p.waitForTimeout(1200);
    const d = await p.locator('.drawer:visible').last().innerText();
    ok('m5 drawer shows method and invoice', /Cheque/.test(d) && /INV-QA-77/.test(d), d.replace(/\s+/g, ' '));
    await go('expenses'); await open('Record Expense');
    await p.locator('.drawer:visible .rcard', { hasText: 'One-time purchase' }).click(); await p.waitForTimeout(400);
    await fill('desc', 'QA-Test m5 asset'); await fill('amount', '5000'); await fill('location', 'QA-Test Lab 6');
    await submit('Save record');
    const a = (await sb.from('assets').select('*').eq('name', 'QA-Test m5 asset')).data[0] || {};
    ok('m5 asset location', a.location === 'QA-Test Lab 6', a.location);
  });
  await step('m6 phone with letters is refused', async () => {
    const get = async () => (await sb.from('profiles').select('phone').eq('id', X.U.admin.id).single()).data.phone;
    const before = await get();
    await go('settings');
    await p.locator('#content input[type=tel], #content input[placeholder^="+92"]').first().fill('abcdef');
    const ts = await submit('Save Changes', 3000);
    ok('m6 form refuses', (await get()) === before && /valid phone/i.test(ts), ts);
    clean4xx('m6 API refuses', await resp('PATCH', 'auth/me', { phone: 'abcdef' }));
  });
  await step('m7 read notifications stay read', async () => {
    await go('');
    const b = p.locator('.topbar button:has(.bell-dot), .topbar [aria-label*="otification" i]').first();
    const badge = async () => (await b.innerText()).trim() || '0';
    const before = await badge();
    ok('m7 there is something unread first', before !== '0', before);
    await b.click(); await p.waitForTimeout(800);
    const all = p.locator('button:visible', { hasText: /Mark all/i });
    if (await all.count()) { await all.first().click(); await p.waitForTimeout(800); }
    ok('m7 read now', (await badge()) === '0', await badge());
    await p.waitForTimeout(1500);
    await go('');
    ok('m7 still read after reload', (await badge()) === '0', await badge());
  });
  await step('m8 inactive staff', async () => {
    await go('attendance');
    await p.locator('#content .segx button', { hasText: /^Staff/ }).click(); await p.waitForTimeout(2000);
    const t = await text();
    ok('m8 register lists active staff', t.includes('QA-Test'), t.slice(0, 200));
    ok('m8 register leaves out the inactive account', !t.includes('QA-Test Admin Inactive'));
    const active = (await sb.from('profiles').select('full_name,is_active').eq('campus_id', C1).in('role', ['admin', 'teacher', 'accountant'])).data.filter(x => x.is_active).length;
    await go('');
    const o = (await text()).match(/(\d+)\s*\d* teachers? · (\d+) admin/i);
    const sub = (await text()).match(/(\d+) teachers? · (\d+) admin & accounts/i);
    ok('m8 Overview counts active staff only', sub && +sub[1] + +sub[2] === active, `${sub && sub[0]} active=${active}`);
  });
  await step('m10 one set of export buttons', async () => {
    for (const s of ['students', 'online', 'test-schedule', 'expenses', 'complaints']) {
      await go(s);
      const b = (await p.locator('#content .page-head .page-actions button').allInnerTexts()).map(x => x.trim());
      ok(`m10 /admin/${s} CSV only, no PDF or Export`, b.includes('CSV') && !b.includes('PDF') && !b.includes('Export'), b.join(', '));
    }
  });
  await step('m12 + m14 empty school', async () => {
    const q = await login('adminNew', 'qa-test-admin-new');
    await q.goto(`${L.APP}/admin/test-reports`, { waitUntil: 'networkidle' }); await q.waitForTimeout(2500);
    const t = await text(q);
    ok('m12 sentence is complete', !/No marked tests for\s+yet/.test(t) && /No (marked tests|classes)/.test(t), (t.match(/No .{0,70}/) || [''])[0]);
    await go('', q);
    const ticks = await q.locator('#content svg .ch-grid text').allTextContents();
    const o = await text(q);
    ok('m14 no repeated axis labels', ticks.length ? new Set(ticks).size === ticks.length : /No expenses/i.test(o), ticks.join(','));
    await q.context().close();
  });
  await step('m15 login error stays', async () => {
    const c = await br.newContext(); const q = await c.newPage();
    await q.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 10; i++) { await q.fill('input[type=email]', X.U.admin.email); await q.waitForTimeout(300); if (await q.inputValue('input[type=email]') === X.U.admin.email) break; }
    await q.fill('input[type=password]', 'wrong-' + Date.now());
    await q.getByRole('button', { name: /^Sign In$/ }).click();
    await q.waitForTimeout(9000);
    const t = (await q.locator('body').innerText()).replace(/\s+/g, ' ');
    ok('m15 error still on screen after 9s', /Invalid email or password/i.test(t), t.slice(0, 300));
    await q.fill('input[type=password]', 'x'); await q.waitForTimeout(500);
    ok('m15 editing clears it', !/Invalid email or password/i.test(await q.locator('body').innerText()));
    await c.close();
  });
  await br.close();
  console.log(`\nSUMMARY pass=${pass} fail=${fail}`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('FIXES FAIL', e.message); process.exit(1); });
