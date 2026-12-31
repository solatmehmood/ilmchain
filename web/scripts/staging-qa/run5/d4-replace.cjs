// Day 4: the School Owner replaces School C's Campus Admin with a new person; the old one stays on as a Teacher.
const { L, mail, save, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d4-replace'); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd4-replace', m);
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient(); const slug = '/riverside-academy/login';
  const open = async (email, pw) => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(c, slug, email, pw); return { c, ...r }; };
  const email = mail('riverside.admin2'); const prof = async e => (await s.from('profiles').select('full_name,role,campus_id,is_active').eq('email', e).maybeSingle()).data;
  if (await prof(email)) throw new Error('the new admin already exists; not replacing again');
  const oldEmail = u.C_ADMIN1_EMAIL, oldPw = u.C_ADMIN1_PW; const was = await prof(oldEmail);
  const old = await open(oldEmail, oldPw); const o = await open(u.C_OWNER_EMAIL, u.C_OWNER_PW); const p = o.page;
  await p.goto(g.app + '/owner/staff', { waitUntil: 'networkidle' }); await wait(4000);
  await p.locator('#content tr', { hasText: was.full_name }).first().getByRole('button', { name: /^\s*Edit\s*$/ }).click(); await wait(1500);
  await p.locator('.drawer.open button', { hasText: 'Replace Campus Admin' }).click(); await wait(1500);
  const d = p.locator('.drawer.open').last(); const add = d.getByRole('button', { name: /Add A New Person/ }); await add.click();
  await d.locator('[name=nname]').fill('Shazia Naseem'); await d.locator('[name=nemail]').fill(email); await shot(p, 'd4-replace-form');
  const res = p.waitForResponse(x => x.url().includes('/api/executive/staff') && x.request().method() === 'POST', { timeout: 60000 });
  await d.locator('button[type=submit]').click(); const made = await (await res).json(); await wait(6000);
  const pw = made.tempPassword || made.data?.tempPassword || made.onboarding?.tempPassword || made.data?.onboarding?.tempPassword;
  if (!pw) throw new Error('no temporary password in the response: ' + Object.keys(made).join(','));
  save('C_ADMIN1', email, pw); save('C_EXADMIN', oldEmail, oldPw); await shot(p, 'd4-replace-credentials');
  const now = await prof(email), before = await prof(oldEmail);
  out(now?.role === 'admin' && now.campus_id === was.campus_id && before.role === 'teacher', `${now?.full_name} is ${now?.role}; ${before.full_name} is ${before.role}`);
  const stale = await L.api(old.c, 'GET', '/api/admin/expenses-assets'); out(stale.status === 401 || stale.status === 403, `old admin's open session on a School Admin API: ${stale.status} ${stale.json?.error || ''}`);
  const fresh = await open(email, pw); out(new URL(fresh.page.url()).pathname === '/admin', `new admin signs in: ${new URL(fresh.page.url()).pathname}`);
  const again = await open(oldEmail, oldPw); out(new URL(again.page.url()).pathname === '/teacher', `former admin signs in: ${new URL(again.page.url()).pathname}`);
  for (const x of [o, fresh, again]) if (x.errs.length) out(false, 'console: ' + x.errs.slice(0, 2).join(' | '));
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
