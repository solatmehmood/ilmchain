// Campus form fields, campus delete copy, Add School length limits and students minimum. Writes a throwaway SA user: run only via QA_EXTRA_ONLY=sa7-verify.cjs npm run qa:run
const { guard } = require('./_guard.cjs'); guard('sa7-verify');
const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW);
(async () => {
  const email = 'qa-test-r7@ilmchain.test', S = 'sa7';
  const { data, error } = await L.sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true }); if (error) throw error;
  const id = data.user.id, b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  try {
    await L.sb.from('profiles').upsert({ id, role: 'superadmin', full_name: 'QA-Test r7', email, title: 'sa', must_change_password: false, is_active: true });
    const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
    await p.goto(L.APP + '/login', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    await p.fill('input[type=email]', email); await p.fill('input[type=password]', L.TP); await p.keyboard.press('Enter');
    await p.waitForURL(u => !/login/.test(u.pathname), { timeout: 30000 });
    const post = body => p.evaluate(async b => { const r = await fetch('/api/super-admin/schools', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, text: await r.text() }; }, body);
    const base = { name: 'QA-Test r7', slug: 'qa-test-r7', city: 'Karachi', principalEmail: 'qa-test-r7-p@ilmchain.test' };
    for (const [k, v, label] of [['name', 'x'.repeat(121), 'School name'], ['city', 'x'.repeat(81), 'City'], ['country', 'x'.repeat(81), 'Country'], ['address', 'x'.repeat(241), 'Address'], ['assistantName', 'x'.repeat(41), 'Assistant name'], ['principalName', 'x'.repeat(121), 'Principal name'], ['paymentMethod', 'x'.repeat(81), 'Payment method'], ['campusNames', ['x'.repeat(121)], 'Campus name']]) {
      const r = await post({ ...base, [k]: v });
      L.chk(r.status === 400 && r.text.includes(`${label} must be`), S, `${k} over limit -> 400`, `${k} over limit -> ${r.status} ${r.text.slice(0, 160)}`);
    }
    const { data: sc } = await L.sb.from('schools').select('id, name').is('deleted_at', null);
    let school = null, camp = null;
    for (const s of sc) { const { data: cs } = await L.sb.from('campuses').select('id, name').eq('school_id', s.id); if (cs.length) { school = s; break; } }
    const ins = await L.sb.from('campuses').insert({ school_id: school.id, slug: 'qar7', name: 'QA-Test empty campus', city: 'Karachi', head_name: '' }).select('id').single(); if (ins.error) throw ins.error; camp = ins.data.id;
    await p.goto(L.APP + '/super-admin/schools?open=' + school.id, { waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
    await p.locator('.dtab', { hasText: /Campus/ }).first().click(); await p.waitForTimeout(800);
    await p.locator('button[title="Delete QA-Test empty campus"]').click(); await p.waitForTimeout(2500);
    const txt = await p.locator('body').innerText();
    L.chk(/classes, fee records, attendance, exams, expenses, payroll and other campus records will be permanently deleted/.test(txt), S, 'delete confirm names cascaded records', 'delete confirm text missing');
    await p.getByRole('button', { name: /^No$/ }).click(); await p.waitForTimeout(700);
    const fields = () => p.evaluate(() => [...document.querySelectorAll('#campus-form [name]')].map(e => e.name).join(','));
    await p.getByRole('button', { name: /Add Campus/ }).first().click(); await p.waitForTimeout(1000);
    let f = await fields(); L.chk(f === 'name,code,area,head', S, 'add campus fields: ' + f, 'add campus fields: ' + f);
    await p.goto(L.APP + '/super-admin/schools?open=' + school.id, { waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
    await p.locator('.dtab', { hasText: /Campus/ }).first().click(); await p.waitForTimeout(800);
    await p.locator('button[title="Delete QA-Test empty campus"]').locator('..').locator('button.btn-sm', { hasText: 'Edit' }).click(); await p.waitForTimeout(1000);
    f = await fields(); L.chk(f === 'name,area,head', S, 'edit campus fields: ' + f, 'edit campus fields: ' + f);
    let sent = null;
    await p.route('**/api/super-admin/schools', r => r.request().method() === 'POST' ? (sent = r.request().postDataJSON(), r.abort()) : r.continue());
    await p.goto(L.APP + '/super-admin/schools?new=1', { waitUntil: 'networkidle' }); await p.waitForTimeout(3500);
    await p.fill('input[name=city]', 'Karachi');
    await p.locator('.drawer input[type=text], .drawer input:not([type])').first().fill('QA-Test r7 ui');
    await p.locator('.drawer input[type=email]').first().fill('qa-test-r7-ui@ilmchain.test');
    await p.fill('#sg-add-students', '0');
    const min = await p.getAttribute('#sg-add-students', 'min');
    L.chk(min === '0', S, 'add students min=0', 'add students min=' + min);
    await p.locator('.drawer button[type=submit], .drawer .btn-primary').last().click(); await p.waitForTimeout(3500);
    L.chk(sent && sent.expectedStudents === 0, S, 'add submits expectedStudents 0', 'add did not submit 0: ' + JSON.stringify(sent));
  } catch (e) { L.bad(S, 'HARNESS ' + String(e.message).slice(0, 600)); }
  finally { await L.sb.from('profiles').delete().eq('id', id); await L.sb.auth.admin.deleteUser(id); await b.close(); }
  console.log(`SUMMARY sa7: pass=${L.res.PASS} findings=${L.res.FINDING}`);
})();
