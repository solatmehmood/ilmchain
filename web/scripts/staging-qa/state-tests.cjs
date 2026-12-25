// Billing states, locked writes, soft delete/restore and parallel money writes on the throwaway school stg-run-1224. No e-mail addresses are given.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('state-tests');
const SLUG = 'stg-run-1224'; const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10), day = n => new Date(Date.parse(today) + n * 864e5).toISOString().slice(0, 10);
const H = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '' };
const out = []; const check = (n, ok, info = '') => { out.push({ n, ok: !!ok, info: String(info).slice(0, 600) }); console.log(ok ? 'PASS' : 'FAIL', n, String(info).slice(0, 260)); };
const WRITES = {
  owner: ['POST executive/campuses', 'PATCH executive/campuses', 'PATCH executive/accountant-pay', 'POST executive/accountant-pay', 'PATCH executive/issues', 'POST executive/notices', 'POST executive/staff', 'PATCH executive/staff', 'DELETE executive/staff', 'POST executive/expenses'],
  admin1: ['POST admin/classes', 'PATCH admin/classes', 'DELETE admin/classes', 'POST admin/students', 'PATCH admin/students', 'POST admin/students/import', 'PUT admin/subjects', 'POST admin/timetable', 'DELETE admin/timetable', 'PATCH admin/branding', 'PATCH admin/session', 'PUT admin/ptms', 'POST admin/staff-attendance', 'POST admin/tests', 'PATCH admin/tests', 'DELETE admin/tests', 'POST admin/syllabus', 'DELETE admin/syllabus', 'PATCH admin/discount-rules', 'POST admin/expenses-assets', 'DELETE admin/expenses-assets', 'POST admin/families', 'POST admin/class-subjects', 'DELETE admin/class-subjects', 'PATCH admin/whatsapp-config', 'POST promotion', 'POST notify', 'POST storage/upload'],
  acct1: ['POST accountant/payments', 'POST accountant/activities', 'DELETE accountant/activities', 'POST accountant/challans', 'PATCH accountant/challans', 'POST accountant/payroll', 'PATCH accountant/payroll', 'PATCH accountant/payroll/salaries', 'POST accountant/payments/proof', 'DELETE accountant/payments/proof'],
  teacher1: ['POST teacher/attendance', 'POST teacher/exam-marks', 'POST teacher/tests', 'PATCH teacher/tests', 'DELETE teacher/tests', 'POST teacher/diary', 'DELETE teacher/diary', 'POST teacher/syllabus-progress', 'DELETE teacher/syllabus-progress', 'POST teacher/online-classes', 'PATCH teacher/online-classes'],
};
const READS = { owner: 'executive/overview', admin1: 'admin/classes', acct1: 'accountant/challans', teacher1: 'teacher/diary' };
(async () => {
  const S = L.serviceClient(); const br = await L.launch();
  const school = (await S.from('schools').select('*').eq('slug', SLUG).single()).data;
  const keep = { status: school.status, lockout_mode: school.lockout_mode, trial_ends_at: school.trial_ends_at };
  const mails = async () => (await S.from('notification_logs').select('*', { count: 'exact', head: true })).count; const m0 = await mails(); console.log('notification_logs', m0);
  const login = async (p, u) => { const c = await L.newContext(br); await L.uiLogin(c, p, u.email, u.pw); return c; };
  const sa = await login('/login', { email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD });
  const c = {}; for (const k of Object.keys(WRITES)) c[k] = await login(`/${SLUG}/login`, U.get(`${SLUG}-${k}`));
  const call = async (ctx, m, p, data) => { const r = await ctx.request.fetch(g.app + '/api/' + p, { method: m, headers: { ...H, ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}) }, data, maxRedirects: 0, timeout: 90000 }); const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch {} return { s: r.status(), j, t: t.slice(0, 200) }; };
  const patch = p => call(sa, 'PATCH', 'super-admin/schools/' + school.id, p);
  const writes = async () => { const o = {}; for (const [k, list] of Object.entries(WRITES)) for (const x of list) { const [m, p] = x.split(' '); o[`${k} ${x}`] = (await call(c[k], m, p, {})).s; } return o; };
  const reads = async () => { const o = {}; for (const [k, p] of Object.entries(READS)) o[k] = (await call(c[k], 'GET', p)).s; return o; };
  const all = (o, fn) => Object.entries(o).filter(([, v]) => !fn(v)).map(([k, v]) => `${k}=${v}`);
  try {
    // ---- states
    await patch({ status: 'Active' }); await sleep(11000);
    const base = await writes(); delete base['owner POST executive/expenses']; const blocked = all(base, s => s !== 403 && s < 500); check('baseline: no write route refuses its own role or errors', !blocked.length, blocked.join('; '));
    for (const [name, p, locked] of [['grace', { status: 'Grace' }, false], ['locked-blur', { status: 'Locked', lockout_mode: 'blur' }, true], ['locked-signout', { status: 'Locked', lockout_mode: 'force_signout' }, true], ['active-again', { status: 'Active', lockout_mode: 'blur' }, false], ['trial-yesterday', { status: 'Trial', trial_ends_at: day(-1) }, true], ['trial-today', { status: 'Trial', trial_ends_at: today }, false], ['trial-tomorrow', { status: 'Trial', trial_ends_at: day(1) }, false], ['trial-null', { status: 'Trial', trial_ends_at: null }, false], ['active-old-trial', { status: 'Active', trial_ends_at: day(-30) }, false]]) {
      const pr = await patch(p); await sleep(11000); const r = await reads(); check(`${name}: patch saved`, pr.s === 200, pr.s + ' ' + pr.t);
      if (name === 'locked-blur') { check('locked-blur: reads allowed for every role', !all(r, s => s === 200).length, JSON.stringify(r)); const w = await writes(); const open = all(w, s => s === 403); check(`locked-blur: all ${Object.keys(w).length} write routes refused`, !open.length, open.join('; ')); }
      else if (locked) { check(`${name}: reads refused`, !all(r, s => s === 403 || s === 401).length, JSON.stringify(r)); const w = await writes(); const open = all(w, s => s === 403 || s === 401); check(`${name}: all write routes refused`, !open.length, open.join('; ')); }
      else { check(`${name}: reads allowed`, !all(r, s => s === 200).length, JSON.stringify(r)); const w = await call(c.admin1, 'POST', 'admin/classes', {}); check(`${name}: writes reach validation`, w.s === 400, w.s + ' ' + w.t); }
    }
    // ---- soft delete and restore
    await patch({ status: 'Active' });
    const count = async () => (await S.from('students').select('id', { count: 'exact', head: true }).eq('school_id', school.id)).count; const n0 = await count();
    const wrong = await call(sa, 'DELETE', 'super-admin/schools/' + school.id, { confirmName: 'nope' }); check('delete with wrong name refused', wrong.s === 400, wrong.s);
    const early = await call(sa, 'DELETE', `super-admin/schools/${school.id}?permanent=true`, { confirmName: school.name }); check('permanent delete of a live school refused', early.s === 400, early.s + ' ' + early.t);
    const del = await call(sa, 'DELETE', 'super-admin/schools/' + school.id, { confirmName: school.name, reason: 'QA-STG soft delete test' }); check('soft delete', del.s === 200, del.s + ' ' + del.t); await sleep(11000);
    const r = await reads(); check('deleted: reads refused for every role', !all(r, s => s === 403 || s === 401).length, JSON.stringify(r));
    const w = await writes(); const open = all(w, s => s === 403 || s === 401); check('deleted: all write routes refused', !open.length, open.join('; '));
    const list = await call(sa, 'GET', 'super-admin/schools?deleted=true'); const d = (list.j.schools || []).find(x => x.id === school.id); check('Deleted list has the school with its reason', d && JSON.stringify(d).includes('QA-STG soft delete test'), String(JSON.stringify(d)).slice(0, 250));
    const back = await call(sa, 'POST', 'super-admin/schools/' + school.id, { action: 'restore' }); check('restore', back.s === 200, back.s + ' ' + back.t); await sleep(11000);
    const r2 = await reads(); check('restored: every role reads again', !all(r2, s => s === 200).length, JSON.stringify(r2)); check('restored: student count unchanged', (await count()) === n0, `${n0}`);
    // ---- billing rules validation (invalid values only: nothing is saved)
    const rules0 = JSON.stringify((await call(sa, 'GET', 'super-admin/billing-rules')).j.rules);
    const bad = []; for (const x of [{ graceDays: 0 }, { graceDays: 31 }, { graceDays: 1.5 }, { trialDays: 91 }, { trialDays: 0 }, { defaultLockoutMode: 'x' }, { autoLock: 'yes' }, { senderEmail: 'no' }]) { const q = await call(sa, 'PATCH', 'super-admin/billing-rules', { rules: { graceDays: 7, defaultLockoutMode: 'blur', ...x } }); if (q.s !== 400) bad.push(JSON.stringify(x) + '=' + q.s); }
    check('billing rules: 8 invalid values refused', !bad.length, bad.join(' ')); check('billing rules unchanged', JSON.stringify((await call(sa, 'GET', 'super-admin/billing-rules')).j.rules) === rules0, rules0.slice(0, 120));
    // ---- parallel money writes
    const tag = 'QASTG' + Date.now().toString(36).slice(-4).toUpperCase(); const sec = tag.slice(-2);
    const cl = await call(c.admin1, 'POST', 'admin/classes', { grade: 'Class Nine', section: sec, capacity: 40, tuition_pkr: 10000, activity_pkr: 0, computer_pkr: 0 }); const cls = `Class Nine-${sec}`; check('parallel: class', cl.s === 201, cl.s + ' ' + cl.t);
    const imp = await call(c.admin1, 'POST', 'admin/students/import', { rows: Array.from({ length: 21 }, (_, i) => ({ full_name: `${tag} Pay ${i}`, class_name: cls, guardian_name: 'QA-STG Guardian' })) }); check('parallel: 21 students', imp.s < 300, imp.s + ' ' + imp.t);
    const gens = await Promise.all(Array.from({ length: 5 }, () => call(c.acct1, 'POST', 'accountant/challans', { billing_month: '2026-12', due_date: day(5), class_name: cls })));
    const ch = (await S.from('fee_challans').select('*, students!inner(full_name)').eq('school_id', school.id).like('students.full_name', tag + '%')).data || [];
    check('5 parallel generations: one challan per student', ch.length === 21 && new Set(ch.map(x => x.student_id)).size === 21, `rows ${ch.length}; statuses ${gens.map(x => x.s)}`);
    check('challan numbers unique', new Set(ch.map(x => x.challan_no)).size === ch.length, '');
    const net = x => x.tuition_pkr + x.activity_pkr + x.computer_pkr + x.fine_pkr - x.discount_amount_pkr; const pay = x => call(c.acct1, 'POST', 'accountant/payments', { challan_id: x.id, amount_pkr: net(x), method: 'Cash', paid_date: today });
    const five = await Promise.all(Array.from({ length: 5 }, () => pay(ch[0]))); const row = (await S.from('fee_challans').select('paid_pkr').eq('id', ch[0].id).single()).data;
    check('5 parallel payments on one challan: 1 accepted, not over-paid', five.filter(x => x.s < 300).length === 1 && Number(row.paid_pkr) === net(ch[0]), `${five.map(x => x.s)} paid ${row.paid_pkr} net ${net(ch[0])}`);
    const many = await Promise.all(ch.slice(1, 21).map(pay)); const pays = (await S.from('fee_payments').select('receipt_no,challan_id').in('challan_id', ch.map(x => x.id))).data || [];
    check('20 parallel payments on different challans', many.filter(x => x.s < 300).length === 20, many.map(x => x.s).join());
    check('receipt numbers unique', pays.length === 21 && new Set(pays.map(x => x.receipt_no)).size === pays.length, `${pays.length} payments`);
    // ---- same POST twice
    const two = await Promise.all([1, 2].map(() => call(c.admin1, 'POST', 'admin/classes', { grade: 'Class Ten', section: sec }))); check('same class posted twice at once: one created', two.filter(x => x.s < 300).length === 1, two.map(x => x.s).join());
  } finally {
    const { error } = await S.from('schools').update({ ...keep, deleted_at: null, delete_reason: null }).eq('id', school.id); console.log('restored', error ? error.message : JSON.stringify(keep));
    const m1 = await mails(); check('no e-mail sent', m1 === m0, `${m0}->${m1}`);
    fs.writeFileSync(path.join(L.OUT, 'logs', 'state-tests.json'), JSON.stringify(out, null, 1)); console.log(`checks ${out.length}, failed ${out.filter(x => !x.ok).length}`); await br.close();
  }
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
