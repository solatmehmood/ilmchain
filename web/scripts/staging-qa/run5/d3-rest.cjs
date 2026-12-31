// Room clash (One-B borrows One-A's room for this check only), School B second-class paper, School Owner reply to a complaint.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d3-rest'); const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
const DATE = '2027-01-12'; const REPLY = 'The driver’s new start time has been confirmed with the transport office. Please tell us if the van is late again.';
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const open = async (key, slug) => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(c, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { c, ...r }; };
  const paper = (cls, subject, time) => ({ class_name: cls, subject, title: `Mid-Term ${subject} ${cls}`, test_date: DATE, total_marks: 75, test_type: 'Mid-Term Exam', start_time: time, duration_min: 90, topics: 'Units 1 to 5 as covered in class' });

  const a = await open('A_ADMIN1', 'crescent-model');
  const me = (await s.from('profiles').select('school_id,campus_id').eq('email', u.A_ADMIN1_EMAIL).single()).data;
  const sec = (await s.from('classes_sections').select('id,room').eq('school_id', me.school_id).eq('campus_id', me.campus_id).eq('grade', 'Class One').eq('section', 'B').single()).data;
  const count = async () => (await s.from('tests').select('id').eq('school_id', me.school_id).eq('test_date', DATE)).data.length;
  try {
    await s.from('classes_sections').update({ room: 'Room 1' }).eq('id', sec.id);
    const before = await count(); const r = await L.api(a.c, 'POST', '/api/admin/tests', paper('Class One-B', 'Mathematics', '10:00'));
    out(r.status === 409 && /Room/i.test(r.json?.error || '') && (await count()) === before, 'd3-room-clash', `${r.status} ${r.json?.error || ''}`);
  } finally {
    await s.from('classes_sections').update({ room: sec.room }).eq('id', sec.id);
    L.log('INFO', 'd3-room-clash', `One-B room back to ${(await s.from('classes_sections').select('room').eq('id', sec.id).single()).data.room}`);
  }

  const bAdmin = await open('B_ADMIN1', 'margalla-heights');
  const r = await L.api(bAdmin.c, 'POST', '/api/admin/tests', paper('Class Four-A', 'English', '08:30'));
  out(r.status === 201, 'd3-paper-second-class', `School B Class Four-A English 08:30: ${r.status} ${r.json?.error || ''}`);

  const o = await open('A_OWNER', 'crescent-model'); const p = o.page;
  await p.goto(g.app + '/owner/complaints', { waitUntil: 'networkidle', timeout: 60000 }); await wait(4000);
  await p.getByText('School van arrives late').first().click(); await wait(1500);
  const d = p.locator('.drawer.open').last(); await d.locator('textarea').fill(REPLY);
  const res = p.waitForResponse(x => x.url().includes('/api/executive/issues') && x.request().method() === 'PATCH', { timeout: 30000 });
  await d.getByRole('button', { name: /Save|Send|Reply|Update/i }).last().click(); const x = await res; await wait(2000); await shot(p, 'd3-owner-reply');
  const row = (await s.from('issues').select('status,official_response,responded_by_role').eq('school_id', me.school_id).eq('subject', 'School van arrives late').single()).data;
  out(x.status() === 200 && row.official_response === REPLY && row.responded_by_role === 'School Owner', 'd3-owner-reply', `${x.status()} status ${row.status}, by ${row.responded_by_role}`);
  const par = await open('A1_P1', 'crescent-model'); await par.page.goto(g.app + '/parent/complaints', { waitUntil: 'networkidle' }); await wait(4000);
  await par.page.getByText('School van arrives late').first().click(); await wait(1500); const t = await par.page.locator('body').innerText(); await shot(par.page, 'd3-parent-owner-reply');
  out(t.includes(REPLY), 'd3-owner-reply', `parent sees the Owner reply ${t.includes(REPLY)}`);
  for (const q of [a, bAdmin, o, par]) if (q.errs.length) out(false, 'd3-rest-console', q.errs.slice(0, 2).join(' | '));
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
