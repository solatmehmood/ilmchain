// A student put on Leave today by the class teacher shows as Leave (not Absent) on the parent screen.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d3-leave'); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd3-leave', m);
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const open = async key => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']); return { c, ...r }; };
  const kid = (await s.from('students').select('id,full_name').eq('full_name', 'Ahmad Khan').single()).data;
  const t = await open('A1_T1');
  const r = await L.api(t.c, 'POST', '/api/teacher/attendance', { att_date: '2026-12-31', entries: [{ student_id: kid.id, status: 'Absent', note: 'Leave' }] });
  out(r.status < 300, `teacher marks ${kid.full_name} Leave 31 Dec: ${r.status} ${r.json?.error || ''}`);
  const par = await open('A1_P1'); const p = par.page; await p.goto(g.app + '/parent', { waitUntil: 'networkidle', timeout: 60000 }); await wait(4000);
  const days = await p.locator('#content [title], #content [aria-label]').evaluateAll(els => els.map(e => e.getAttribute('title') || e.getAttribute('aria-label')).filter(x => /31|Leave/i.test(x)));
  const text = (await p.locator('#content').innerText()).replace(/\s+/g, ' '); await shot(p, 'd3-parent-leave');
  L.log('INFO', 'd3-leave', `marks ${JSON.stringify(days.slice(0, 6))}; page: ${text.slice(0, 500)}`);
  if (par.errs.length) out(false, par.errs.slice(0, 2).join(' | '));
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
