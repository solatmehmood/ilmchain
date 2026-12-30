// Staging retest of D1-05 (toast after Add School). The create request is answered by the test, so no school is made.
const { L, mail, wait, shot, choose } = require('./common.cjs'); const g = L.guard('retest-d105');
(async () => {
  const b = await L.launch(); const svc = L.serviceClient(); const count = async () => (await svc.from('schools').select('id')).data.length; const before = await count();
  const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page: p } = await L.uiLogin(ctx, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  for (const [tag, emailStatus, want] of [['sent', { status: 'sent', provider: 'brevo' }, /Login credentials go to/i], ['not-configured', { status: 'skipped', provider: 'unconfigured' }, /Onboarding email not sent/i]]) {
    await p.route('**/api/super-admin/schools', r => r.request().method() === 'POST' ? r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ok: true, onboarding: { principalEmail: mail('d105'), tempPassword: 'x', emailStatus } }) }) : r.fallback());
    await p.goto(g.app + '/super-admin/schools', { waitUntil: 'networkidle' }); await wait(2000);
    await p.getByRole('button', { name: /Add School/i }).first().click(); await wait(900); const f = p.locator('#school-form');
    for (const [n, v] of [['name', 'Retest Only School'], ['slug', 'retest-only-' + tag], ['city', 'Lahore'], ['address', '1 Test Road'], ['ownerName', 'Test Owner'], ['ownerPhone', '+92 300 1112233'], ['admin', mail('d105')], ['amount', 1000], ['students', 10]]) await f.locator(`input[name=${n}]`).fill(String(v));
    await choose(p, f.locator('.ss-wrap:has([name=cycle])'), 'Monthly');
    await p.getByRole('button', { name: 'Create school' }).click(); await p.getByText(want).first().waitFor({ timeout: 60000 }).catch(() => {});
    const text = (await p.locator('body').innerText()).replace(/\s+/g, ' '); await shot(p, 'd2-retest-d105-' + tag);
    L.log(want.test(text) && !/is being sent/i.test(text) ? 'PASS' : 'FAIL', 'retest D1-05', `${tag}: ${text.match(/(Login credentials go to|Onboarding email not sent)[^.]{0,60}/i)?.[0] ?? 'expected toast not seen'}`);
    await p.unroute('**/api/super-admin/schools');
  }
  L.log((await count()) === before ? 'PASS' : 'FAIL', 'retest D1-05', `no school created (${before})`);
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
