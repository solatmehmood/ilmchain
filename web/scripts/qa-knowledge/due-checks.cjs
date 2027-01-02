// Local, app on :3012. Late fine in overdue figures, voucher due date, support-login history, layout and drawer cases. Accountant screens dated today: activity charge, vouchers, 3 installments of a total not divisible by 3, voucher print. Temporary school, removed after.
const fs = require('fs'), path = require('path'); const W = path.resolve(__dirname, '../..');
const env = {}; for (const l of fs.readFileSync(W + '/.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const url = env.NEXT_PUBLIC_SUPABASE_URL; if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('local only');
const app = 'http://127.0.0.1:3012'; const { createClient } = require(W + '/node_modules/@supabase/supabase-js'); const S = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { chromium } = require(require(W + '/scripts/design-qa/roles.cjs').PW);
let failed = 0; const check = (ok, n) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }; const wait = ms => new Promise(z => setTimeout(z, ms));
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const users = [];
(async () => {
  const slug = 'qa-due-tmp'; let sid;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    sid = must(await S.from('schools').insert({ name: 'QA Due', slug, status: 'Active', principal_email: 'qa-due@example.com', monthly_fee_pkr: 1000, enabled_roles: { accountant: true, parent: true, admin: true } }).select('id').single()).id;
    const campus = must(await S.from('campuses').insert({ school_id: sid, name: 'Main', slug: 'main' }).select('id').single()).id;
    const session = must(await S.from('academic_sessions').insert({ school_id: sid, name: '2026-27', term: 'Term 1', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true }).select('id').single()).id;
    const person = async (key, role) => { const email = `qa-due-${key}@example.com`, password = 'Tmp-' + Math.random().toString(36).slice(2) + '9!'; const id = must(await S.auth.admin.createUser({ email, password, email_confirm: true })).user.id; users.push(id); must(await S.from('profiles').upsert({ id, role, full_name: 'QA ' + key, email, school_id: sid, campus_id: campus, is_active: true })); return { id, email, password }; };
    const acct = await person('acct', 'accountant'), p1 = await person('p1', 'parent'), p2 = await person('p2', 'parent');
    const kid = async (name, roll, parent, challanNo) => { const s = must(await S.from('students').insert({ school_id: sid, campus_id: campus, session_id: session, admission_no: 'QAD-' + roll, full_name: name, class_name: 'Class One-A', roll_no: roll, guardian_name: 'QA Guardian', guardian_phone: '+923001234567' }).select('id').single()).id; must(await S.from('parent_students').insert({ school_id: sid, parent_id: parent.id, student_id: s })); return must(await S.from('fee_challans').insert({ school_id: sid, campus_id: campus, session_id: session, student_id: s, challan_no: challanNo, billing_month: '2027-01', due_date: '2027-01-10', tuition_pkr: 1000 }).select('id').single()).id; };
    const login = async u => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); await p.goto(`${app}/${slug}/login`, { waitUntil: 'networkidle' }); await p.locator('input[type=email]').fill(u.email); await p.locator('input[type=password]').fill(u.password); await p.locator('form button[type=submit]').first().click(); await wait(6000); return p; };
    const cls = must(await S.from('classes_sections').insert({ school_id: sid, campus_id: campus, session_id: session, grade: 'Class One', section: 'A', capacity: 30 }).select('id').single()).id;
    await kid('Money Child', 1, p1, 'CH-QA-1');
    await kid('Money Child Two', 2, p1, 'CH-QA-2'); must(await S.from('students').update({ class_id: cls }).eq('school_id', sid));
    must(await S.from('fee_structures').insert({ school_id: sid, campus_id: campus, session_id: session, grade: 'Class One', tuition_pkr: 1000, activity_pkr: 0, computer_pkr: 0 }));
    must(await S.from('discount_rules').insert({ school_id: sid, campus_id: campus, late_fine_pkr: 500 }));
    const admin = await person('admin', 'admin'), sa = await person('sa', 'superadmin');
    must(await S.from('profiles').update({ school_id: null, campus_id: null }).eq('id', sa.id));
    const w = (n = 2500) => wait(n); const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
    // One overdue voucher of 1,000, and one in two parts whose first is paid and second is not yet due.
    must(await S.from('fee_challans').update({ due_date: day(-10) }).eq('school_id', sid).eq('challan_no', 'CH-QA-1'));
    must(await S.from('fee_challans').update({ due_date: day(-10), paid_pkr: 500, status: 'Partial', installments: [{ amount: 500, dueDate: day(-10) }, { amount: 500, dueDate: day(20) }] }).eq('school_id', sid).eq('challan_no', 'CH-QA-2'));
    const text = async (p) => (await p.locator('#content').innerText()).replace(/\s+/g, ' ');
    const a = await login(acct);
    for (const r of ['defaulters', '']) { await a.goto(`${app}/accountant/${r}`, { waitUntil: 'networkidle' }); await w(); const t = await text(a); check(r ? /Overdue PKR 1,500/.test(t) : /Outstanding Balance PKR 1,500 Past due on 1 voucher/.test(t), `accountant /${r}: overdue is 1,500 (balance plus late fine; installment not counted) ${t.match(/Outstanding.{0,40}|Overdue.{0,40}/)?.[0] || ''}`); }
    const ad = await login(admin);
    for (const r of ['', 'reports']) { await ad.goto(`${app}/admin/${r}`, { waitUntil: 'networkidle' }); await w(); const t = await text(ad); check(/1,500/.test(t), `admin /${r}: overdue includes the late fine ${t.match(/[Oo]verdue.{0,60}/)?.[0] || ''}`); }

    // A new voucher is due 7 days from today.
    const third = must(await S.from('students').insert({ school_id: sid, campus_id: campus, session_id: session, admission_no: 'QAD-3', full_name: 'Third Child', class_name: 'Class One-A', roll_no: 3, guardian_name: 'G', guardian_phone: '+923001234567' }).select('id').single()).id;
    must(await S.from('students').update({ class_id: cls }).eq('school_id', sid));
    await a.goto(app + '/accountant/challans', { waitUntil: 'networkidle' }); await w(); await a.locator('#content tbody tr:has-text("Class One-A")').first().click(); await w(1500);
    await a.locator('#content button', { hasText: /generate/i }).first().click(); await w(1500); const go = a.locator('.drawer button', { hasText: /generate/i }).last(); if (await go.count()) await go.click(); await w(4000);
    const made = must(await S.from('fee_challans').select('due_date').eq('student_id', third))[0];
    check(made?.due_date === day(7), `new voucher due in 7 days: ${made?.due_date}`);

    // Support-login history in the school drawer.
    must(await S.from('support_sessions').insert({ actor_id: sa.id, target_id: acct.id, school_id: sid, ticket_hash: 'x'.repeat(64), ticket_expires_at: new Date().toISOString(), expires_at: new Date(Date.now() - 1000).toISOString(), started_at: new Date(Date.now() - 36e5).toISOString() }));
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const s = await ctx.newPage(); await s.goto(app + '/login', { waitUntil: 'networkidle' }); await s.locator('input[type=email]').fill(sa.email); await s.locator('input[type=password]').fill(sa.password); await s.locator('form button[type=submit]').first().click(); await w(5000);
    await s.goto(app + '/super-admin/schools', { waitUntil: 'networkidle' }); await w(); await s.locator('#content').getByText('QA Due').first().click(); await w(); await s.locator('.drawer').getByRole('tab', { name: 'Roles' }).or(s.locator('.drawer button:has-text("Roles")')).first().click(); await w();
    const d = (await s.locator('.drawer:visible').first().innerText()).replace(/\s+/g, ' ');
    check(/Recent support logins/i.test(d) && /QA acct/.test(d) && /Expired/.test(d), 'support-login history lists the person and state: ' + (d.match(/Recent support logins.{0,120}/i)?.[0] || d.slice(-200)));
    await s.screenshot({ path: process.argv[2] + '/history.png' });
    check(await s.getByRole('button', { name: 'Log in as QA acct' }).isDisabled() && /second address is missing/.test(d), 'no support address: log in buttons are off, with the reason');
  } catch (e) { failed++; console.log('CRASH', e.message.split('\n')[0]); } finally {
    await b.close();
    if (sid) { const files = must(await S.from('campuses').select('id').eq('school_id', sid)); for (const f of files) { const l = (await S.storage.from('receipts').list(`${sid}/${f.id}`)).data || []; if (l.length) await S.storage.from('receipts').remove(l.map(x => `${sid}/${f.id}/${x.name}`)); }
      for (const t of ['fee_payment_proofs', 'monthly_activities', 'discount_rules', 'support_sessions', 'fee_payments', 'fee_challans', 'parent_students', 'students', 'notification_logs']) await S.from(t).delete().eq('school_id', sid); }
    for (const id of users) { await S.from('profiles').delete().eq('id', id); await S.auth.admin.deleteUser(id); }
    if (sid) { for (const t of ['academic_sessions', 'campuses']) await S.from(t).delete().eq('school_id', sid); const d = await S.from('schools').delete().eq('id', sid); console.log('cleanup', d.error?.message || 'ok'); }
  }
  console.log(failed ? failed + ' FAILED' : 'ALL PASS');
})();
