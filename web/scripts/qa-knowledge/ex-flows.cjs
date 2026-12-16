// Executive Principal write flows against the local Supabase fixture (ex-setup.cjs). Real UI actions; every result is read back from the DB and after a reload.
// Usage: SA_OUT=<scratch with ex.json> APP_URL=http://localhost:3013 node scripts/qa-knowledge/ex-flows.cjs   (restore the DB with qa-db.cjs afterwards)
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { sb, anon } = L;
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ex.json'), 'utf8'));
const { chromium } = require(L.PW);
const [C1, C2] = X.A.campuses, S = X.A.id;
const out = (lvl, sec, msg) => console.log(`${lvl} [${sec}] ${msg}`);
const chk = (cond, sec, pass, fail) => out(cond ? 'PASS' : 'FINDING', sec, cond ? pass : fail);
const prof = async email => (await sb.from('profiles').select('*').eq('email', email).maybeSingle()).data;
const canSignIn = async (email, password) => { const r = await anon.auth.signInWithPassword({ email, password }); return !r.error; };
let p, onboarding = null;
const wait = ms => p.waitForTimeout(ms);
const toasts = async () => (await p.locator('#toasts').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
const clearToasts = () => p.evaluate(() => { const t = document.querySelector('#toasts'); if (t) t.querySelectorAll(':scope > *').forEach(e => e.remove()); });
const go = async u => { await p.goto(L.APP + u, { waitUntil: 'networkidle' }); await wait(1800); };
const sel = (css, value) => p.locator(css).first().evaluate((e, v) => { const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value'); d.set.call(e, v); e.dispatchEvent(new Event('change', { bubbles: true })); }, value);
const row = name => p.locator('#content tr', { hasText: name }).first();
async function addStaff(name, email, campus, role) {
  await go('/executive/staff');
  await p.locator('#content button:has-text("Add Staff Member")').first().click(); await wait(700);
  await p.fill('#gs-form input[name=name]', name); await p.fill('#gs-form input[name=email]', email);
  await sel('#gs-form select[name=campus]', campus); await sel('#gs-form select[name=role]', role);
  onboarding = null; await clearToasts();
  await p.click('button[form=gs-form]'); await wait(4500);
}
const step = async (name, fn) => { if (process.env.STEPS && !new RegExp(process.env.STEPS).test(name)) return; console.log(`\n----- ${name}`); try { await fn(); } catch (e) { out('NOT-RUN', name, String(e.message).split('\n').slice(0, 4).join(' | ')); } await p.keyboard.press('Escape').catch(() => {}); };
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  p = await br.newPage({ viewport: { width: 1440, height: 1000 } });
  p.setDefaultTimeout(12000);
  p.on('response', async r => { if (r.url().endsWith('/api/executive/staff') && r.request().method() === 'POST') onboarding = (await r.json().catch(() => null))?.onboarding || null; });
  await p.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', X.U.group.email); await wait(300); if (await p.inputValue('input[type=email]') === X.U.group.email) break; }
  await p.fill('input[type=password]', X.password); await p.keyboard.press('Enter'); await p.waitForURL(/executive/, { timeout: 30000 }); await wait(2500);

  const E1 = 'qa-test-ex-new1@ilmchain.test'; let pw1 = null;
  await step('staff add', async () => {
    await addStaff('QA-Test New Teacher', E1, C2, 'Teacher');
    const t = await toasts(); out('INFO', 'staff add', 'toasts: ' + t);
    const r = await prof(E1);
    chk(r && r.campus_id === C2 && r.role === 'teacher' && r.must_change_password, 'staff add', 'DB row: teacher, South, must_change_password', 'DB row wrong: ' + JSON.stringify(r));
    pw1 = onboarding?.tempPassword; chk(pw1 && await canSignIn(E1, pw1), 'staff add', 'temporary password signs in', 'temporary password does not sign in');
    const logs = (await sb.from('notification_logs').select('status,error_message,event_type').eq('recipient', E1)).data;
    out('INFO', 'staff add', 'notification_logs: ' + JSON.stringify(logs));
    const d = await p.locator('.drawer.open').allInnerTexts(); out('INFO', 'staff add', 'open drawer: ' + d.join(' ').replace(/\s+/g, ' ').slice(0, 500));
    await go('/executive/staff'); chk(await row('QA-Test New Teacher').count(), 'staff add', 'present after reload', 'missing after reload');
  });
  await step('staff edit email+phone', async () => {
    await go('/executive/staff');
    await row('QA-Test New Teacher').locator('button:has-text("Edit")').click(); await wait(700);
    await p.fill('#gs-form input[name=email]', 'qa-test-ex-changed@ilmchain.test');
    await p.fill('#gs-form input[name=phone]', '+92 300 1234567'); await p.fill('#gs-form input[name=assign]', 'QA-Test assignment');
    await clearToasts(); await p.click('button[form=gs-form]'); await wait(3500);
    const t = await toasts(); out('INFO', 'staff edit', 'toasts: ' + t);
    const r = await prof(E1), moved = await prof('qa-test-ex-changed@ilmchain.test');
    chk(r?.phone === '+92 300 1234567' && r?.assignment === 'QA-Test assignment', 'staff edit', 'phone + assignment stored', 'phone/assignment not stored: ' + JSON.stringify(r));
    chk(!!moved, 'staff edit', 'edited email stored', `edited email NOT stored (DB still ${E1}) although toast said: ${t}`);
    await go('/executive/staff'); out('INFO', 'staff edit', 'row after reload: ' + (await row('QA-Test New Teacher').innerText()).replace(/\s+/g, ' '));
  });
  await step('staff edit invalid phone', async () => {
    await row('QA-Test New Teacher').locator('button:has-text("Edit")').click(); await wait(700);
    await p.fill('#gs-form input[name=phone]', 'abcdef');
    await clearToasts(); await p.click('button[form=gs-form]'); await wait(3000);
    const r = await prof(E1); chk(r?.phone !== 'abcdef', 'staff edit', 'letters rejected in phone', `phone "abcdef" stored with toast: ${await toasts()}`);
  });
  await step('staff on leave', async () => {
    await go('/executive/staff');
    await row('QA-Test New Teacher').locator('button:has-text("Edit")').click(); await wait(700);
    await sel('#gs-form select[name=status]', 'On Leave');
    await clearToasts(); await p.click('button[form=gs-form]'); await wait(3500);
    const r = await prof(E1); out('INFO', 'staff on leave', `DB is_active=${r?.is_active}; toasts: ${await toasts()}`);
    const c = await br.newContext(), q = await c.newPage();
    await q.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 10; i++) { await q.fill('input[type=email]', E1); await q.waitForTimeout(300); if (await q.inputValue('input[type=email]') === E1) break; }
    await q.fill('input[type=password]', pw1 || 'x'); await q.keyboard.press('Enter'); await q.waitForTimeout(7000);
    const inApp = /\/teacher/.test(q.url());
    chk(inApp, 'staff on leave', 'teacher On Leave can still sign in', `teacher marked "On Leave" is locked out of the app (url ${q.url().replace(L.APP, '')}; page: ${(await q.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 350)})`);
    await c.close();
    await go('/executive/staff');
    await row('QA-Test New Teacher').locator('button:has-text("Edit")').click(); await wait(700);
    await sel('#gs-form select[name=status]', 'Active'); await p.click('button[form=gs-form]'); await wait(3000);
  });
  await step('staff delete + undo', async () => {
    await go('/executive/staff');
    const before = await prof(E1);
    await row('QA-Test New Teacher').locator('button:has-text("Delete")').click(); await wait(800);
    await clearToasts();
    await p.locator('button:visible', { hasText: 'Yes, Delete' }).click(); await wait(2200);
    chk(!(await prof(E1)), 'staff delete', 'profile removed from DB', 'profile still in DB after delete toast');
    out('INFO', 'staff delete', 'toasts: ' + await toasts());
    onboarding = null;
    await p.locator('#toasts button:has-text("Undo")').click(); await wait(5500);
    const after = await prof(E1);
    out('INFO', 'staff undo', `before id=${before?.id} phone=${before?.phone}; after id=${after?.id} phone=${after?.phone}; toasts: ${await toasts()}`);
    chk(after && after.id === before.id, 'staff undo', 'Undo restored the same account', `Undo ${after ? 'created a NEW account (new id, must_change_password=' + after.must_change_password + ')' : 'did not restore anything'}`);
    if (pw1) chk(await canSignIn(E1, pw1), 'staff undo', 'old password still works after Undo', 'after Undo the staff member\'s old password no longer works');
    const newPw = onboarding?.tempPassword;
    const shown = (await p.locator('.drawer.open').allInnerTexts()).join(' ');
    chk(!newPw || shown.includes(newPw) || (await p.locator('.drawer.open input').evaluateAll((es, v) => es.some(e => e.value === v), newPw)), 'staff undo', 'new password is shown to the principal', 'Undo generated a new temporary password and never showed it to the principal');
    const logs = (await sb.from('notification_logs').select('status').eq('recipient', E1).eq('event_type', 'credentials')).data;
    out('INFO', 'staff undo', `credential mail attempts for this person so far: ${logs?.length}`);
  });
  await step('inline role change', async () => {
    await go('/executive/campuses');
    await row('QA-Test South').locator('button:has-text("Explore")').click(); await wait(1200);
    await p.locator('#content button[title^="Open Campus Staff CRUD"]').click(); await wait(1200);
    const s = row('QA-Test New Teacher').locator('select').first();
    await clearToasts();
    await s.evaluate(e => { const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value'); d.set.call(e, 'Accountant'); e.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(3000);
    const r = await prof(E1); chk(r?.role === 'accountant', 'inline role', 'role stored as accountant', 'role not stored: ' + r?.role);
  });
  await step('replace admin with new person', async () => {
    await go('/executive/staff');
    await row('QA-Test Admin South').locator('button:has-text("Replace")').click(); await wait(900);
    await p.locator('.drawer.open button:has-text("Add A New Person")').click().catch(() => {}); await wait(300);
    await p.fill('#gs-rep-form input[name=nname]', 'QA-Test Admin Replacement'); await p.fill('#gs-rep-form input[name=nemail]', 'qa-test-ex-repl@ilmchain.test');
    onboarding = null; await clearToasts();
    await p.click('button[form=gs-rep-form]'); await wait(6500);
    const nu = await prof('qa-test-ex-repl@ilmchain.test'), old = await prof(X.U.admin2.email);
    out('INFO', 'replace', 'toasts: ' + await toasts());
    chk(nu?.role === 'admin' && nu?.campus_id === C2, 'replace', 'new admin created for South', 'new admin missing: ' + JSON.stringify(nu));
    chk(old?.role === 'teacher', 'replace', 'previous admin is now teacher', 'previous admin role is ' + old?.role + ' although the toast says they stay on as a Teacher');
    const shown = onboarding?.tempPassword && (await p.locator('.drawer.open input').evaluateAll((es, v) => es.some(e => e.value === v), onboarding.tempPassword));
    chk(shown, 'replace', 'new admin temporary password is shown', 'new Campus Admin was created with a temporary password that is never shown to the principal');
    const admins = (await sb.from('profiles').select('email').eq('campus_id', C2).eq('role', 'admin').eq('is_active', true)).data;
    out('INFO', 'replace', 'active admins at South: ' + JSON.stringify(admins));
  });
  await step('replace admin, remove previous (race)', async () => {
    await go('/executive/staff');
    await row('QA-Test New Teacher').count();
    await row('QA-Test Admin North').locator('button:has-text("Replace")').click(); await wait(900);
    await p.locator('.drawer.open button:has-text("Add A New Person")').click().catch(() => {}); await wait(300);
    await p.fill('#gs-rep-form input[name=nname]', 'QA-Test North Head Two'); await p.fill('#gs-rep-form input[name=nemail]', 'qa-test-ex-repl2@ilmchain.test');
    await sel('#gs-rep-form select[name=prev]', 'remove');
    await clearToasts();
    await p.click('button[form=gs-rep-form]'); await wait(7500);
    const nu = await prof('qa-test-ex-repl2@ilmchain.test'), old = await prof(X.U.admin.email);
    const t = await toasts();
    chk(nu && !old, 'replace+remove', 'new admin created and previous admin removed', `toasts: "${t}" | new admin exists=${!!nu}, previous admin still in DB=${!!old} (role ${old?.role})`);
  });
  await step('expense OpEx + double click', async () => {
    await go('/executive/finance');
    await p.locator('#content button:has-text("Add Expense")').click(); await wait(800);
    await p.fill('#sg-exp-amt', '1234'); await p.fill('#sg-exp-desc', 'QA-Test double click');
    await clearToasts();
    await p.locator('.drawer.open button:has-text("Save Expense")').dblclick(); await wait(3500);
    const rows = (await sb.from('expenses').select('*').eq('title', 'QA-Test double click')).data;
    chk(rows.length === 1, 'expense', 'one row after a double click', `${rows.length} rows after a double click on Save Expense`);
    await go('/executive/finance'); await p.locator('#content button:has-text("Expenses")').first().click(); await wait(900);
    chk(await row('QA-Test double click').count(), 'expense', 'present after reload', 'missing after reload');
  });
  await step('expense CapEx dated last month', async () => {
    await go('/executive/finance');
    await p.locator('#content button:has-text("Add Expense")').click(); await wait(800);
    await sel('#sg-exp-type', 'CapEx'); await p.fill('#sg-exp-amt', '5000'); await p.fill('#sg-exp-date', X.prev + '-12'); await p.fill('#sg-exp-desc', 'QA-Test chairs last month');
    await p.locator('.drawer.open button:has-text("Save Expense")').click(); await wait(3500);
    const a = (await sb.from('assets').select('*').eq('name', 'QA-Test chairs last month')).data;
    out('INFO', 'expense capex', 'DB asset: ' + JSON.stringify(a));
    await go('/executive/finance'); await p.locator('#content button:has-text("Expenses")').first().click(); await wait(900);
    const txt = (await row('QA-Test chairs last month').innerText().catch(() => '<not in this month list>')).replace(/\s+/g, ' ');
    const day = String(12);
    chk(!/16 Dec/.test(txt) && !(txt.includes('Dec 2026')), 'expense capex', 'purchase is not counted in December: ' + txt, `purchase entered for ${X.prev}-${day} is listed under December with today's date: ${txt}`);
  });
  await step('expense decimal + huge', async () => {
    await go('/executive/finance');
    await p.locator('#content button:has-text("Add Expense")').click(); await wait(800);
    await p.fill('#sg-exp-amt', '99.9'); await p.fill('#sg-exp-desc', 'QA-Test decimal');
    await clearToasts(); await p.locator('.drawer.open button:has-text("Save Expense")').click(); await wait(3000);
    let r = (await sb.from('expenses').select('amount_pkr').eq('title', 'QA-Test decimal')).data;
    chk(!r.length || r[0].amount_pkr === 99.9, 'expense', 'decimal amount rejected', `amount 99.9 silently stored as ${r[0]?.amount_pkr}; toast: ${await toasts()}`);
    await go('/executive/finance');
    await p.locator('#content button:has-text("Add Expense")').click(); await wait(800);
    await p.fill('#sg-exp-amt', '9999999999'); await p.fill('#sg-exp-desc', 'QA-Test huge');
    await clearToasts(); await p.locator('.drawer.open button:has-text("Save Expense")').click(); await wait(3500);
    r = (await sb.from('expenses').select('amount_pkr').eq('title', 'QA-Test huge')).data;
    const t = await toasts();
    chk(!r.length && !/Expense recorded/.test(t), 'expense', 'huge amount rejected with no success toast', `amount 9999999999: rows=${r.length}; toasts shown: ${t}`);
  });
  await step('announcement scoped to South', async () => {
    await go('/executive/notices');
    await p.locator('#content button:has-text("New Announcement")').click(); await wait(800);
    await p.fill('#sg-nt-title', 'QA-Test South only'); await p.fill('#sg-nt-body', 'QA-Test body');
    await sel('#sg-nt-scope', 'QA-Test South'); await p.uncheck('#sg-nt-email');
    await clearToasts(); await p.locator('.drawer.open button:has-text("Publish Announcement")').click(); await wait(3500);
    const n = (await sb.from('notices').select('*').eq('title', 'QA-Test South only')).data;
    chk(n.length === 1 && n[0].campus_id === C2, 'announcement', 'stored with South campus_id', 'stored wrong: ' + JSON.stringify(n));
    out('INFO', 'announcement', 'toasts: ' + await toasts());
  });
  await step('announcement, empty details', async () => {
    await go('/executive/notices');
    await p.locator('#content button:has-text("New Announcement")').click(); await wait(800);
    await p.fill('#sg-nt-title', 'QA-Test no body'); await p.uncheck('#sg-nt-email');
    await clearToasts(); await p.locator('.drawer.open button:has-text("Publish Announcement")').click(); await wait(3500);
    const n = (await sb.from('notices').select('id').eq('title', 'QA-Test no body')).data, t = await toasts();
    const open = await p.locator('.drawer.open').count();
    chk(!/published/i.test(t), 'announcement', 'no success toast when details are empty', `details left empty: rows=${n.length}, drawer open=${open}, toasts: "${t}"`);
  });
  await step('issue reply', async () => {
    await go('/executive/ops');
    await p.locator('#content button:has-text("Issues")').first().click(); await wait(900);
    await row('QA-Test Gate congestion').click(); await wait(900);
    const sub = (await p.locator('.drawer.open').innerText()).replace(/\s+/g, ' ');
    out('INFO', 'issue reply', 'drawer: ' + sub.slice(0, 600));
    await sel('#sg-ir-status', 'Resolved'); await p.fill('#sg-ir-text', 'QA-Test reply from principal'); await p.uncheck('#sg-ir-email');
    await clearToasts(); await p.locator('.drawer.open button:has-text("Send Response")').click(); await wait(3500);
    const i = (await sb.from('issues').select('*').eq('subject', 'QA-Test Gate congestion').single()).data;
    chk(i.status === 'Resolved' && i.official_response === 'QA-Test reply from principal', 'issue reply', 'status + reply stored', 'not stored: ' + JSON.stringify(i));
    out('INFO', 'issue reply', 'toasts: ' + await toasts());
    await go('/executive/complaints');
    chk(/Resolved/.test(await row('QA-Test Gate congestion').innerText()), 'issue reply', 'Complaints page shows Resolved after reload', 'Complaints page does not show Resolved');
    await row('QA-Test Gate congestion').locator('button').last().click(); await wait(900);
    out('INFO', 'issue reply', 'complaints drawer: ' + (await p.locator('.drawer.open').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 700));
  });
  await step('complaints page: clear reply', async () => {
    await go('/executive/complaints');
    await row('QA-Test Lab slot').locator('button').last().click(); await wait(900);
    const ta = p.locator('.drawer.open textarea').first();
    await ta.fill('');
    await clearToasts();
    const btn = p.locator('.drawer.open .d-foot button.btn-primary').first();
    await btn.click(); await wait(3000);
    out('INFO', 'complaints empty reply', `toasts: ${await toasts()}; DB: ${JSON.stringify((await sb.from('issues').select('status,official_response').eq('subject', 'QA-Test Lab slot').single()).data)}`);
  });
  await step('edit campus info', async () => {
    await go('/executive/campuses');
    await row('QA-Test North').locator('button:has-text("Explore")').click(); await wait(1200);
    await p.locator('#content button:has-text("Edit Campus Info")').click(); await wait(800);
    await p.fill('#sg-ec-area', 'QA-Test Gulberg'); await p.fill('#sg-ec-email', 'qa-test-north@ilmchain.test'); await p.fill('#sg-ec-phone', '+92 42 1234567');
    await sel('#sg-ec-status', 'Setting Up');
    await clearToasts(); await p.locator('.drawer.open button:has-text("Save Campus Info")').click(); await wait(4000);
    const c = (await sb.from('campuses').select('*').eq('id', C1).single()).data;
    chk(c.city === 'QA-Test Gulberg', 'campus edit', 'area stored in campuses.city', 'city not stored: ' + JSON.stringify(c));
    out('INFO', 'campus edit', `head_name in DB=${c.head_name}; toasts: ${await toasts()}`);
    const q = await br.newContext(), qp = await q.newPage();
    await qp.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 10; i++) { await qp.fill('input[type=email]', X.U.group.email); await qp.waitForTimeout(300); if (await qp.inputValue('input[type=email]') === X.U.group.email) break; }
    await qp.fill('input[type=password]', X.password); await qp.keyboard.press('Enter'); await qp.waitForURL(/executive/); await qp.waitForTimeout(2000);
    await qp.goto(L.APP + '/executive/campuses', { waitUntil: 'networkidle' }); await qp.waitForTimeout(2500);
    const t = (await qp.locator('#content tr', { hasText: 'QA-Test North' }).first().innerText()).replace(/\s+/g, ' ');
    out('INFO', 'campus edit', 'row in a second browser: ' + t);
    await qp.locator('#content tr', { hasText: 'QA-Test North' }).first().locator('button:has-text("Explore")').click(); await qp.waitForTimeout(1200);
    await qp.locator('#content button:has-text("Edit Campus Info")').click(); await qp.waitForTimeout(800);
    const vals = await qp.evaluate(() => Object.fromEntries(['email', 'phone', 'status'].map(k => [k, document.querySelector('#sg-ec-' + k)?.value])));
    chk(vals.email === 'qa-test-north@ilmchain.test' && vals.phone === '+92 42 1234567' && vals.status === 'Setting Up', 'campus edit', 'email/phone/status persist in a second browser', 'email/phone/status lost in a second browser: ' + JSON.stringify(vals));
    await q.close();
  });
  await step('rename campus then announce to it without reload', async () => {
    await go('/executive/campuses');
    await row('QA-Test South').locator('button:has-text("Explore")').click(); await wait(1200);
    await p.locator('#content button:has-text("Edit Campus Info")').click(); await wait(800);
    await p.fill('#sg-ec-name', 'QA-Test South Renamed');
    await p.locator('.drawer.open button:has-text("Save Campus Info")').click(); await wait(3500);
    out('INFO', 'rename', 'DB name: ' + (await sb.from('campuses').select('name').eq('id', C2).single()).data.name);
    await p.locator('#sidebar [title="Announcements"]').click(); await wait(2000);
    await p.locator('#content button:has-text("New Announcement")').click(); await wait(800);
    const opts = await p.locator('#sg-nt-scope option').allTextContents(); out('INFO', 'rename', 'scope options: ' + opts.join(' / '));
    const target = opts.find(o => /South/.test(o));
    await p.fill('#sg-nt-title', 'QA-Test renamed scope'); await p.fill('#sg-nt-body', 'for South parents only'); await p.uncheck('#sg-nt-email');
    await sel('#sg-nt-scope', target.trim());
    await clearToasts(); await p.locator('.drawer.open button:has-text("Publish Announcement")').click(); await wait(3500);
    const n = (await sb.from('notices').select('campus_id').eq('title', 'QA-Test renamed scope')).data;
    chk(n.length === 1 && n[0].campus_id === C2, 'rename+announce', 'announcement stayed scoped to the renamed campus', `announcement addressed to "${target.trim()}" was stored with campus_id=${JSON.stringify(n[0]?.campus_id)} (null = ALL campuses). toasts: ${await toasts()}`);
  });
  await step('staff attendance persistence', async () => {
    await go('/executive/ops');
    await p.locator('#content button:has-text("Staff")').first().click(); await wait(900);
    const r = row('QA-Test Accountant');
    await clearToasts();
    await r.locator('button:has-text("Absent")').first().click(); await wait(2500);
    const before = (await p.locator('#content').innerText()).match(/\d+ of \d+ on duty[^\n]*/)?.[0];
    out('INFO', 'staff attendance', `after marking: ${before}; toasts: ${await toasts()}`);
    await go('/executive/ops'); await p.locator('#content button:has-text("Staff")').first().click(); await wait(900);
    const same = (await p.locator('#content').innerText()).match(/\d+ of \d+ on duty[^\n]*/)?.[0];
    chk(before === same, 'staff attendance', 'mark survives reload in this browser', `mark lost on reload: ${before} -> ${same}`);
    const q = await br.newContext(), qp = await q.newPage();
    await qp.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 10; i++) { await qp.fill('input[type=email]', X.U.group.email); await qp.waitForTimeout(300); if (await qp.inputValue('input[type=email]') === X.U.group.email) break; }
    await qp.fill('input[type=password]', X.password); await qp.keyboard.press('Enter'); await qp.waitForURL(/executive/); await qp.waitForTimeout(2000);
    await qp.goto(L.APP + '/executive/ops', { waitUntil: 'networkidle' }); await qp.waitForTimeout(2200);
    await qp.locator('#content button:has-text("Staff")').first().click(); await qp.waitForTimeout(900);
    const other = (await qp.locator('#content').innerText()).match(/\d+ of \d+ on duty[^\n]*/)?.[0];
    chk(before === other, 'staff attendance', 'mark is visible from a second browser', `staff attendance is saved only in this browser: here "${before}", second browser "${other}"`);
    await q.close();
  });
  await step('profile save', async () => {
    await go('/executive/settings');
    const phone = p.locator('#content input[placeholder*="+92"]').first();
    await phone.fill('+92 300 7654321');
    await clearToasts(); await p.locator('#content button:has-text("Save Changes")').click(); await wait(3000);
    let t = await toasts(), r = await prof(X.U.group.email);
    out('INFO', 'profile', 'toasts: ' + t + ' | DB phone: ' + r.phone);
    const n = await p.locator('#toasts > *').count();
    chk(n === 1, 'profile', 'exactly one toast on save', `${n} toasts on one profile save: ${t}`);
    await go('/executive/settings');
    await p.locator('#content input[placeholder*="+92"]').first().fill('');
    await clearToasts(); await p.locator('#content button:has-text("Save Changes")').click(); await wait(3000);
    t = await toasts(); r = await prof(X.U.group.email);
    chk(!r.phone, 'profile', 'clearing the phone clears it', `phone cleared + saved, DB still "${r.phone}"; toasts: ${t}`);
  });
  await step('accent colour persists', async () => {
    await go('/executive/settings');
    await clearToasts(); await p.locator('#content button:has-text("Royal Emerald")').click(); await wait(3000);
    const s = (await sb.from('schools').select('accent_color').eq('id', S).single()).data;
    out('INFO', 'accent', 'toasts: ' + await toasts());
    chk(!!s.accent_color, 'accent', 'accent stored in schools.accent_color: ' + s.accent_color, 'accent colour not stored in DB');
  });
  await step('session picker', async () => {
    await go('/executive');
    const txt = await p.locator('#content .page-head, #content').first().innerText();
    const opts = await p.locator('#content select option').allTextContents(); out('INFO', 'session', 'select options: ' + opts.join(' / '));
  });
  await br.close();
})().catch(e => { console.error('FLOWS FAIL', e.stack); process.exit(1); });
