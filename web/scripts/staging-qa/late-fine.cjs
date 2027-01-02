// Overdue figures include the late fine: School Owner API and Accountant Defaulters against SQL (crescent-model). Read-only.
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('late-fine'); const S = L.serviceClient(); const slug = 'crescent-model';
const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
(async () => {
  const school = (await S.from('schools').select('id').eq('slug', slug).single()).data.id;
  const campuses = (await S.from('campuses').select('id,name').eq('school_id', school)).data;
  const rules = (await S.from('discount_rules').select('campus_id,late_fine_pkr').eq('school_id', school)).data;
  const rows = (await S.from('fee_challans').select('*').eq('school_id', school).limit(5000)).data;
  const want = {};
  for (const c of campuses) {
    let sum = 0; const kids = new Set(); const fine = Number(rules.find(r => r.campus_id === c.id)?.late_fine_pkr || 0);
    for (const v of rows.filter(r => r.campus_id === c.id)) {
      const total = Number(v.tuition_pkr) + Number(v.activity_pkr) + Number(v.computer_pkr) + (v.extra_charges || []).reduce((a, x) => a + Number(x.amount_pkr ?? x.amount ?? 0), 0) - Number(v.discount_amount_pkr) + Number(v.fine_pkr);
      const paid = Number(v.paid_pkr); let due = v.due_date; const plan = v.installments?.length > 1 ? v.installments : null;
      if (plan) { let left = paid; const part = Math.floor(total / plan.length); for (let i = 0; i < plan.length; i++) { const amt = i === plan.length - 1 ? total - part * i : part; if (left < amt) { due = plan[i].dueDate; break; } left -= amt; } }
      if (total > paid && due < today) { sum += total - paid + (Number(v.fine_pkr) ? 0 : fine); kids.add(v.student_id); }
    }
    want[c.name] = [sum, kids.size];
  }
  const b = await L.launch(); const owner = await U.session(b, slug, 'A_OWNER');
  const api = (await L.api(owner, 'GET', '/api/executive/overview')).json;
  for (const s of api.campusStats) L.log(s.overduePKR === want[s.campusName]?.[0] && s.overdueStudents === want[s.campusName]?.[1] ? 'PASS' : 'FAIL', 'late-fine', `owner ${s.campusName}: api ${s.overduePKR}/${s.overdueStudents}, sql ${want[s.campusName]}`);
  for (const [tag, name] of [['A_ACCT1', 'Campus 1'], ['A_ACCT2', 'Campus 2']]) {
    let c; try { c = await U.session(b, slug, tag); } catch { L.log('INFO', 'late-fine', tag + ' sign-in not available'); continue; }
    const p = await c.newPage(); for (const url of ['/accountant', '/accountant/defaulters']) {
      await p.goto(L.guard('p').app + url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await p.waitForTimeout(8000);
      const t = (await p.locator('#content').innerText()).replace(/\s+/g, ' '); const got = Number(((t.match(/(?:Outstanding balance|Total overdue) PKR ([\d,]+)/i) || [])[1] || '').replace(/,/g, ''));
      L.log(got === want[name][0] ? 'PASS' : 'FAIL', 'late-fine', `${name} ${url}: screen ${got}, sql ${want[name][0]}` + (/Daniyal Awan/.test(t) ? ' | ' + t.slice(t.indexOf('Daniyal Awan'), t.indexOf('Daniyal Awan') + 150) : ''));
    }
  }
  await b.close();
})().catch(e => { console.error(e.message.split('\n')[0]); process.exit(1); });
