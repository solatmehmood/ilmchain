// Promotion and Start New Year on the throwaway school stg-cap-growth ONLY (starting a year cannot be undone).
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('promo');
const headers = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '', 'Content-Type': 'application/json' };
const SLUG = process.env.STG_SLUG || 'stg-cap-growth';
(async () => {
  const S = L.serviceClient(), br = await L.launch(), out = []; const check = (n, ok, info = '') => { out.push({ n, ok: !!ok, info }); console.log(ok ? 'PASS' : 'FAIL', n, String(info).slice(0, 200)); };
  const school = (await S.from('schools').select('id').eq('slug', SLUG).single()).data.id;
  const c = await L.newContext(br); const u = U.get(SLUG + '-admin1'); await L.uiLogin(c, `/${SLUG}/login`, u.email, u.pw);
  const call = async (m, p, data) => { const r = await c.request.fetch(g.app + p, { method: m, headers, data: data ? JSON.stringify(data) : undefined, timeout: 90000 }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = {}; } return { s: r.status(), j, t }; };
  const count = async t => (await S.from(t).select('id', { count: 'exact', head: true }).eq('school_id', school)).count;
  await call('POST', '/api/admin/classes', { grade: 'Class Two', section: 'A' }); await call('POST', '/api/admin/classes', { grade: 'Class Nine', section: 'C5' }); // promotion target, and the section an earlier flow run deleted; 409 if present
  let d = (await call('GET', '/api/promotion')).j; const names = (d.classes || []).map(x => x.name); const st = d.students || [];
  console.log('session', JSON.stringify(d.session), 'students', st.length, 'classes', names.join(), 'batches', JSON.stringify(d.batches).slice(0, 200));
  const before = { ch: await count('fee_challans'), pay: await count('fee_payments'), st: await count('students') };
  const bad = await call('POST', '/api/promotion', { action: 'start_year', name: '2027–28', start_date: '2027-04-01', end_date: '2028-03-31' }); check('new year refused before the plan is confirmed', bad.s >= 400 && bad.s < 500, bad.s + ' ' + bad.t);
  const one = st.find(s => (s.class_name || s.className) === 'Class One-A'); const rest = st.filter(s => s !== one);
  const items = st.map(s => s === one ? { student_id: s.id, action: 'promote', to_class: 'Class Two-A' } : s === rest[0] ? { student_id: s.id, action: 'pass_out' } : s === rest[1] ? { student_id: s.id, action: 'left' } : { student_id: s.id, action: 'repeat', to_class: s.class_name || s.className });
  const miss = await call('POST', '/api/promotion', { action: 'save', items: [{ student_id: one.id, action: 'promote' }] }); check('promote without a target class refused', miss.s === 400, miss.s + ' ' + miss.t);
  const sv = await call('POST', '/api/promotion', { action: 'save', items }); check('save draft', sv.s === 200, sv.s + ' ' + sv.t);
  const sub = await call('POST', '/api/promotion', { action: 'submit', items }); check('confirm plan', sub.s === 200, sub.s + ' ' + sub.t);
  const sy = await call('POST', '/api/promotion', { action: 'start_year', name: '2027–28', start_date: '2027-04-01', end_date: '2028-03-31' }); check('start new year', sy.s === 200, sy.s + ' ' + sy.t);
  d = (await call('GET', '/api/promotion')).j; check('session is now 2027', String(d.session?.start_date || d.session?.startDate || '').startsWith('2027'), JSON.stringify(d.session));
  const rows = (await S.from('students').select('id,class_name,status').eq('school_id', school)).data; const by = id => rows.find(r => r.id === id);
  check('promoted student is in Class Two-A', by(one.id).class_name === 'Class Two-A', JSON.stringify(by(one.id)));
  check('passed-out and left students are not active', by(rest[0].id).status !== 'active' && by(rest[1].id).status !== 'active', JSON.stringify([by(rest[0].id).status, by(rest[1].id).status]));
  const al = await call('GET', '/api/alumni'); check('alumni list shows both', al.t.includes(rest[0].id) && al.t.includes(rest[1].id), al.s + ' ' + al.t.slice(0, 120));
  const after = { ch: await count('fee_challans'), pay: await count('fee_payments'), st: await count('students') }; check('challans, payments and students kept', JSON.stringify(before) === JSON.stringify(after), JSON.stringify(before) + ' ' + JSON.stringify(after));
  const again = await call('POST', '/api/promotion', { action: 'start_year', name: '2027–28', start_date: '2027-04-01', end_date: '2028-03-31' }); check('new year cannot be started twice', again.s >= 400, again.s + ' ' + again.t);
  const p = c.pages()[0] || await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 100)));
  for (const u of ['/admin', '/admin/students', '/admin/alumni', '/admin/setup']) { await p.goto(g.app + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(3000); await p.screenshot({ path: path.join(L.OUT, 'shots', 'year' + u.replace(/\//g, '-') + '.png') }); }
  check('pages load after the new year', !errs.length, errs.join());
  fs.writeFileSync(path.join(L.OUT, 'logs', 'promo.json'), JSON.stringify({ out }, null, 1)); console.log(`checks ${out.length}, failed ${out.filter(x => !x.ok).length}`); await br.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
