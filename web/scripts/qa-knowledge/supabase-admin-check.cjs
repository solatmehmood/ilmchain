// School Admin persistence E2E on the Supabase backend: lists load from the DB, then rules / expense / asset / admit student /
// complaint reply each verified in the DATABASE (service-role REST) and after page reload. Restores or deletes everything it touches.
// Usage (dev server with NEXT_PUBLIC_BACKEND=supabase): APP_URL=http://127.0.0.1:3021 node --env-file=.env.local scripts/qa-knowledge/supabase-admin-check.cjs
process.env.ROLE = 'admin';
const { PW } = require('../design-qa/roles.cjs'); const { chromium } = require(PW);
const APP = process.env.APP_URL || 'http://127.0.0.1:3021';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();
const CMP = '22222222-2222-2222-2222-222222222201', SCH = '11111111-1111-1111-1111-111111111101';
const EXP = 'QA Persist Expense', AST = 'QA Persist Asset', STU = 'QA Persist Student', RESP = 'QA persist reply';
const ISSUE = '88888888-8888-8888-8888-888888888801';
const res = []; const rec = (n, ok, d = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' :: ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function cleanup() {
  for (const [t, col, v] of [['expenses', 'title', EXP], ['assets', 'name', AST], ['students', 'full_name', STU]])
    await fetch(`${U}/rest/v1/${t}?${col}=eq.${encodeURIComponent(v)}`, { method: 'DELETE', headers: H });
  await fetch(`${U}/rest/v1/issues?id=eq.${ISSUE}`, { method: 'PATCH', headers: H, body: JSON.stringify({ status: 'Open', official_response: '' }) });
  await fetch(`${U}/rest/v1/discount_rules?campus_id=eq.${CMP}`, { method: 'PATCH', headers: H, body: JSON.stringify({ sibling_second_child_pct: 10, teacher_child_pct: 50, merit_default_pct: 15, reference_default_pct: 10, custom_max_pct: 30, late_fine_pkr: 500 }) });
}
(async () => {
  await cleanup();
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404 \(Not Found\)/.test(m.text())) errs.push(m.text().slice(0, 150)); });
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) errs.push('API ' + r.status() + ' ' + r.url().replace(APP, '')); });
  await p.goto(APP + '/beacons/login', { waitUntil: 'networkidle', timeout: 90000 });
  await p.fill('input[type=email]', 'admin.c1@beacons.edu'); await p.fill('input[type=password]', 'Beacons@2026'); await p.keyboard.press('Enter');
  await p.waitForURL(/\/admin/, { timeout: 60000 });

  // 1. lists come from the DB
  await p.goto(APP + '/admin/setup', { waitUntil: 'networkidle' }); await sleep(2500);
  const cls = await rest('classes_sections?select=grade,section&campus_id=eq.' + CMP);
  const txt = await p.locator('body').innerText();
  rec('classes loaded from DB', cls.length >= 4 && cls.every(c => txt.includes(c.grade)), `db=${cls.length}`);
  const teachers = await rest('classes_sections?select=teacher:profiles!teacher_id(full_name)&campus_id=eq.' + CMP + '&teacher_id=not.is.null');
  rec('class teacher name resolved', txt.includes('Sarah Ahmed') && teachers.length === 2);

  // 2. discount rules
  await p.click('button:has-text("Edit Rules")'); await p.waitForSelector('#policy-form');
  await p.fill('#policy-form input[name=sibling]', '12'); await p.fill('#policy-form input[name=lateFine]', '650');
  await p.click('button[form=policy-form]'); await sleep(2500);
  let r = (await rest('discount_rules?select=sibling_second_child_pct,late_fine_pkr&campus_id=eq.' + CMP))[0];
  rec('rules saved to DB', Number(r?.sibling_second_child_pct) === 12 && r?.late_fine_pkr === 650, JSON.stringify(r));
  await p.reload({ waitUntil: 'networkidle' }); await sleep(2500);
  await p.click('button:has-text("Edit Rules")'); await p.waitForSelector('#policy-form');
  rec('rules survive reload', (await p.inputValue('#policy-form input[name=sibling]')) === '12' && (await p.inputValue('#policy-form input[name=lateFine]')) === '650');
  await p.keyboard.press('Escape'); await sleep(500);

  // 3. class fee through the API the UI store uses (Edit Fee button only exists without an Accountant)
  const fee0 = (await rest('fee_structures?select=tuition_pkr&campus_id=eq.' + CMP + '&grade=eq.Class%20Two'))[0];
  const cid = (await rest('classes_sections?select=id&campus_id=eq.' + CMP + '&grade=eq.Class%20Two'))[0].id;
  const code = await p.evaluate(async ([id, t]) => (await fetch('/api/admin/classes', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ class_id: id, tuition_pkr: t }) })).status, [cid, fee0.tuition_pkr + 500]);
  const fee1 = (await rest('fee_structures?select=tuition_pkr&campus_id=eq.' + CMP + '&grade=eq.Class%20Two'))[0];
  rec('class fee PATCH persists', code === 200 && fee1.tuition_pkr === fee0.tuition_pkr + 500, `${fee0.tuition_pkr}->${fee1.tuition_pkr}`);
  await fetch(`${U}/rest/v1/fee_structures?campus_id=eq.${CMP}&grade=eq.Class%20Two`, { method: 'PATCH', headers: H, body: JSON.stringify({ tuition_pkr: fee0.tuition_pkr }) });

  // 4. expense + asset
  await p.goto(APP + '/admin/expenses', { waitUntil: 'networkidle' }); await sleep(2000);
  const expRows = await rest('expenses?select=title&campus_id=eq.' + CMP);
  const expBody = await p.locator('body').innerText();
  // The page filters to the current month, so assert the current-month DB titles are rendered (not a fixed count).
  const expMonth = new Date('2026-12-08').toISOString().slice(0, 7);
  const expCur = await rest('expenses?select=title&campus_id=eq.' + CMP + '&expense_month=eq.' + expMonth);
  const expShown = expCur.filter((e) => expBody.includes(e.title)).length;
  rec('expenses loaded from DB', expRows.length >= 3 && expShown === expCur.length && expBody.includes('K-Electric'), `db=${expRows.length} month=${expCur.length} shown=${expShown}`);
  await p.click('button:has-text("Record Expense / Asset")'); await p.waitForSelector('#exp-form');
  await p.fill('#exp-form input[name=desc]', EXP); await p.fill('#exp-form input[name=amount]', '4321');
  await p.click('button[form=exp-form]'); await sleep(3000);
  const e = (await rest('expenses?select=amount_pkr,status,campus_id&title=eq.' + encodeURIComponent(EXP)))[0];
  rec('expense saved to DB', e?.amount_pkr === 4321 && e?.campus_id === CMP, JSON.stringify(e));
  await p.reload({ waitUntil: 'networkidle' }); await sleep(2500);
  rec('expense survives reload', (await p.locator('body').innerText()).includes(EXP));
  await p.click('button:has-text("Record Expense / Asset")'); await p.waitForSelector('#exp-form');
  await p.click('.drawer.open button:has-text("One-time purchase")'); await p.fill('#exp-form input[name=desc]', AST); await p.fill('#exp-form input[name=amount]', '9000'); await p.fill('#exp-form input[name=qty]', '3');
  await p.click('button[form=exp-form]'); await sleep(3000);
  const a = (await rest('assets?select=qty,value_pkr&name=eq.' + encodeURIComponent(AST)))[0];
  rec('asset saved to DB', a?.qty === 3 && a?.value_pkr === 9000, JSON.stringify(a));

  // 5. complaint reply
  await p.goto(APP + '/admin/complaints', { waitUntil: 'networkidle' }); await sleep(2000);
  rec('complaints loaded from DB', (await p.locator('tr.click').count()) === 3);
  await p.click('tr.click:has-text("Gate 2")'); await p.waitForSelector('#sg-adm-iss-reply');
  await p.fill('#sg-adm-iss-reply', RESP); await p.click('.drawer.open button:has-text("Resolved")').catch(() => {});
  await p.click('.drawer.open .btn-primary'); await sleep(2500);
  const iss = (await rest('issues?select=status,official_response&id=eq.' + ISSUE))[0];
  rec('complaint reply saved to DB', iss?.official_response === RESP, JSON.stringify(iss));

  // 6. admit a student
  await p.goto(APP + '/admin/students', { waitUntil: 'networkidle' }); await sleep(2000);
  const stuRows = await rest('students?select=full_name&campus_id=eq.' + CMP + '&is_active=eq.true');
  const stuBody = await p.locator('body').innerText();
  const stuShown = stuRows.filter((x) => stuBody.includes(x.full_name)).length;
  rec('students loaded from DB', stuRows.length >= 4 && stuShown === stuRows.length, `db=${stuRows.length} shown=${stuShown}`);
  await p.click('.page-actions .btn-primary, button:has-text("Admit")'); await p.waitForSelector('#stu-form');
  await p.fill('input[name=name]', STU); await p.fill('input[name=guardian]', 'QA Guardian'); await p.fill('input[name=phone]', '+92 300 000 1234');
  await p.click('button[form=stu-form]'); await sleep(3500);
  const s = (await rest('students?select=class_name,guardian_name,school_id,campus_id,class_id&full_name=eq.' + encodeURIComponent(STU)))[0];
  rec('student admitted in DB with class link', s?.guardian_name === 'QA Guardian' && s?.campus_id === CMP && s?.school_id === SCH && !!s?.class_id, JSON.stringify(s));
  await p.reload({ waitUntil: 'networkidle' }); await sleep(2500);
  rec('student survives reload', (await p.locator('body').innerText()).includes(STU));

  await cleanup();
  rec('no console / API errors', errs.length === 0, errs.slice(0, 5).join(' || '));
  await b.close();
  const bad = res.filter(x => !x).length; console.log(`\n${res.length - bad}/${res.length} passed`); process.exit(bad ? 1 : 0);
})().catch(async e => { console.error('CRASH', e.message); await cleanup().catch(() => {}); process.exit(2); });
