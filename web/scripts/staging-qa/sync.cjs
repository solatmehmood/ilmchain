// Cross-portal sync on Al-Hira: each write is ADD-ONLY, tagged QA-STG-SYNC, notify off; every other role that should see it is read back.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('sync');
const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10), tag = 'QA-STG-SYNC-' + Date.now().toString(36);
const headers = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '' };
(async () => {
  const S = L.serviceClient(); const b = await L.launch(); const c = {}; const out = [];
  for (const [k, t] of Object.entries({ owner: 'alhira-owner', admin: 'alhira-admin1', acct: 'alhira-acct1', teacher: 'alhira-teacher1', parent: 'alhira-fam1' })) { const x = await L.newContext(b); const u = U.get(t); await L.uiLogin(x, '/alhira/login', u.email, u.pw); c[k] = x; }
  const call = async (who, m, p, data) => { const r = await c[who].request.fetch(g.app + p, { method: m, headers: { ...headers, 'Content-Type': 'application/json' }, data: data ? JSON.stringify(data) : undefined, timeout: 90000 }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = {}; } return { s: r.status(), j, t }; };
  const check = (n, ok, info = '') => { out.push({ n, ok, info }); console.log(ok ? 'PASS' : 'FAIL', n, info); };
  const mails = async () => (await S.from('notification_logs').select('*', { count: 'exact', head: true })).count; const m0 = await mails();
  const step = async (n, fn) => { try { await fn(); } catch (e) { check(n + ' (crashed)', false, e.message.split('\n')[0]); } };

  await step('complaint', async () => {
    const w = await call('parent', 'POST', '/api/parent/feedback', { type: 'Complaint', subject: tag, detail: tag + ' sync test detail' }); check('parent submits complaint', w.s < 300, w.s + ' ' + w.t.slice(0, 100));
    const row = (await S.from('issues').select('id').eq('title', tag).maybeSingle()).data || (await S.from('issues').select('*').order('created_at', { ascending: false }).limit(1)).data[0];
    for (const who of ['admin', 'owner']) { const r = await call(who, 'GET', '/api/executive/issues'); check(`${who} sees complaint`, r.t.includes(tag), String(r.s)); }
    const rep = await call('owner', 'PATCH', '/api/executive/issues', { id: row.id, status: 'Resolved', response: tag + '-REPLY', notify: false }); check('owner replies (notify off)', rep.s < 300, rep.s + ' ' + rep.t.slice(0, 100));
    const p = await call('parent', 'GET', '/api/parent/feedback'); check('parent sees reply', p.t.includes(tag + '-REPLY'), String(p.s));
  });
  await step('notice', async () => {
    const w = await call('owner', 'POST', '/api/executive/notices', { kind: 'Notice', title: tag, summary: tag + ' notice', audience: 'Parents & Staff', event_date: today, campus_id: null, notify: false }); check('owner publishes notice (notify off)', w.s < 300, w.s + ' ' + w.t.slice(0, 100));
    for (const who of ['teacher', 'parent', 'acct']) { const r = await call(who, 'GET', '/api/notices'); check(`${who} sees notice`, r.t.includes(tag), String(r.s)); }
  });
  await step('payment', async () => {
    const me = (await S.from('profiles').select('id').eq('email', U.get('alhira-fam1').email).single()).data.id; const kid = (await S.from('parent_students').select('student_id').eq('parent_id', me).limit(1)).data[0].student_id;
    const ch = (await S.from('fee_challans').select('id,challan_no,paid_pkr,billing_month').eq('student_id', kid).neq('status', 'Paid').order('billing_month').limit(1)).data[0];
    const kidSum = async () => { const r = await call('parent', 'GET', '/api/parent/children?studentId=' + kid); return (r.j.payments || []).reduce((a, x) => a + Number(x.amount_pkr), 0); };
    const own = async () => (await call('owner', 'GET', '/api/executive/overview')).j.summary?.totalCollectedPKR;
    const p0 = await kidSum(), o0 = await own();
    const w = await call('acct', 'POST', '/api/accountant/payments', { challan_id: ch.id, amount_pkr: 100, method: 'Cash', paid_date: today }); check('accountant records PKR 100', w.s < 300, w.s + ' ' + ch.challan_no + ' ' + w.t.slice(0, 80));
    const p1 = await kidSum(), o1 = await own(); check('parent paid total +100', p1 - p0 === 100, `${p0}->${p1}`); check('owner collected +100', o1 - o0 === 100, `${o0}->${o1}`);
    const after = (await S.from('fee_challans').select('paid_pkr,status').eq('id', ch.id).single()).data; check('challan paid_pkr +100', after.paid_pkr - ch.paid_pkr === 100, JSON.stringify(after));
    const a = await call('admin', 'GET', '/api/accountant/payments?studentId=' + kid); check('admin sees the payment', (a.j.payments || []).some(x => x.challan_id === ch.id && x.amount_pkr === 100), String(a.s));
  });
  await step('attendance', async () => {
    const me = (await S.from('profiles').select('id,campus_id,school_id').eq('email', U.get('alhira-teacher1').email).single()).data;
    const cls = (await call('teacher', 'GET', '/api/admin/students')).j.students || []; const mine = cls.filter(s => s.class_name === 'Class One-A').slice(0, 28);
    const had = (await S.from('attendance').select('id', { count: 'exact', head: true }).eq('att_date', today).in('student_id', mine.map(s => s.id))).count;
    if (had) return check('attendance today already marked: skipped, nothing overwritten', true, String(had));
    const w = await call('teacher', 'POST', '/api/teacher/attendance', { att_date: today, entries: mine.map((s, i) => ({ student_id: s.id, status: i === 0 ? 'Absent' : 'Present' })) }); check('teacher marks class (1 absent)', w.s < 300, w.s + ` ${mine.length} ` + w.t.slice(0, 80));
    const t = await call('teacher', 'GET', '/api/teacher/attendance?date=' + today); check('teacher reads it back', (t.j.attendance || t.j.records || []).length >= mine.length, String((t.j.attendance || t.j.records || []).length));
    const ov = (await call('owner', 'GET', '/api/executive/overview')).j.campusStats?.[0]; check('owner overview shows marked today', ov?.todayMarked === mine.length && ov?.todayPresent === mine.length - 1, JSON.stringify({ marked: ov?.todayMarked, present: ov?.todayPresent }));
    const ad = await call('admin', 'GET', '/api/teacher/attendance?date=' + today); check('admin sees register', (ad.t.match(/"Absent"/g) || []).length >= 1, String(ad.s));
  });
  await step('diary', async () => {
    const w = await call('teacher', 'POST', '/api/teacher/diary', { class_name: 'Class One-A', subject: 'Mathematics', entry_date: today, title: tag, instructions: 'sync', entry_type: 'Homework' }); check('teacher posts diary', w.s < 300, w.s + ' ' + w.t.slice(0, 80));
    const r = await call('admin', 'GET', '/api/teacher/diary'); check('admin sees diary', r.t.includes(tag), String(r.s));
    const p = await call('parent', 'GET', '/api/teacher/diary'); check('parent of another class cannot see it', !p.t.includes(tag), String(p.s));
  });
  await step('expense', async () => {
    const own = async () => (await call('owner', 'GET', '/api/executive/expenses')).t;
    const w = await call('admin', 'POST', '/api/admin/expenses-assets', { kind: 'expense', title: tag, description: tag, category: 'Stationery', amount_pkr: 1000, expense_date: today, date: today }); check('admin records expense', w.s < 300, w.s + ' ' + w.t.slice(0, 120));
    check('owner sees expense', (await own()).includes(tag), '');
  });
  const m1 = await mails(); check('no e-mail sent by these writes', m1 === m0, `${m0}->${m1}`);
  fs.writeFileSync(path.join(L.OUT, 'logs', 'sync.json'), JSON.stringify({ tag, out }, null, 1)); console.log(`checks ${out.length}, failed ${out.filter(x => !x.ok).length}, tag ${tag}`); await b.close();
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
