// Accountant persistence E2E on the Supabase backend: lists load from the DB, then payment / voucher customize / monthly activity
// (add + remove) / bulk challans / fee structure / policy each verified in the DATABASE (service-role REST) and after reload.
// Restores or deletes everything it touches. Seed first: scripts/supabase/seed-demo-data.mjs
// Usage (dev server with NEXT_PUBLIC_BACKEND=supabase): APP_URL=http://127.0.0.1:3011 node --env-file=.env.local scripts/qa-knowledge/supabase-accountant-check.cjs
process.env.ROLE = 'accountant';
const { PW } = require('../design-qa/roles.cjs'); const { chromium } = require(PW);
const APP = process.env.APP_URL || 'http://127.0.0.1:3011';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();
const patch = (q, b) => fetch(U + '/rest/v1/' + q, { method: 'PATCH', headers: H, body: JSON.stringify(b) });
const del = (q) => fetch(U + '/rest/v1/' + q, { method: 'DELETE', headers: H });
const CMP = '22222222-2222-2222-2222-222222222201';
const CH1 = '99999999-9999-9999-9999-999999999901', CH5 = '99999999-9999-9999-9999-999999999905', OVER = '99999999-9999-9999-9999-999999999903';
const ACT = 'QA Persist Activity', EXTRA = 'QA Persist Extra', BULK = 'QA Persist Bulk';
const res = []; const rec = (n, ok, d = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' :: ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let month, fee0, prMonth, sal0;
async function cleanup() {
  await del(`fee_payments?campus_id=eq.${CMP}&challan_id=eq.${CH5}`);
  await patch(`fee_challans?id=eq.${CH5}`, { paid_pkr: 0, status: 'Unpaid', extra_charges: [] });
  await patch(`fee_challans?id=eq.${CH1}`, { extra_charges: [], installments: [], status: 'Unpaid' });
  await patch(`fee_challans?id=eq.${OVER}`, { extra_charges: [] });
  await del(`monthly_activities?label=eq.${encodeURIComponent(ACT)}`);
  if (month) await del(`fee_challans?campus_id=eq.${CMP}&billing_month=eq.${month}`);
  if (fee0) await patch(`fee_structures?campus_id=eq.${CMP}&grade=eq.Nursery`, { tuition_pkr: fee0.tuition_pkr });
  await patch(`discount_rules?campus_id=eq.${CMP}`, { sibling_second_child_pct: 10, teacher_child_pct: 50, merit_default_pct: 15, reference_default_pct: 10, custom_max_pct: 30, late_fine_pkr: 500 });
  if (prMonth) await del(`payroll_slips?campus_id=eq.${CMP}&payroll_month=eq.${prMonth}`);
  if (sal0) await patch(`staff_salaries?id=eq.${sal0.id}`, { base_salary_pkr: sal0.base_salary_pkr });
}
(async () => {
  await cleanup();
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404 \(Not Found\)|ERR_NETWORK_CHANGED/.test(m.text())) errs.push(m.text().slice(0, 150)); });
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) errs.push('API ' + r.status() + ' ' + r.url().replace(APP, '')); });
  const body = () => p.locator('body').innerText();
  const go = async (path) => { await p.goto(APP + path, { waitUntil: 'networkidle', timeout: 90000 }); await sleep(2500); };
  const structure = async () => { await go('/accountant/challans'); await p.click('button:has-text("Structure")'); await sleep(500); };
  const pickSel = async (formSel, name, optText) => {
    const nat = await p.$(`${formSel} select[name=${name}]`);
    if (nat) { await p.selectOption(`${formSel} select[name=${name}]`, optText); return; }
    await p.click(`${formSel} .ss-wrap:has(input[name=${name}]) input.ss-input`);
    await p.waitForSelector('.ss-opt', { timeout: 5000 });
    await p.click(`.ss-opt:has-text("${optText}") >> nth=0`);
  };
  await p.goto(APP + '/beacons/login', { waitUntil: 'networkidle', timeout: 90000 });
  await p.fill('input[type=email]', 'accounts.c1@beacons.edu'); await p.fill('input[type=password]', 'Beacons@2026'); await p.keyboard.press('Enter');
  await p.waitForURL(/\/accountant/, { timeout: 60000 });

  // 1. lists come from the DB (CH-2612-04 exists in the mock list too, so also check the API was the source)
  await go('/accountant/challans');
  const db0 = await rest('fee_challans?select=challan_no&campus_id=eq.' + CMP);
  const t0 = await body();
  rec('challans loaded from DB', db0.length === 5 && db0.filter(c => c.challan_no.startsWith('CH-2612')).every(c => t0.includes(c.challan_no)), `db=${db0.length}`);

  // 2. payment
  await p.click('tr:has-text("CH-2612-04") button[title="Record payment"]'); await p.waitForSelector('#pay-form');
  await p.click('button[form=pay-form]'); await sleep(1000);
  const shown = (await p.locator('.drawer.open').innerText()).match(/RC-\d+/)?.[0];
  await sleep(3000);
  const pay = (await rest('fee_payments?select=receipt_no,amount_pkr&challan_id=eq.' + CH5))[0];
  const ch5 = (await rest('fee_challans?select=paid_pkr,status&id=eq.' + CH5))[0];
  rec('payment saved to DB', pay?.amount_pkr === 11400 && ch5?.status === 'Paid' && ch5?.paid_pkr === 11400, JSON.stringify([pay, ch5]));
  rec('receipt number on screen = DB', !!shown && shown === pay?.receipt_no && (await p.locator('.drawer.open').innerText()).includes(shown), `${shown} / ${pay?.receipt_no}`);
  await go('/accountant/collections');
  rec('payment survives reload', (await body()).includes(pay?.receipt_no));

  // 3. customize voucher
  await go('/accountant/challans');
  await p.click('button.btn-link:has-text("CH-2612-01")'); await p.click('.drawer.open button:has-text("Customize")'); await p.waitForSelector('#sg-cust-v-form');
  await p.fill('#sg-cust-v-form input[name=extraLabel]', EXTRA); await p.fill('#sg-cust-v-form input[name=extraAmt]', '700');
  await pickSel('#sg-cust-v-form', 'instCount', '2 Installments');
  await p.click('.drawer.open button.btn-primary'); await sleep(3500);
  const c1 = (await rest('fee_challans?select=extra_charges,installments&id=eq.' + CH1))[0];
  rec('customized voucher saved to DB', c1?.extra_charges?.[0]?.amount === 700 && c1?.installments?.length === 2, JSON.stringify(c1).slice(0, 120));

  // 4. monthly activity add + remove
  await structure();
  await p.locator('button:has-text("Activity")').filter({ hasText: /Add/ }).first().click(); await p.waitForSelector('#sg-act-form');
  await p.fill('#sg-act-form input[name=label]', ACT); await p.fill('#sg-act-form input[name=amount]', '500');
  await p.click('.drawer.open button.btn-primary'); await sleep(3500);
  const act = (await rest('monthly_activities?select=id,billing_month&label=eq.' + encodeURIComponent(ACT)))[0];
  for (let i = 0; i < 20; i++) { const x = (await rest('fee_challans?select=extra_charges&id=eq.' + CH1))[0]; if ((x.extra_charges || []).some(e => e.label === ACT)) break; await sleep(500); }
  const has = async () => ((await rest('fee_challans?select=extra_charges&id=eq.' + CH1))[0].extra_charges || []).some(e => e.id === act?.id);
  rec('activity saved and applied to open challan', !!act && await has(), JSON.stringify([act, (await rest('fee_challans?select=extra_charges&id=eq.' + CH1))[0]]));
  await structure();
  rec('activity survives reload', (await body()).includes(ACT));
  await p.click(`tr:has-text("${ACT}") button:has-text("Remove")`); await sleep(3500);
  const left = await rest('monthly_activities?select=id&label=eq.' + encodeURIComponent(ACT));
  rec('activity removed from DB and challan', left.length === 0 && !(await has()));

  // 5. bulk challans for an unbilled month
  await go('/accountant/challans');
  await p.click('.page-actions button:has-text("Generate"), button.btn-primary:has-text("Generate")'); await p.waitForSelector('#bulk-form');
  const billed = new Set((await rest('fee_challans?select=billing_month&campus_id=eq.' + CMP)).map(x => x.billing_month));
  const bulkOpts = [['2026-12', 'Dec 2026'], ['2027-01', 'Jan 2027'], ['2027-02', 'Feb 2027'], ['2027-03', 'Mar 2027']];
  const pickedBulk = bulkOpts.find(([m]) => !billed.has(m));
  month = pickedBulk[0];
  await pickSel('#bulk-form', 'month', pickedBulk[1]);
  await p.fill('#bulk-form input[name=extraLabel]', BULK); await p.fill('#bulk-form input[name=extraAmt]', '300');
  await p.click('button[form=bulk-form]'); await sleep(4000);
  const gen = await rest(`fee_challans?select=challan_no,extra_charges&campus_id=eq.${CMP}&billing_month=eq.${month}`);
  const expectedBulk = (await rest(`students?select=id&campus_id=eq.${CMP}&is_active=eq.true`)).length;
  rec('bulk challans saved with extra charge', gen.length === expectedBulk && gen.every(c => c.extra_charges?.some(e => e.label === BULK && e.amount === 300)), `${month} n=${gen.length} expected=${expectedBulk}`);

  // 6. fee structure
  fee0 = (await rest('fee_structures?select=tuition_pkr&campus_id=eq.' + CMP + '&grade=eq.Nursery'))[0];
  await structure();
  await p.click('tr:has-text("Nursery") button:has-text("Edit")'); await p.waitForSelector('#fee-form');
  await p.fill('#fee-form input[name=tuition]', String(fee0.tuition_pkr + 250)); await p.click('button[form=fee-form]'); await sleep(3500);
  const fee1 = (await rest('fee_structures?select=tuition_pkr&campus_id=eq.' + CMP + '&grade=eq.Nursery'))[0];
  rec('fee structure saved to DB', fee1.tuition_pkr === fee0.tuition_pkr + 250, `${fee0.tuition_pkr}->${fee1.tuition_pkr}`);

  // 7. discount policy (accountant write goes past RLS by design: check the DB value, not the status)
  await structure();
  await p.click('button:has-text("Edit Rules"), button:has-text("Edit Policy"), .card-h:has-text("Concession") button'); await p.waitForSelector('#policy-form');
  await p.fill('#policy-form input[name=sibling]', '12'); await p.click('button[form=policy-form]'); await sleep(3500);
  const r = (await rest('discount_rules?select=sibling_second_child_pct&campus_id=eq.' + CMP))[0];
  rec('policy saved to DB', Number(r?.sibling_second_child_pct) === 12, JSON.stringify(r));
  await structure();
  await p.click('button:has-text("Edit Rules"), button:has-text("Edit Policy"), .card-h:has-text("Concession") button'); await p.waitForSelector('#policy-form');
  rec('policy survives reload', (await p.inputValue('#policy-form input[name=sibling]')) === '12');

  // 8. staff payroll (salary structure + generate + edit + disburse)
  await go('/accountant/payroll');
  const salRows = await rest('staff_salaries?select=id,staff_id,base_salary_pkr&campus_id=eq.' + CMP);
  if (salRows.length > 0) {
    sal0 = salRows[0];
    await p.click('button:has-text("Salary Structure")'); await sleep(500);
    await p.click('button:has-text("Edit Salary") >> nth=0'); await p.waitForSelector('#edit-salary-form');
    const curBase = Number(await p.inputValue('#edit-salary-form input[name=baseSalary]'));
    await p.fill('#edit-salary-form input[name=baseSalary]', String(curBase + 500));
    await p.click('button[form=edit-salary-form]'); await sleep(3500);
    const salAfter = await rest('staff_salaries?select=id,base_salary_pkr&campus_id=eq.' + CMP);
    rec('staff salary saved to DB', salAfter.some(x => x.base_salary_pkr === curBase + 500), `${curBase}->${curBase + 500}`);
  }
  await go('/accountant/payroll');
  await p.click('.page-actions button:has-text("Generate Payroll")'); await p.waitForSelector('#gen-payroll-form');
  const billedPr = new Set((await rest('payroll_slips?select=payroll_month&campus_id=eq.' + CMP)).map(x => x.payroll_month));
  const prChoices = [['2026-11', 'Nov 2026'], ['2026-12', 'Dec 2026'], ['2027-01', 'Jan 2027'], ['2027-02', 'Feb 2027']];
  const pickedPr = prChoices.find(([m]) => !billedPr.has(m));
  prMonth = pickedPr?.[0];
  if (pickedPr) {
    await pickSel('#gen-payroll-form', 'month', pickedPr[1]);
    await p.click('button[form=gen-payroll-form]'); await sleep(4000);
    const prGen = await rest(`payroll_slips?select=id,slip_no,status,bonus_pkr&campus_id=eq.${CMP}&payroll_month=eq.${prMonth}`);
    rec('payroll generated in DB', prGen.length > 0, `${prMonth} n=${prGen.length}`);
    await p.click('tbody button:has-text("Edit") >> nth=0'); await p.waitForSelector('#edit-payslip-form');
    await p.fill('#edit-payslip-form input[name=bonus]', '1500');
    await pickSel('#edit-payslip-form', 'status', 'Approved');
    await p.click('button[form=edit-payslip-form]'); await sleep(3500);
    const prEd = await rest(`payroll_slips?select=status,bonus_pkr&campus_id=eq.${CMP}&payroll_month=eq.${prMonth}`);
    rec('payslip edit + approve saved to DB', prEd.some(x => x.bonus_pkr === 1500 && x.status === 'Approved'));
    await p.click('.drawer.open button:has-text("Mark Paid")'); await p.waitForSelector('#pay-slip-form');
    await p.click('button[form=pay-slip-form]'); await sleep(3500);
    const prPaid = await rest(`payroll_slips?select=status&campus_id=eq.${CMP}&payroll_month=eq.${prMonth}`);
    rec('payslip disbursed in DB', prPaid.some(x => x.status === 'Paid'));
  }

  await cleanup();
  rec('no console / API errors', errs.filter((e) => !/ERR_NETWORK_CHANGED/.test(e)).length === 0, errs.slice(0, 5).join(' || '));
  await b.close();
  const bad = res.filter(x => !x).length; console.log(`\n${res.length - bad}/${res.length} passed`); process.exit(bad ? 1 : 0);
})().catch(async e => { console.error('CRASH', e.message); await cleanup().catch(() => {}); process.exit(2); });
