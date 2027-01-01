// School C (Riverside) only, owner-approved 2027-01-01: every student Repeat, Confirm Promotion, Start New Year (permanent).
const { L, wait, shot } = require('./common.cjs'); const g = L.guard('d6-year'); const fs = require('fs'); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd6-year', m);
const { logins } = require('./common.cjs');
(async () => {
  const s = L.serviceClient(), u = logins(); const school = (await s.from('schools').select('id').eq('slug', 'riverside-academy').single()).data.id;
  const q = async t => { if (t === 'promotion_items') { const ids = (await q('promotion_batches')).map(x => x.id); const r = await s.from(t).select('*').in('batch_id', ids); if (r.error) throw r.error; return r.data; } const r = await s.from(t).select('*').eq('school_id', school); if (r.error) throw new Error(t + ' ' + r.error.message); return r.data; };
  const snap = {}; for (const t of ['students', 'classes_sections', 'academic_sessions', 'promotion_batches', 'promotion_items', 'campuses']) snap[t] = await q(t);
  fs.writeFileSync(process.argv[2] + '/school-c-before-new-year.json', JSON.stringify(snap));
  const ses = snap.academic_sessions.find(x => x.is_default); const active = snap.students.filter(x => x.is_active); const alumni = snap.students.filter(x => ['passed_out', 'left'].includes(x.status)).length;
  console.log('before', ses.name, ses.start_date, ses.end_date, 'active', active.length, 'alumni', alumni, 'campuses', snap.campuses.length);
  const b = await L.launch(); const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const { page: p, errs } = await L.uiLogin(c, '/riverside-academy/login', u.C_ADMIN1_EMAIL, u.C_ADMIN1_PW);
  const post = async body => { const r = await L.api(c, 'POST', '/api/promotion', body); console.log(body.action, r.status, r.json?.error || ''); return r.status < 300; };
  const items = active.map(x => ({ student_id: x.id, action: 'repeat', to_class: null }));
  if (!await post({ action: 'save', items })) process.exit(1);
  const saved = (await q('promotion_items')).filter(i => active.some(a => a.id === i.student_id));
  const allRepeat = saved.length === active.length && saved.every(i => i.action === 'repeat');
  out(allRepeat, `plan read back: ${saved.length} of ${active.length}, actions ${[...new Set(saved.map(i => i.action))]}`); if (!allRepeat) process.exit(1);
  if (!await post({ action: 'submit', items })) process.exit(1);
  const y = +ses.start_date.slice(0, 4) + 1, name = `${y}–${String(y + 1).slice(2)}`;
  out(await post({ action: 'start_year', name, start_date: `${y}-04-01`, end_date: `${y + 1}-03-31` }), `start ${name}`);
  const now = await q('students'), nses = (await q('academic_sessions')).find(x => x.is_default); const cls = await q('classes_sections');
  const act = now.filter(x => x.is_active); const al = now.filter(x => ['passed_out', 'left'].includes(x.status)).length;
  out(nses.name === name && act.length === active.length && act.every(x => x.session_id === nses.id && x.class_name === active.find(a => a.id === x.id).class_name && cls.some(k => k.id === x.class_id && k.session_id === nses.id)) && al === alumni, `current ${nses.name}; active ${act.length}, same classes, alumni ${al}`);
  for (const r of ['/admin', '/admin/students', '/admin/setup', '/admin/promotion', '/admin/alumni', '/admin/attendance']) { await p.goto(g.app + r, { waitUntil: 'networkidle', timeout: 60000 }); await wait(4000); const t = (await p.locator('#content').innerText()).replace(/\s+/g, ' '); await shot(p, 'd6-year' + r.replace(/\//g, '-')); out(t.length > 40 && !/Could Not Load|undefined|NaN/.test(t), `${r}: ${t.slice(0, 150)}`); }
  for (const [k, path] of [['C1_T1', '/teacher/students'], ['C1_P1', '/parent']]) { if (!u[k + '_EMAIL']) { console.log('no login', k); continue; } const c2 = await L.newContext(b); const r = await L.uiLogin(c2, '/riverside-academy/login', u[k + '_EMAIL'], u[k + '_PW']); await r.page.goto(g.app + path, { waitUntil: 'networkidle', timeout: 60000 }); await wait(5000); const t = (await r.page.locator('#content').innerText()).replace(/\s+/g, ' '); out(!/Could Not Load|undefined|NaN/.test(t), `${k} ${path}: ${t.slice(0, 220)}`); }
  console.log('console errors', [...new Set(errs)].slice(0, 5)); await b.close(); process.exit(0);
})().catch(e => { console.log('ERR', e.message.slice(0, 300)); process.exit(1); });
