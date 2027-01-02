// Local, app on :3012. Accountant screens dated today: activity charge, vouchers, 3 installments of a total not divisible by 3, voucher print. Temporary school, removed after.
const fs = require('fs'), path = require('path'); const W = path.resolve(__dirname, '../..');
const env = {}; for (const l of fs.readFileSync(W + '/.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const url = env.NEXT_PUBLIC_SUPABASE_URL; if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('local only');
const app = 'http://127.0.0.1:3012'; const { createClient } = require(W + '/node_modules/@supabase/supabase-js'); const S = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { chromium } = require(require(W + '/scripts/design-qa/roles.cjs').PW);
let failed = 0; const check = (ok, n) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }; const wait = ms => new Promise(z => setTimeout(z, ms));
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const users = [];
(async () => {
  const slug = 'qa-money-tmp'; let sid;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    sid = must(await S.from('schools').insert({ name: 'QA Money', slug, status: 'Active', principal_email: 'qa-money@example.com', monthly_fee_pkr: 1000, enabled_roles: { accountant: true, parent: true, admin: true } }).select('id').single()).id;
    const campus = must(await S.from('campuses').insert({ school_id: sid, name: 'Main', slug: 'main' }).select('id').single()).id;
    const session = must(await S.from('academic_sessions').insert({ school_id: sid, name: '2026-27', term: 'Term 1', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true }).select('id').single()).id;
    const person = async (key, role) => { const email = `qa-money-${key}@example.com`, password = 'Tmp-' + Math.random().toString(36).slice(2) + '9!'; const id = must(await S.auth.admin.createUser({ email, password, email_confirm: true })).user.id; users.push(id); must(await S.from('profiles').upsert({ id, role, full_name: 'QA ' + key, email, school_id: sid, campus_id: campus, is_active: true })); return { id, email, password }; };
    const acct = await person('acct', 'accountant'), p1 = await person('p1', 'parent'), p2 = await person('p2', 'parent');
    const kid = async (name, roll, parent, challanNo) => { const s = must(await S.from('students').insert({ school_id: sid, campus_id: campus, session_id: session, admission_no: 'QAM-' + roll, full_name: name, class_name: 'Class One-A', roll_no: roll, guardian_name: 'QA Guardian', guardian_phone: '+923001234567' }).select('id').single()).id; must(await S.from('parent_students').insert({ school_id: sid, parent_id: parent.id, student_id: s })); return must(await S.from('fee_challans').insert({ school_id: sid, campus_id: campus, session_id: session, student_id: s, challan_no: challanNo, billing_month: '2027-01', due_date: '2027-01-10', tuition_pkr: 1000 }).select('id').single()).id; };
    const login = async u => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); await p.goto(`${app}/${slug}/login`, { waitUntil: 'networkidle' }); await p.locator('input[type=email]').fill(u.email); await p.locator('input[type=password]').fill(u.password); await p.locator('form button[type=submit]').first().click(); await wait(6000); return p; };
    const cls = must(await S.from('classes_sections').insert({ school_id: sid, campus_id: campus, session_id: session, grade: 'Class One', section: 'A', capacity: 30 }).select('id').single()).id;
    await kid('Money Child', 1, p1, 'CH-QA-1');
    must(await S.from('fee_challans').delete().eq('school_id', sid)); must(await S.from('students').update({ class_id: cls }).eq('school_id', sid));
    must(await S.from('fee_structures').insert({ school_id: sid, campus_id: campus, session_id: session, grade: 'Class One', tuition_pkr: 1000, activity_pkr: 0, computer_pkr: 0 }));
    const a = await login(acct); const w = (n = 1500) => wait(n);
    const vouchers = async () => must(await S.from('fee_challans').select('*').eq('school_id', sid));
    await a.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints++; }; });
    const sheet = async () => { await a.goto(app + '/accountant/challans', { waitUntil: 'networkidle' }); await w(2000); };
    await sheet(); await a.screenshot({ path: process.argv[2] + '/money-1.png' });
    await a.locator('#content button:has-text("Fee rules")').first().click(); await w(700); await a.locator('#content button:has-text("Activity")').first().click(); await w(700);
    await a.locator('#content button:has-text("Add")').first().click(); await a.waitForSelector('#sg-act-form'); await a.locator('#sg-act-form .ss-wrap:has(> input[name="cls"]) .ss-input').click(); await w(500); await a.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: 'Class One-A' }).first().click();
    await a.fill('#sg-act-form [name=label]', 'Sports Day'); await a.fill('#sg-act-form [name=amount]', '100'); await a.locator('button:has-text("Add To Challans")').click(); await w(3000);
    check(must(await S.from('monthly_activities').select('amount_pkr').eq('school_id', sid)).length === 1, 'activity charge saved');
    await sheet(); await a.locator('#content tbody tr:has-text("Class One-A")').first().click(); await w(1500);
    await a.locator('#content button', { hasText: /generate/i }).first().click(); await w(1500); const drawerGo = a.locator('.drawer button', { hasText: /generate/i }).last(); if (await drawerGo.count()) { await drawerGo.click(); } await w(4000);
    let c = (await vouchers())[0];
    const total = (x) => Number(x.tuition_pkr) + Number(x.activity_pkr) + Number(x.computer_pkr) + Number(x.fine_pkr) + (x.extra_charges || []).reduce((t, e) => t + Number(e.amount ?? e.amount_pkr ?? 0), 0) - Number(x.discount_amount_pkr);
    check(c && total(c) === 1100, 'voucher includes the activity charge: total ' + (c && total(c)));
    await sheet(); await a.locator('#content tbody tr:has-text("Class One-A")').first().click(); await w(1500);
    await a.locator('#content tbody tr:has-text("Money Child") .btn-link').first().click(); await w(1500);
    await a.locator('body button:has-text("Print")').last().click(); await w(2000);
    check(await a.evaluate(() => window.__prints > 0 || Boolean(document.querySelector('iframe'))), 'voucher print is called');
    await a.locator('button:has-text("Customize Voucher")').first().click(); await a.waitForSelector('#sg-cust-v-form'); await a.locator('#sg-cust-v-form .ss-wrap:has(> input[name="instCount"]) .ss-input').click(); await w(500); await a.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: '3' }).first().click(); await w(700); await a.locator('button:has-text("Save And Preview")').click(); await w(3500);
    c = (await vouchers())[0]; const parts = (c.installments || []).map((x) => Number(x.amount ?? x.amount_pkr));
    check(parts.length === 3 && parts.reduce((x, y) => x + y, 0) === 1100, '3 installments add up to 1100: ' + parts.join('+'));
    for (const n of [1, 2, 3]) {
      await a.goto(app + '/accountant/collections', { waitUntil: 'networkidle' }); await w(2000); await a.locator('#content button', { hasText: /record payment/i }).first().click(); await a.waitForSelector('#pay-form');
      await a.locator('#pay-form .ss-wrap:has(> input[name="student"]) .ss-input').click(); await w(500); await a.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: 'Money Child' }).first().click(); await w(800);
      const label = a.locator(`#pay-form button:has-text("Installment ${n} of 3")`); if (await label.count()) await label.first().click();
      else check(n === 3, 'installment ' + n + ' offered: ' + (await a.locator('#pay-form').innerText()).replace(/\s+/g, ' ').slice(0, 300));
      await a.locator('button[form=pay-form]').click(); await w(4000); c = (await vouchers())[0];
      check(Number(c.paid_pkr) === parts.slice(0, n).reduce((x, y) => x + y, 0) && c.status === (n === 3 ? 'Paid' : 'Partial'), `part ${n}: paid ${c.paid_pkr}, ${c.status}`);
    }
    await a.screenshot({ path: process.argv[2] + '/money-2.png' });
  } catch (e) { failed++; console.log('CRASH', e.message.split('\n')[0]); } finally {
    await b.close();
    if (sid) { const files = must(await S.from('campuses').select('id').eq('school_id', sid)); for (const f of files) { const l = (await S.storage.from('receipts').list(`${sid}/${f.id}`)).data || []; if (l.length) await S.storage.from('receipts').remove(l.map(x => `${sid}/${f.id}/${x.name}`)); }
      for (const t of ['fee_payment_proofs', 'monthly_activities', 'fee_payments', 'fee_challans', 'parent_students', 'students', 'notification_logs']) await S.from(t).delete().eq('school_id', sid); }
    for (const id of users) { await S.from('profiles').delete().eq('id', id); await S.auth.admin.deleteUser(id); }
    if (sid) { for (const t of ['academic_sessions', 'campuses']) await S.from(t).delete().eq('school_id', sid); const d = await S.from('schools').delete().eq('id', sid); console.log('cleanup', d.error?.message || 'ok'); }
  }
  console.log(failed ? failed + ' FAILED' : 'ALL PASS');
})();
