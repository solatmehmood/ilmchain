// School Admin second-pass checks: isolation positive controls, ended online-class log, session edit, neutral test type, form errors, login messages, staff status, result card.
// Usage: SA_OUT=<scratch> APP_URL=http://localhost:3013 node scripts/qa-knowledge/ad-verify.cjs   (fresh ad-setup.cjs fixture; snapshot before, restore after)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const L = require('./sa-lib.cjs'); const { sb } = L;
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ad.json'), 'utf8'));
const { chromium } = require(L.PW);
const [C1, C2] = X.A.campuses, S = X.A.id;
let br, p;
const obs = m => console.log('  OBS ' + m);
const watch = c => c.addInitScript(() => {
  window.__t = [];
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && (n.matches('.toast') || n.closest?.('#toasts'))) { const t = (n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim(); if (t) window.__t.push(t); } }))).observe(document, { childList: true, subtree: true });
});
async function attempt(q, email, pw) {
  await q.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await q.fill('input[type=email]', email); await q.waitForTimeout(300); if (await q.inputValue('input[type=email]') === email) break; }
  await q.fill('input[type=password]', pw); await q.getByRole('button', { name: /^Sign In$/ }).click();
}
async function login(who) {
  const c = await br.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true }); await watch(c);
  const q = await c.newPage(); q.setDefaultTimeout(10000);
  await attempt(q, X.U[who].email, X.password);
  await q.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 });
  return q;
}
const go = async (s, q = p) => { await q.goto(`${L.APP}/admin${s ? '/' + s : ''}`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1900); };
const open = async t => { await p.locator('#content button', { hasText: t }).first().click(); await p.waitForTimeout(900); };
const fill = async (n, v) => p.locator(`[name="${n}"]:visible`).last().fill(v);
const submit = async t => {
  await p.evaluate(() => { window.__t = []; });
  await p.locator('button:visible', { hasText: t }).last().click(); await p.waitForTimeout(3000);
  obs('toasts ' + JSON.stringify(await p.evaluate(() => window.__t)) + ' form-error ' + JSON.stringify(await p.locator('.form-error:visible').allInnerTexts()));
};
const text = async (q = p) => (await q.locator('#content').innerText()).replace(/\s+/g, ' ');
const around = (t, re, n = 260) => { const i = t.search(re); return i < 0 ? `(no match for ${re})` : t.slice(Math.max(0, i - 40), i + n); };
const call = async (m, r, data) => { const x = await p.context().request.fetch(`${L.APP}/api/${r}`, { method: m, data, headers: { 'Content-Type': 'application/json' }, failOnStatusCode: false }); return `${x.status()} ${(await x.text()).slice(0, 220)}`; };
const one = async (t, id, col) => JSON.stringify((await sb.from(t).select(col).eq('id', id).maybeSingle()).data);
const step = async (name, fn) => { if (process.env.STEPS && !new RegExp(process.env.STEPS).test(name)) return; console.log(`\n----- ${name}`); try { await fn(); } catch (e) { console.log('  NOT-RUN ' + String(e.message).split('\n').slice(0, 5).join(' | ')); } await p.keyboard.press('Escape').catch(() => {}); };
(async () => {
  br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  p = await login('admin'); await go('');
  await step('isolation with positive controls', async () => {
    const own = X.classes[0].id, west = X.classes[2].id;
    for (const [l, id] of [['OWN', own], ['WEST', west]]) obs(`${l} class PATCH {class_id, room}: ${await call('PATCH', 'admin/classes', { class_id: id, room: 'QA-PC' })} -> ${await one('classes_sections', id, 'room')}`);
    const ids = [['OWN', X.issues[1].id], ['WEST', X.issues[2].id], ['OTHER-SCHOOL', X.foreignIssue]];
    for (const [l, id] of ids) obs(`${l} issue PATCH: ${await call('PATCH', 'executive/issues', { id, status: 'In Review', official_response: 'QA-PC reply', notify: false })} -> ${await one('issues', id, 'official_response')}`);
    for (const [l, id] of [['OWN', X.U.teacher.id], ['WEST', X.U.teacher2.id], ['OTHER-SCHOOL', X.U.teacherB.id]]) obs(`${l} staff-attendance POST: ${await call('POST', 'admin/staff-attendance', { date: X.today, entries: [{ staff_id: id, status: 'A' }] })} -> ${JSON.stringify((await sb.from('staff_attendance').select('school_id,campus_id,status').eq('staff_id', id)).data)}`);
    for (const [l, c] of [['OWN', C1], ['WEST', C2]]) {
      const id = (await sb.from('expenses').select('id').eq('campus_id', c).eq('expense_month', X.month).limit(1).single()).data.id;
      obs(`${l} expense DELETE: ${await call('DELETE', 'admin/expenses-assets?kind=expense&id=' + id)} -> ${await one('expenses', id, 'title')}`);
    }
  });
  await step('ended online class: per-student log', async () => {
    const d = X.today; // the default list shows today's classes only (M16)
    const r = await sb.from('online_classes').insert({ school_id: S, campus_id: C1, session_id: X.A.session, class_name: 'Class One-A', subject: 'QA-Test Ended Class', teacher_id: X.U.teacher.id, class_date: d, class_time: '8:00 AM', platform: 'Zoom', meeting_url: 'https://zoom.us/j/9', attendees_count: 3, status: 'Scheduled' });
    if (r.error) throw new Error(r.error.message);
    obs('DB holds for this class only attendees_count=3; no per-student rows exist');
    await go('online');
    await p.locator('#content tr', { hasText: 'QA-Test Ended Class' }).locator('button').last().click(); await p.waitForTimeout(1200);
    obs('drawer: ' + (await p.locator('.drawer:visible').last().innerText()).replace(/\s+/g, ' ').slice(0, 1300));
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('.drawer:visible button', { hasText: 'Export log' }).click()]);
    const f = path.join(L.OUT, dl.suggestedFilename()); await dl.saveAs(f);
    obs('export: ' + (f.endsWith('.zip') ? execFileSync('unzip', ['-p', f]).toString() : fs.readFileSync(f, 'utf8')).replace(/\r?\n/g, ' || '));
  });
  await step('session edit with dates that differ from DB', async () => {
    await go('setup'); await open('Edit Session'); await fill('start', '2026-05-11'); await fill('end', '2027-02-19'); await submit('Save changes');
    await go('setup'); obs('East after reload: ' + around(await text(), /Academic session/, 90));
    obs('DB academic_sessions: ' + JSON.stringify((await sb.from('academic_sessions').select('name,start_date,end_date').eq('school_id', S)).data));
    const q = await login('admin2'); await go('setup', q); obs('West admin sees: ' + around(await text(q), /Academic session/, 90)); await q.context().close();
  });
  await step('test type with a neutral title', async () => {
    await go('test-schedule'); await open('Schedule Test');
    await fill('title', 'QA-Test Chapter Nine'); await fill('topics', 'QA-Test topics');
    await p.locator('.drawer:visible .field', { hasText: 'Type' }).locator('input[placeholder^="Select"]').click(); await p.waitForTimeout(400);
    await p.getByText('Practical', { exact: true }).last().click();
    await submit('Add to schedule');
    await go('test-schedule'); await p.locator('#content button', { hasText: /^List$/ }).click(); await p.waitForTimeout(800);
    obs('list after reload: ' + around(await text(), /QA-Test Chapter Nine/, 160));
  });
  await step('rules out of range', async () => {
    await go('setup'); await open('Edit Rules'); await fill('sibling', '250'); await fill('lateFine', '-5'); await submit('Save rules');
  });
  await step('ptm end before start', async () => {
    await go('ptm'); await open('Schedule PTM');
    await fill('agenda', 'QA-Test PTM backwards'); await fill('venue', 'R1'); await fill('start', '15:00'); await fill('end', '14:00');
    await p.locator('.drawer:visible input[name=kid]').first().check({ force: true });
    await submit('Schedule PTM');
    obs('stored in ui/ptms: ' + JSON.stringify((await sb.from('platform_settings').select('key,value').ilike('key', `%${S}%`)).data).includes('PTM backwards'));
  });
  await step('admit with letters as phone', async () => {
    await go('students'); await open('Add Student');
    await fill('name', 'QA-Test Bad Phone'); await fill('guardian', 'QA-Test G'); await fill('phone', 'abcdef'); await submit('Admit student');
    obs('DB: ' + JSON.stringify((await sb.from('students').select('guardian_phone').eq('full_name', 'QA-Test Bad Phone')).data));
  });
  await step('result card of the marked student', async () => {
    await sb.from('exam_marks').delete().eq('school_id', S);
    await sb.from('exam_marks').insert(['English', 'Mathematics', 'Science', 'Urdu', 'Social Studies', 'Computer Science'].map(s => ({ school_id: S, campus_id: C1, session_id: X.A.session, student_id: X.students[2].id, term: 'First Term', subject: s, obtained_marks: 80, total_marks: 100 })));
    obs('DB roll_no of QAAD-3: ' + await one('students', X.students[2].id, 'roll_no,admission_no'));
    await go('exams');
    const row = p.locator('#content tr', { hasText: 'QAAD-3' }).first();
    obs('row: ' + (await row.innerText()).replace(/\s+/g, ' '));
    await row.getByText('View Card').click(); await p.waitForTimeout(1200);
    obs('card: ' + (await p.locator('.drawer:visible').last().innerText()).replace(/\s+/g, ' ').slice(0, 1200));
  });
  await step('staff status through the UI', async () => {
    const tryLogin = async () => { const c = await br.newContext(); const q = await c.newPage(); await attempt(q, X.U.accountant.email, X.password); await q.waitForTimeout(6000); const u = new URL(q.url()).pathname; await c.close(); return u; };
    const set = async v => {
      await go('setup');
      await p.locator('button[aria-label="Edit QA-Test Accountant"], button[title="Edit QA-Test Accountant"]').first().click(); await p.waitForTimeout(900);
      const s = p.locator('.drawer:visible .field', { hasText: 'Status' }).locator('input[placeholder^="Select"]');
      await s.click(); await p.waitForTimeout(500);
      if (v === 'Inactive') obs('drawer text with options open: ' + (await p.locator('body').innerText()).replace(/\s+/g, ' ').match(/Status.{0,120}/g)?.slice(-2).join(' ## '));
      await p.getByText(v, { exact: true }).last().click();
      await submit(/Save/);
      obs(`${v}: DB ${await one('profiles', X.U.accountant.id, 'is_active,on_leave')} · sign-in lands on ${await tryLogin()}`);
    };
    await set('Inactive'); await set('Active');
  });
  await step('notification_logs around delete + undo', async () => {
    const n = async () => (await sb.from('notification_logs').select('id', { count: 'exact', head: true })).count;
    const a = await n();
    await go('setup');
    await p.locator('button[aria-label="Delete QA-Test Accountant"], button[title="Delete QA-Test Accountant"]').first().click(); await p.waitForTimeout(900);
    await p.locator('button:visible', { hasText: /Yes, Delete|Delete/ }).last().click(); await p.waitForTimeout(2500);
    const b = await n();
    await p.locator('#toasts button', { hasText: 'Undo' }).last().click(); await p.waitForTimeout(4000);
    obs(`rows before ${a}, after delete ${b}, after Undo ${await n()}: ` + JSON.stringify((await sb.from('notification_logs').select('event_type,recipient,status').eq('recipient', X.U.accountant.email)).data));
  });
  await step('login messages at 600ms and 3.5s', async () => {
    for (const [l, e, pw] of [['wrong password', X.U.admin.email, 'wrong-Pass123'], ['unknown email', 'qa-test-nobody@ilmchain.test', 'wrong-Pass123'], ['inactive', X.U.inactive.email, X.password], ['other school', X.U.adminB.email, X.password]]) {
      const c = await br.newContext(); const q = await c.newPage(); const seen = [];
      await attempt(q, e, pw);
      for (let i = 0; i < 12; i++) { const t = (await q.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').split('Powered by Ilmchain')[1]?.trim() || ''; seen.push(t); await q.waitForTimeout(400); }
      const first = seen.findIndex(Boolean), last = seen.length - 1 - [...seen].reverse().findIndex(Boolean);
      obs(`${l}: ${first < 0 ? 'no message' : JSON.stringify(seen[first]) + ` visible from ~${first * 400}ms to ~${last * 400}ms`}`); await c.close();
    }
  });
  await br.close();
})().catch(e => { console.error('VERIFY FAIL', e.message); process.exit(1); });
