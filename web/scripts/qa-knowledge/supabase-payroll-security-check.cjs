// Staff Payroll API Contract, RBAC, Tenant/Campus Isolation, Lifecycle & Lockout Security Suite.
// Tests /api/accountant/payroll and /api/accountant/payroll/salaries directly via authenticated sessions.
// Cleans up all synthetic test rows and restores school billing status in finally().
// Usage: APP_URL=http://127.0.0.1:3010 node --env-file=.env.local scripts/qa-knowledge/supabase-payroll-security-check.cjs

const { PW } = require('../design-qa/roles.cjs');
const { chromium } = require(PW);

const APP = process.env.APP_URL || 'http://127.0.0.1:3010';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL;
const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!U || !K) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in env.');
  process.exit(2);
}

const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();
const restPatch = (q, b) => fetch(U + '/rest/v1/' + q, { method: 'PATCH', headers: H, body: JSON.stringify(b) });
const restDel = (q) => fetch(U + '/rest/v1/' + q, { method: 'DELETE', headers: H });

const SCH1 = '11111111-1111-1111-1111-111111111101';
const CMP1 = '22222222-2222-2222-2222-222222222201';
const CMP2 = '22222222-2222-2222-2222-222222222202';
const TEST_MONTH = '2027-03';

const results = [];
const rec = (name, ok, detail = '') => {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
};

async function apiReq(ctx, method, path, body) {
  const res = await ctx.request.fetch(APP + path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    data: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status(), json };
}

async function loginCtx(browser, loginPath, email, password) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(APP + loginPath, { waitUntil: 'networkidle', timeout: 90000 });
  for (let i = 0; i < 8; i++) {
    await page.fill('input[type=email]', email);
    await page.waitForTimeout(250);
    if ((await page.inputValue('input[type=email]')) === email) break;
  }
  await page.fill('input[type=password]', password);
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => !new URL(u).pathname.endsWith('/login'), { timeout: 30000 });
  await page.close();
  return ctx;
}

let origSchoolStatus = null;

async function cleanup() {
  await restDel(`payroll_slips?campus_id=eq.${CMP1}&payroll_month=eq.${TEST_MONTH}`);
  if (origSchoolStatus) {
    await restPatch(`schools?id=eq.${SCH1}`, { status: origSchoolStatus });
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const contexts = [];
  const track = (c) => { contexts.push(c); return c; };

  try {
    await cleanup();

    // ---- 1. Unauthenticated (401)
    const anon = track(await browser.newContext());
    const a1 = await apiReq(anon, 'GET', '/api/accountant/payroll');
    const a2 = await apiReq(anon, 'POST', '/api/accountant/payroll', { payroll_month: TEST_MONTH });
    const a3 = await apiReq(anon, 'PATCH', '/api/accountant/payroll', { action: 'pay', ids: ['x'] });
    const a4 = await apiReq(anon, 'PATCH', '/api/accountant/payroll/salaries', { staff_id: 'x', base_salary_pkr: 1000 });
    rec('401 unauthenticated GET /payroll', a1.status === 401, `got ${a1.status}`);
    rec('401 unauthenticated POST /payroll', a2.status === 401, `got ${a2.status}`);
    rec('401 unauthenticated PATCH /payroll', a3.status === 401, `got ${a3.status}`);
    rec('401 unauthenticated PATCH /payroll/salaries', a4.status === 401, `got ${a4.status}`);

    // ---- 2. RBAC: Teacher & Parent blocked (403)
    const teacher = track(await loginCtx(browser, '/beacons/login', 'sarah.ahmed@beacons.edu', 'Beacons@2026'));
    const tGet = await apiReq(teacher, 'GET', '/api/accountant/payroll');
    const tPost = await apiReq(teacher, 'POST', '/api/accountant/payroll', { payroll_month: TEST_MONTH });
    const tSal = await apiReq(teacher, 'PATCH', '/api/accountant/payroll/salaries', { staff_id: 'x', base_salary_pkr: 50000 });
    rec('403 teacher blocked on GET/POST/PATCH payroll', tGet.status === 403 && tPost.status === 403 && tSal.status === 403, `${tGet.status}/${tPost.status}/${tSal.status}`);

    const parent = track(await loginCtx(browser, '/beacons/login', 'imran.malik@family.pk', 'Beacons@2026'));
    const pGet = await apiReq(parent, 'GET', '/api/accountant/payroll');
    const pPost = await apiReq(parent, 'POST', '/api/accountant/payroll', { payroll_month: TEST_MONTH });
    rec('403 parent blocked on GET/POST payroll', pGet.status === 403 && pPost.status === 403, `${pGet.status}/${pPost.status}`);

    // ---- 3. RBAC: Executive (group) read-only GET 200, writes 403
    const exec = track(await loginCtx(browser, '/beacons/login', 'principal@beacons.edu', 'Beacons@2026'));
    const eGet = await apiReq(exec, 'GET', '/api/accountant/payroll');
    const ePost = await apiReq(exec, 'POST', '/api/accountant/payroll', { payroll_month: TEST_MONTH });
    const eSal = await apiReq(exec, 'PATCH', '/api/accountant/payroll/salaries', { staff_id: 'x', base_salary_pkr: 50000 });
    rec('Executive GET payroll allowed (200)', eGet.status === 200 && eGet.json?.ok === true, `got ${eGet.status}`);
    rec('Executive POST/PATCH payroll blocked (403)', ePost.status === 403 && eSal.status === 403, `${ePost.status}/${eSal.status}`);

    // ---- 4. Accountant & Admin authorized + Campus/Tenant Isolation
    const acct = track(await loginCtx(browser, '/beacons/login', 'accounts.c1@beacons.edu', 'Beacons@2026'));
    const c1Get = await apiReq(acct, 'GET', '/api/accountant/payroll');
    const c1Staff = c1Get.json?.staff || [];
    const c1Slips = c1Get.json?.slips || [];
    const onlyCmp1 = c1Staff.every((s) => s.campus_id === CMP1) && c1Slips.every((s) => s.campus_id === CMP1);
    rec('Accountant GET returns only own campus records', c1Get.status === 200 && c1Staff.length > 0 && onlyCmp1, `staff=${c1Staff.length} slips=${c1Slips.length}`);

    const cmp2Staff = (await rest(`profiles?select=id&campus_id=eq.${CMP2}&limit=1`))[0];
    const cmp2Slip = (await rest(`payroll_slips?select=id&campus_id=eq.${CMP2}&limit=1`))[0];
    if (cmp2Staff) {
      const isoSal = await apiReq(acct, 'PATCH', '/api/accountant/payroll/salaries', { staff_id: cmp2Staff.id, base_salary_pkr: 99999 });
      rec('Campus isolation: C1 accountant cannot edit C2 salary (404)', isoSal.status === 404, `got ${isoSal.status}`);
    }
    if (cmp2Slip) {
      const isoSlip = await apiReq(acct, 'PATCH', '/api/accountant/payroll', { action: 'update', id: cmp2Slip.id, bonus_pkr: 500 });
      rec('Campus isolation: C1 accountant cannot edit C2 payslip (404)', isoSlip.status === 404, `got ${isoSlip.status}`);
    }

    const northfield = track(await loginCtx(browser, '/northfield/login', 'it@northfield.edu.pk', 'Northfield@2026'));
    const nfGet = await apiReq(northfield, 'GET', '/api/accountant/payroll');
    const nfLeak = (nfGet.json?.staff || []).some((s) => s.school_id === SCH1) || (nfGet.json?.slips || []).some((s) => s.school_id === SCH1);
    rec('Tenant isolation: Northfield admin sees 0 Beaconwood payroll records', nfGet.status === 200 && !nfLeak, `got ${nfGet.status}`);

    // ---- 5. API Input Validation (400)
    const v1 = await apiReq(acct, 'GET', '/api/accountant/payroll?month=bad-month');
    const v2 = await apiReq(acct, 'POST', '/api/accountant/payroll', { payroll_month: '2026/12' });
    const v3 = await apiReq(acct, 'PATCH', '/api/accountant/payroll/salaries', { staff_id: c1Staff[0].id, base_salary_pkr: -100 });
    const v4 = await apiReq(acct, 'PATCH', '/api/accountant/payroll/salaries', { staff_id: c1Staff[0].id, base_salary_pkr: 50000, working_days_per_month: 35 });
    const v5 = await apiReq(acct, 'PATCH', '/api/accountant/payroll', { action: 'pay', ids: ['00000000-0000-0000-0000-000000000000'], payment_method: 'Crypto', paid_date: '2026-12-08' });
    const v6 = await apiReq(acct, 'PATCH', '/api/accountant/payroll', { action: 'pay', ids: ['00000000-0000-0000-0000-000000000000'], payment_method: 'Cash', paid_date: 'not-a-date' });
    rec('400 validation: bad month / negative salary / working days / bad method & date',
      [v1, v2, v3, v4, v5, v6].every((r) => r.status === 400),
      [v1, v2, v3, v4, v5, v6].map((r) => r.status).join('/'));

    // ---- 6. Full API Lifecycle + Paid-Slip Immutability + Bulk Disbursement
    const gen = await apiReq(acct, 'POST', '/api/accountant/payroll', { payroll_month: TEST_MONTH, role: 'all', use_attendance_deductions: true });
    const createdSlips = gen.json?.slips || [];
    rec('201 POST generate payroll creates Draft slips', gen.status === 201 && createdSlips.length === c1Staff.length, `n=${createdSlips.length}`);

    const firstSlip = createdSlips[0];
    const badStatus = await apiReq(acct, 'PATCH', '/api/accountant/payroll', { action: 'update', id: firstSlip.id, status: 'Paid' });
    rec('400 PATCH update rejects direct status="Paid" (must use action="pay")', badStatus.status === 400, `got ${badStatus.status}`);

    const upd = await apiReq(acct, 'PATCH', '/api/accountant/payroll', {
      action: 'update',
      id: firstSlip.id,
      bonus_pkr: 2500,
      absent_days: 1,
      attendance_deduction_pkr: 2000,
      status: 'Approved',
    });
    const expectedNet = Math.max(0, firstSlip.base_salary_pkr + firstSlip.allowances_pkr + 2500 - 2000 - firstSlip.other_deduction_pkr);
    rec('200 PATCH update recalculates net_payable_pkr & approves', upd.status === 200 && upd.json?.slip?.status === 'Approved' && upd.json?.slip?.net_payable_pkr === expectedNet, `net=${upd.json?.slip?.net_payable_pkr}`);

    const bulkPay = await apiReq(acct, 'PATCH', '/api/accountant/payroll', {
      action: 'pay',
      ids: createdSlips.map((s) => s.id),
      payment_method: 'Bank Transfer',
      paid_date: '2026-12-08',
      payment_ref: 'QA-BULK-REF',
    });
    rec('200 PATCH action="pay" bulk-disburses all slips', bulkPay.status === 200 && bulkPay.json?.paidCount === createdSlips.length, `paid=${bulkPay.json?.paidCount}`);

    const editPaid = await apiReq(acct, 'PATCH', '/api/accountant/payroll', { action: 'update', id: firstSlip.id, bonus_pkr: 9999 });
    rec('400 Paid-slip immutability blocks editing Paid slip', editPaid.status === 400, `got ${editPaid.status}`);

    // ---- 7. Read-Only Lockout Guard (403 on writes when school is Locked)
    const schRow = (await rest(`schools?select=status&id=eq.${SCH1}`))[0];
    origSchoolStatus = schRow?.status || 'Active';
    await restPatch(`schools?id=eq.${SCH1}`, { status: 'Locked' });
    const lockPost = await apiReq(acct, 'POST', '/api/accountant/payroll', { payroll_month: '2027-04' });
    const lockSal = await apiReq(acct, 'PATCH', '/api/accountant/payroll/salaries', { staff_id: c1Staff[0].id, base_salary_pkr: 50000 });
    rec('403 Read-Only Lockout blocks payroll writes', lockPost.status === 403 && lockSal.status === 403, `${lockPost.status}/${lockSal.status}`);
  } finally {
    await cleanup();
    for (const c of contexts) await c.close().catch(() => {});
    await browser.close();
  }

  const bad = results.filter((x) => !x).length;
  console.log(`\nPAYROLL API & SECURITY: ${results.length - bad}/${results.length} passed`);
  process.exit(bad ? 1 : 0);
})().catch(async (e) => {
  console.error('CRASH:', e.message);
  await cleanup().catch(() => {});
  process.exit(2);
});
