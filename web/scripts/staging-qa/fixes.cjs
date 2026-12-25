// The d85ffdb fixes, on a throwaway school from setup-throwaway.cjs: STG_SLUG=stg-run-<tag> node fixes.cjs
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('fixes');
const SLUG = process.env.STG_SLUG; if (!/^stg-run-/.test(SLUG || '')) { console.error('STG_SLUG=stg-run-<tag> required'); process.exit(1); }
(async () => {
  const S = L.serviceClient(), br = await L.launch(), out = [];
  const check = (n, ok, info = '') => { out.push({ n, ok: !!ok, info }); console.log(ok ? 'PASS' : 'FAIL', n, String(info).slice(0, 180)); };
  const step = async (n, fn) => { try { await fn(); } catch (e) { check(n + ' (crashed)', false, e.message.split('\n')[0]); } };
  const sess = async tag => { const u = U.get(SLUG + '-' + tag); const c = await L.newContext(br, { viewport: { width: 1280, height: 800 } }); const r = await L.uiLogin(c, `/${SLUG}/login`, u.email, u.pw); return { c, p: r.page, errs: r.errs, u }; };
  const call = async (c, m, p, d) => { const r = await c.request.fetch(g.app + p, { method: m, headers: d ? { 'Content-Type': 'application/json' } : undefined, data: d ? JSON.stringify(d) : undefined, timeout: 90000 }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = {}; } return { s: r.status(), j, t: t.slice(0, 160) }; };
  const school = (await S.from('schools').select('id').eq('slug', SLUG).single()).data.id;
  const ad = await sess('admin1'); const sec = 'F' + Date.now().toString(36).slice(-3).toUpperCase(), L1 = 'Class Nine-' + sec, L2 = 'Class Ten-' + sec; let cls1, stu;
  const patch = (c, o) => call(c, 'PATCH', '/api/admin/students', { id: stu.id, full_name: stu.full_name, class_name: L1, guardian_name: 'G', guardian_phone: '+92 300 1234567', ...o });
  const openDrawer = async name => { await ad.p.goto(g.app + '/admin/students', { waitUntil: 'networkidle' }); await ad.p.waitForTimeout(3000); await ad.p.locator('input[placeholder*="Search"]').first().fill(name); await ad.p.waitForTimeout(1000); await ad.p.getByText(name).first().click(); await ad.p.waitForTimeout(1200); await ad.p.getByRole('button', { name: 'Edit details' }).click(); await ad.p.waitForTimeout(1500); };
  await step('capacity', async () => {
    cls1 = (await call(ad.c, 'POST', '/api/admin/classes', { grade: 'Class Nine', section: sec, capacity: 1, tuition_pkr: 10000 })).j.classSection; await call(ad.c, 'POST', '/api/admin/classes', { grade: 'Class Ten', section: sec, capacity: 5, tuition_pkr: 10000 });
    const a = await call(ad.c, 'POST', '/api/admin/students', { full_name: 'QA Edit ' + sec, class_name: L1, guardian_name: 'G', guardian_phone: '+92 300 1234567', gen_challan: false }); stu = a.j.student; check('admit', a.s === 201, a.s);
    const f = await call(ad.c, 'POST', '/api/admin/students', { full_name: 'QA Over ' + sec, class_name: L1, guardian_name: 'G', gen_challan: false }); check('full section refuses admission', f.s === 409, f.s + f.t);
    const i = await call(ad.c, 'POST', '/api/admin/students/import', { rows: [{ full_name: 'QA Imp ' + sec, class_name: L1, guardian_name: 'G' }] }); const n = (await S.from('students').select('id', { count: 'exact', head: true }).eq('school_id', school).eq('class_name', L1)).count; check('full section refuses import', n === 1, `${n}; ${i.s} ${i.t}`);
    const d = await call(ad.c, 'DELETE', '/api/admin/classes?id=' + cls1.id); check('section with students not deleted', d.s === 409, d.s + d.t);
  });
  await step('drawer edit', async () => {
    await openDrawer('QA Edit ' + sec); const form = ad.p.locator('#stu-form'); check('form prefilled', (await form.locator('input[name=name]').inputValue()) === 'QA Edit ' + sec); await ad.p.screenshot({ path: path.join(L.OUT, 'shots', 'fix-edit-student.png') });
    await form.locator('input[name=name]').fill('QA Edited ' + sec); await ad.p.getByRole('button', { name: 'Save Changes', exact: false }).click(); await ad.p.waitForTimeout(3500);
    const row = (await S.from('students').select('full_name,class_name').eq('id', stu.id).single()).data; check('name saved from the drawer', row.full_name === 'QA Edited ' + sec && row.class_name === L1, JSON.stringify(row)); stu.full_name = row.full_name;
  });
  await step('edit rules', async () => {
    const over = await patch(ad.c, { concession_type: 'Custom', concession_value: 100, concession_unit: 'pct', concession_note: 'x' }); check('edit obeys discount cap', over.s === 400 && /cap/.test(over.t), over.s + over.t);
    const unk = await patch(ad.c, { class_name: 'Class Zero-Z' }); check('unknown section refused', unk.s >= 400 && unk.s < 500, unk.s + unk.t);
    for (const k of ['acct1', 'teacher1']) { const x = await sess(k); check(k + ' cannot edit a student', (await patch(x.c, {})).s === 403); await x.c.close(); }
    const o = await L.newContext(br); const u = U.get('roshan-admin1'); await L.uiLogin(o, '/roshan/login', u.email, u.pw); const ox = await patch(o, {}); check('other school admin cannot edit', ox.s === 404, ox.s + ox.t); await o.close();
    const mv = await patch(ad.c, { class_name: L2 }); check('move to another section', mv.s === 200, mv.s + mv.t);
    const del = await call(ad.c, 'DELETE', '/api/admin/classes?id=' + cls1.id); check('empty section deletes', del.s === 200, del.s + del.t);
  });
  await step('removed section + fixed PKR', async () => {
    await S.from('students').update({ class_name: 'Class Gone-' + sec, class_id: null, concession_type: 'Custom', concession_unit: 'pkr', concession_value: 200, concession_note: 'x' }).eq('id', stu.id);
    await openDrawer(stu.full_name); await ad.p.locator('#stu-form input[name=name]').fill('QA Pkr ' + sec); await ad.p.getByRole('button', { name: 'Save Changes', exact: false }).click(); await ad.p.waitForTimeout(3500);
    const row = (await S.from('students').select('full_name,concession_value,concession_unit').eq('id', stu.id).single()).data; check('PKR discount student saves, value kept', row.full_name === 'QA Pkr ' + sec && row.concession_unit === 'pkr' && Number(row.concession_value) === 200, JSON.stringify(row));
    stu.full_name = 'QA Pkr ' + sec; const mv = await patch(ad.c, { class_name: L2, concession_type: 'Custom', concession_unit: 'pkr', concession_value: 200, concession_note: 'x' }); check('student of a removed section can be moved', mv.s === 200, mv.s + mv.t);
  });
  await step('sessions', async () => {
    const tag = 'fixpw-' + Date.now().toString(36), email = `${SLUG}-${tag}@example.com`, p0 = 'Stg' + tag + '#7', p1 = 'Stn' + tag + '#8';
    const campus = (await S.from('campuses').select('id').eq('school_id', school).single()).data.id;
    const u = (await S.auth.admin.createUser({ email, password: p0, email_confirm: true, app_metadata: { role: 'accountant', school_id: school, campus_id: campus } })).data.user;
    const row = { school_id: school, campus_id: campus, role: 'accountant', full_name: 'QA Session', email, must_change_password: false, is_active: true }; await S.from('profiles').upsert({ id: u.id, ...row }); await S.from('profiles').update(row).eq('id', u.id);
    const open = async () => { const c = await L.newContext(br); await L.uiLogin(c, `/${SLUG}/login`, email, p0); return c; }; const a = await open(), b = await open(); const read = c => call(c, 'GET', '/api/accountant/challans');
    check('both sessions read', (await read(a)).s === 200 && (await read(b)).s === 200);
    const ch = await call(a, 'POST', '/api/auth/password', { currentPassword: p0, newPassword: p1 }); check('change password', ch.s === 200, ch.s + ch.t);
    await new Promise(z => setTimeout(z, 9000)); check('this session still works', (await read(a)).s === 200); const late = await read(b); check('other session refused', late.s === 401, late.s);
    const jar = await a.cookies(); await call(a, 'POST', '/api/auth/signout', {}); const re = await L.newContext(br); await re.addCookies(jar); await new Promise(z => setTimeout(z, 9000)); check('replayed cookie refused', (await read(re)).s === 401);
    await S.from('profiles').update({ is_active: false }).eq('id', u.id);
  });
  for (const [n, at, tag, url, re] of [['January labels', '2027-01-15T10:00:00+05:00', 'acct1', '/accountant/collections', /Collected in January[\s\S]*Outstanding \(Jan\)/i], ['week after session end', '2027-04-05T10:00:00+05:00', 'admin1', '/admin', /Week (\d+) of \1\b/], ['week before session start', '2026-02-10T10:00:00+05:00', 'admin1', '/admin', /Week 1 of \d+/]])
    await step(n, async () => { const x = await sess(tag); await x.p.clock.setFixedTime(new Date(at)); await x.p.goto(g.app + url, { waitUntil: 'networkidle' }); await x.p.waitForTimeout(4000); const t = await x.p.locator('#content').innerText(); check(n, re.test(t), (t.match(/Week -?\d+ of \d+|Collected in \w+|Outstanding \(\w+\)/gi) || []).join()); await x.c.close(); });
  await step('teacher loading', async () => { const x = await sess('teacher1'); await x.c.route('**/api/**', r => (/ui-state|auth|academic|notices/.test(r.request().url()) ? r.fallback() : null)); await x.p.goto(g.app + '/teacher', { waitUntil: 'commit' }); await x.p.waitForTimeout(9000); const t = (await x.p.locator('#content').innerText()).replace(/\s+/g, ' '); check('teacher shows only loading', /Loading/.test(t) && !/0 Classes|All caught up|0 students/i.test(t), t.slice(0, 120)); });
  check('no page errors (admin)', !ad.errs.filter(e => e.startsWith('PAGEERR')).length, ad.errs.join().slice(0, 150));
  fs.writeFileSync(path.join(L.OUT, 'logs', 'fixes.json'), JSON.stringify({ sec, out }, null, 1)); console.log(`checks ${out.length}, failed ${out.filter(x => !x.ok).length}`); await br.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
