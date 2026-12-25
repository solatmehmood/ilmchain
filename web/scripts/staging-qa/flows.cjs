// Write flows on the throwaway school stg-cap-growth only: class/student/discount/challan/payment, CSV import, payroll, uploads. No e-mail addresses are given.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('flows');
const headers = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '' };
const SLUG = process.env.STG_SLUG || 'stg-cap-growth';
(async () => {
  const S = L.serviceClient(); const br = await L.launch(); const out = []; const tag = 'QASTG' + Date.now().toString(36).slice(-4).toUpperCase();
  const school = (await S.from('schools').select('id').eq('slug', SLUG).single()).data.id;
  const c = {}; for (const k of ['owner', 'admin1']) { const x = await L.newContext(br); const u = U.get(SLUG + '-' + k); await L.uiLogin(x, `/${SLUG}/login`, u.email, u.pw); c[k] = x; }
  const call = async (m, p, data, who = 'admin1', extra = {}) => { const r = await c[who].request.fetch(g.app + p, { method: m, headers: { ...headers, ...(data ? { 'Content-Type': 'application/json' } : {}) }, data: data ? JSON.stringify(data) : undefined, timeout: 90000, ...extra }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = {}; } return { s: r.status(), j, t }; };
  const check = (n, ok, info = '') => { out.push({ n, ok: !!ok, info }); console.log(ok ? 'PASS' : 'FAIL', n, String(info).slice(0, 170)); };
  const step = async (n, fn) => { try { await fn(); } catch (e) { check(n + ' (crashed)', false, e.message.split('\n')[0]); } };
  const mails = async () => (await S.from('notification_logs').select('*', { count: 'exact', head: true })).count; const m0 = await mails();
  const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  const sec = tag.slice(-2); let cls, className, stu;

  await step('class', async () => {
    const w = await call('POST', '/api/admin/classes', { grade: 'Class Nine', section: sec, room: 'R9', capacity: 3, tuition_pkr: 10000, activity_pkr: 500, computer_pkr: 0 });
    cls = w.j.classSection; className = `Class Nine-${sec}`; check('add class', w.s === 201, w.s + ' ' + w.t);
    const e = await call('PATCH', '/api/admin/classes', { class_id: cls.id, room: 'R10', capacity: 5 }); check('edit class', e.s === 200, e.s + ' ' + e.t);
    const r = await call('GET', '/api/admin/classes', null, 'owner'); const k = (r.j.classes || []).find(x => x.id === cls.id); check('owner sees edited class', k && k.room === 'R10' && k.capacity === 5, JSON.stringify(k && { room: k.room, capacity: k.capacity }));
    const d = await call('POST', '/api/admin/classes', { grade: 'Class Nine', section: sec }); check('duplicate class refused', d.s >= 400 && d.s < 500, d.s + ' ' + d.t);
  });
  await step('student + discount + challan', async () => {
    const w = await call('POST', '/api/admin/students', { full_name: tag + ' Discount Child', class_name: className, guardian_name: tag + ' Guardian', concession_type: 'Sibling', concession_unit: 'pct', concession_value: 10, concession_note: 'qa', gen_challan: false });
    stu = w.j.student; check('admit student without guardian e-mail', w.s === 201, w.s + ' ' + w.t);
    const p = await call('POST', '/api/accountant/challans', { billing_month: '2026-11', due_date: '2026-11-10', admission_nos: [stu.admission_no], class_name: className });
    const ch = (p.j.challans || [])[0]; check('one challan generated', p.s === 201 && p.j.generatedCount === 1, p.s + ' ' + p.t);
    console.log('  challan', JSON.stringify(ch));
    const again = await call('POST', '/api/accountant/challans', { billing_month: '2026-11', due_date: '2026-11-10', admission_nos: [stu.admission_no], class_name: className }); check('same month not billed twice', again.j.generatedCount === 0, again.s + ' ' + again.t);
    const row = (await S.from('fee_challans').select('*').eq('student_id', stu.id).single()).data; console.log('  row', JSON.stringify(row));
    const net = row.tuition_pkr + row.activity_pkr + row.computer_pkr + row.fine_pkr - row.discount_amount_pkr;
    const over = await call('POST', '/api/accountant/payments', { challan_id: row.id, amount_pkr: 999999, method: 'Cash', paid_date: today }); check('overpayment refused', over.s >= 400 && over.s < 500, over.s + ' ' + over.t);
    const neg = await call('POST', '/api/accountant/payments', { challan_id: row.id, amount_pkr: -5, method: 'Cash', paid_date: today }); check('negative payment refused', neg.s >= 400 && neg.s < 500, neg.s + ' ' + neg.t);
    const two = await Promise.all([1, 2].map(() => call('POST', '/api/accountant/payments', { challan_id: row.id, amount_pkr: net, method: 'Cash', paid_date: today })));
    const paid = (await S.from('fee_challans').select('paid_pkr,status').eq('id', row.id).single()).data; check('two full payments at once: only one accepted', two.filter(x => x.s < 300).length === 1 && Number(paid.paid_pkr) === net, two.map(x => x.s).join() + ' ' + JSON.stringify(paid));
  });
  await step('csv import', async () => {
    const rows = [{ full_name: tag + ' Csv One', class_name: className, guardian_name: 'G One' }, { full_name: '', class_name: className, guardian_name: 'G' }, { full_name: tag + ' Csv Bad Class', class_name: 'Class Zero-Z', guardian_name: 'G' }, { full_name: tag + ' Csv Bad Mail', class_name: className, guardian_name: 'G', guardian_email: 'nope' }, { full_name: tag + ' =HYPERLINK("x")', class_name: className, guardian_name: '=1+1' }];
    const w = await call('POST', '/api/admin/students/import', { rows }); check('import: good rows in, bad rows reported', w.s < 300, w.s + ' ' + w.t);
    console.log('  import', w.t.slice(0, 700));
    const n = (await S.from('students').select('id', { count: 'exact', head: true }).eq('school_id', school).like('full_name', tag + '%')).count; check('students now 3 (discount + 2 valid rows)', n === 3, n);
    const big = await call('POST', '/api/admin/students/import', { rows: Array.from({ length: 2000 }, (_, i) => ({ full_name: tag + ' B' + i, class_name: className, guardian_name: 'G' })) }); check('oversized batch refused', big.s >= 400 && big.s < 500, big.s + ' ' + big.t);
    const cap = await call('POST', '/api/admin/students/import', { rows: Array.from({ length: 6 }, (_, i) => ({ full_name: tag + ' Cap' + i, class_name: className, guardian_name: 'G' })) });
    const n2 = (await S.from('students').select('id', { count: 'exact', head: true }).eq('school_id', school).eq('class_name', className)).count; check('section capacity 5 respected by import', n2 <= 5, `${n2} in class; ${cap.s} ${cap.t.slice(0, 200)}`);
  });
  await step('class delete', async () => {
    const d = await call('DELETE', '/api/admin/classes?id=' + cls.id); check('class with students cannot be deleted', d.s >= 400 && d.s < 500, d.s + ' ' + d.t);
    const e = await call('POST', '/api/admin/classes', { grade: 'Class Ten', section: sec }); const x = await call('DELETE', '/api/admin/classes?id=' + e.j.classSection?.id); check('empty class deleted', x.s === 200, x.s + ' ' + x.t);
  });
  await step('payroll', async () => {
    const staff = (await S.from('profiles').select('id,full_name,role,campus_id,email').eq('school_id', school)).data;
    const me = staff.find(s => s.email === U.get(SLUG + '-admin1').email);
    const other = staff.find(s => s.role === 'accountant' && s.id !== me.id) || staff.find(s => s.id !== me.id && s.role !== 'group' && s.campus_id === me.campus_id);
    const sal = await call('PATCH', '/api/accountant/payroll/salaries', { staff_id: other.id, base_salary_pkr: 50000, allowances_pkr: 2000, working_days_per_month: 26 }); check('set salary', sal.s === 200, sal.s + ' ' + sal.t);
    const month = '2026-1' + (Date.now() % 2 ? '0' : '1');
    const gen = await call('POST', '/api/accountant/payroll', { payroll_month: month }); console.log('  payroll', gen.s, gen.j.generatedCount, month);
    const slip = ((await call('GET', '/api/accountant/payroll?month=' + month)).j.slips || []).find(x => x.staff_id === other.id); check('payslip exists', slip, gen.s + ' ' + gen.t);
    if (slip.status !== 'Paid') {
      const early = await call('PATCH', '/api/accountant/payroll', { action: 'pay', id: slip.id, payment_method: 'Cash', paid_date: today }); check('draft payslip cannot be paid', slip.status !== 'Draft' || early.s === 400, early.s + ' ' + early.t);
      const ap = await call('PATCH', '/api/accountant/payroll', { id: slip.id, status: 'Approved', bonus_pkr: 1000 }); check('approve with bonus: net = 53000', ap.s === 200 && Number(ap.j.slip.net_payable_pkr) === 53000, ap.s + ' ' + ap.t);
      const pay = await call('PATCH', '/api/accountant/payroll', { action: 'pay', id: slip.id, payment_method: 'Cash', paid_date: today }); check('pay', pay.s === 200 && pay.j.paidCount === 1, pay.s + ' ' + pay.t);
    }
    const twice = await call('PATCH', '/api/accountant/payroll', { action: 'pay', id: slip.id, payment_method: 'Cash', paid_date: today }); check('second pay does nothing', twice.j.paidCount === 0 || twice.s >= 400, twice.s + ' ' + twice.t);
    const edit = await call('PATCH', '/api/accountant/payroll', { id: slip.id, bonus_pkr: 9 }); check('paid payslip cannot be edited', edit.s === 400, edit.s + ' ' + edit.t);
  });
  await step('uploads', async () => {
    const up = async (name, mimeType, buffer, bucket = 'avatars') => call('POST', '/api/storage/upload', null, 'admin1', { multipart: { bucket, file: { name, mimeType, buffer } } });
    const big = await up('a.webp', 'image/webp', Buffer.alloc(3 * 1024 * 1024)); check('oversize refused', big.s >= 400 && big.s < 500, big.s + ' ' + big.t);
    const exe = await up('a.exe', 'application/x-msdownload', Buffer.from('MZ')); check('wrong type refused', exe.s === 400, exe.s + ' ' + exe.t);
    const svg = await up('a.svg', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')); check('script SVG refused (avatar)', svg.s === 400, svg.s + ' ' + svg.t);
    const fake = await up('a.webp', 'image/webp', Buffer.from('<html><script>alert(1)</script>')); check('content that is not an image refused', fake.s >= 400, fake.s + ' ' + fake.t);
    const bad = await up('a.webp', 'image/webp', Buffer.from('x'), 'nope'); check('unknown bucket refused', bad.s >= 400 && bad.s < 500, bad.s + ' ' + bad.t);
  });
  const m1 = await mails(); check('no e-mail sent', m1 === m0, `${m0}->${m1}`);
  fs.writeFileSync(path.join(L.OUT, 'logs', 'flows.json'), JSON.stringify({ tag, out }, null, 1)); console.log(`checks ${out.length}, failed ${out.filter(x => !x.ok).length}, tag ${tag}`); await br.close();
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
