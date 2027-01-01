// Staging check of the 2027-01-01 fixes: meeting scope (School A), paid due date (School C, put back), parent read timeout.
const { L, logins, wait } = require('./common.cjs'); const g = L.guard('d6-fixes'); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd6-fixes', m);
(async () => {
  const b = await L.launch(), s = L.serviceClient(), u = logins();
  const open = async (path, email, pw) => { const c = await L.newContext(b); const r = await L.uiLogin(c, path, email, pw); return { c, ...r }; };
  const A = k => open('/crescent-model/login', u[k + '_EMAIL'], u[k + '_PW']);
  // Deployed yet: a teacher with no class must get no class meetings.
  const t4 = await A('A1_T4'); const get = async c => (await L.api(c, 'GET', '/api/admin/ptms')).json.ptms;
  let list; for (let i = 0; i < 40; i++) { list = await get(t4.c); if (list.every(p => p.cls === 'All classes' || p.mine)) break; await wait(30000); }
  out(list.every(p => p.cls === 'All classes' || p.mine), `teacher without a class is sent ${list.length} meetings of other classes or none`);
  const ad = await A('A_ADMIN1'), t1 = await A('A1_T1'); const all = await get(ad.c); const mine = await get(t1.c);
  out(mine.length > 0 && mine.every(p => p.cls === 'All classes' || p.mine || p.cls === 'Class One-A'), `class teacher is sent ${mine.length} of ${all.length}: ${mine.map(p => p.id + ' ' + p.cls)}`);
  const put = await L.api(t1.c, 'PUT', '/api/admin/ptms', { ptms: mine }); const after = await get(ad.c);
  out(put.status === 200 && after.length === all.length, `teacher saves own list: ${put.status}; campus meetings ${all.length} then ${after.length}`);
  // Paid due date.
  const was = (await s.from('schools').select('id,status,next_invoice_date,trial_ends_at').eq('slug', 'riverside-academy').single()).data;
  const sa = await open('/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  try {
    for (const status of ['Trial', 'Active']) await L.api(sa.c, 'PATCH', `/api/super-admin/schools/${was.id}`, { status });
    const x = (await s.from('schools').select('status,next_invoice_date').eq('id', was.id).single()).data;
    out(x.status === 'Active' && x.next_invoice_date === was.next_invoice_date, `Trial then Active: due ${was.next_invoice_date} then ${x.next_invoice_date}`);
  } finally { await s.from('schools').update({ status: was.status, next_invoice_date: was.next_invoice_date, trial_ends_at: was.trial_ends_at }).eq('id', was.id); }
  // Hung parent read.
  const p = (await A('A1_P1')).page; await p.route('**/api/parent/children**', () => {}); await p.goto(g.app + '/parent/online'); const t0 = Date.now();
  await p.getByRole('button', { name: 'Try Again' }).waitFor({ timeout: 60000 }); out(true, `parent read that never answers: Try Again after ${Math.round((Date.now() - t0) / 1000)}s`);
  await p.unroute('**/api/parent/children**'); await p.getByRole('button', { name: 'Try Again' }).click(); await wait(10000);
  out(/Online Classes/.test(await p.locator('#content').innerText()), 'Try Again loads the page');
  await b.close(); process.exit(0);
})().catch(e => { console.log('ERR', e.message.slice(0, 300)); process.exit(1); });
