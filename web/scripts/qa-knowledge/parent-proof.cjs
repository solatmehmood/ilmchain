// Local, dev server on :3012. Parent sends a proof, other family refused, accountant rejects, then records the payment. Temporary school, removed after.
const fs = require('fs'), path = require('path'); const W = path.resolve(__dirname, '../..');
const env = {}; for (const l of fs.readFileSync(W + '/.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const url = env.NEXT_PUBLIC_SUPABASE_URL; if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('local only');
const app = 'http://127.0.0.1:3012'; const { createClient } = require(W + '/node_modules/@supabase/supabase-js'); const S = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { chromium } = require(require(W + '/scripts/design-qa/roles.cjs').PW);
let failed = 0; const check = (ok, n) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }; const wait = ms => new Promise(z => setTimeout(z, ms));
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const users = [];
(async () => {
  const slug = 'qa-proof-tmp'; let sid;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    sid = must(await S.from('schools').insert({ name: 'QA Proof', slug, status: 'Active', principal_email: 'qa-proof@example.com', monthly_fee_pkr: 1000, enabled_roles: { accountant: true, parent: true, admin: true } }).select('id').single()).id;
    const campus = must(await S.from('campuses').insert({ school_id: sid, name: 'Main', slug: 'main' }).select('id').single()).id;
    const session = must(await S.from('academic_sessions').insert({ school_id: sid, name: '2026-27', term: 'Term 1', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true }).select('id').single()).id;
    const person = async (key, role) => { const email = `qa-proof-${key}@example.com`, password = 'Tmp-' + Math.random().toString(36).slice(2) + '9!'; const id = must(await S.auth.admin.createUser({ email, password, email_confirm: true })).user.id; users.push(id); must(await S.from('profiles').upsert({ id, role, full_name: 'QA ' + key, email, school_id: sid, campus_id: campus, is_active: true })); return { id, email, password }; };
    const acct = await person('acct', 'accountant'), p1 = await person('p1', 'parent'), p2 = await person('p2', 'parent');
    const kid = async (name, roll, parent, challanNo) => { const s = must(await S.from('students').insert({ school_id: sid, campus_id: campus, session_id: session, admission_no: 'QAP-' + roll, full_name: name, class_name: 'Class One-A', roll_no: roll, guardian_name: 'QA Guardian', guardian_phone: '+923001234567' }).select('id').single()).id; must(await S.from('parent_students').insert({ school_id: sid, parent_id: parent.id, student_id: s })); return must(await S.from('fee_challans').insert({ school_id: sid, campus_id: campus, session_id: session, student_id: s, challan_no: challanNo, billing_month: '2027-01', due_date: '2027-01-10', tuition_pkr: 1000 }).select('id').single()).id; };
    const mine = await kid('Proof Child', 1, p1, 'CH-QA-1'); await kid('Other Child', 2, p2, 'CH-QA-2');
    const login = async u => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); await p.goto(`${app}/${slug}/login`, { waitUntil: 'networkidle' }); await p.locator('input[type=email]').fill(u.email); await p.locator('input[type=password]').fill(u.password); await p.locator('form button[type=submit]').first().click(); await wait(6000); return p; };
    const parent = await login(p1); await parent.goto(app + '/parent/fees', { waitUntil: 'networkidle' }); await wait(2000);
    await parent.locator('main input[type=file]').first().setInputFiles({ name: 'slip.png', mimeType: 'image/png', buffer: png }); await wait(6000);
    check(await parent.getByText('The school office is checking it').isVisible(), 'parent sees the proof waiting'); await parent.screenshot({ path: process.argv[2] + '/proof-parent.png' });
    const send = (challanNo, buffer, mimeType) => parent.context().request.post(app + '/api/parent/payment-proof', { headers: { origin: app }, multipart: { challanNo, file: { name: 'x', mimeType, buffer } } }).then(r => r.status());
    check(await send('CH-QA-2', png, 'image/png') === 404, 'another family\'s challan is refused');
    check(await send('CH-QA-1', Buffer.from('<html></html>'), 'image/png') === 400, 'a renamed file is refused');
    check(Number(must(await S.from('fee_challans').select('paid_pkr').eq('id', mine).single()).paid_pkr) === 0, 'uploading changed no balance');
    const a = await login(acct); await a.goto(app + '/accountant/collections', { waitUntil: 'networkidle' }); await wait(2500);
    check(await a.getByText('Payment proofs from parents (1)').isVisible(), 'accountant sees one proof'); await a.screenshot({ path: process.argv[2] + '/proof-acct.png' });
    await a.getByRole('button', { name: 'Reject' }).click(); await a.getByLabel('Reason').fill('Amount is not visible'); await a.getByRole('button', { name: 'Confirm' }).click(); await wait(3000);
    await parent.reload({ waitUntil: 'networkidle' }); await wait(2500); check(await parent.getByText('Proof not accepted: Amount is not visible').isVisible(), 'parent sees why it was rejected');
    check(await send('CH-QA-1', png, 'image/png') === 201, 'parent can send again');
    await a.reload({ waitUntil: 'networkidle' }); await wait(2500); await a.locator('main').getByRole('button', { name: 'Record Payment' }).last().click(); await wait(1500);
    await a.locator('.drawer button[type=submit], .drawer .btn-primary').filter({ hasText: /record|save|pay/i }).first().click(); await wait(6000);
    const pay = must(await S.from('fee_payments').select('amount_pkr,proof_path').eq('school_id', sid)); const pr = must(await S.from('fee_payment_proofs').select('status').eq('school_id', sid).order('created_at'));
    check(pay.length === 1 && pay[0].proof_path && pr.map(x => x.status).join() === 'rejected,accepted', `payment recorded with the file: ${pay.length} payment, proof attached ${Boolean(pay[0]?.proof_path)}, proofs ${pr.map(x => x.status)}`);
  } catch (e) { failed++; console.log('CRASH', e.message.split('\n')[0]); } finally {
    await b.close();
    if (sid) { const files = must(await S.from('campuses').select('id').eq('school_id', sid)); for (const f of files) { const l = (await S.storage.from('receipts').list(`${sid}/${f.id}`)).data || []; if (l.length) await S.storage.from('receipts').remove(l.map(x => `${sid}/${f.id}/${x.name}`)); }
      for (const t of ['fee_payment_proofs', 'fee_payments', 'fee_challans', 'parent_students', 'students', 'notification_logs']) await S.from(t).delete().eq('school_id', sid); }
    for (const id of users) { await S.from('profiles').delete().eq('id', id); await S.auth.admin.deleteUser(id); }
    if (sid) { for (const t of ['academic_sessions', 'campuses']) await S.from(t).delete().eq('school_id', sid); const d = await S.from('schools').delete().eq('id', sid); console.log('cleanup', d.error?.message || 'ok'); }
  }
  console.log(failed ? failed + ' FAILED' : 'ALL PASS');
})();
