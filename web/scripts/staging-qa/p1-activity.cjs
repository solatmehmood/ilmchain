// Phase 1 volume through REAL role APIs (logged-in sessions): challans (accountant), payments (accountant), attendance + exam marks (campus admin).
// Usage: node p1-activity.cjs <accts|challans|payments|attendance|marks> [slug]
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs'); L.guard('p1-activity'); const U = require('./users.cjs'); const svc = L.serviceClient();
let seed = 99173; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; const pick = a => a[Math.floor(rnd() * a.length)];
const stage = process.argv[2]; const only = process.argv[3];
const TODAY = '2026-12-21';
const must = (r, w) => { if (r.error) throw new Error(w + ': ' + r.error.message); return r.data; };
const pool = async (items, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; try { await fn(items[k], k); } catch (e) { L.log('FAIL', 'activity-' + stage, 'job ' + k + ' ' + e.message.slice(0, 120)); } } })); };
const MONTHS = ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
const mfFile = path.join(L.OUT, 'manifest.json'); const man = JSON.parse(fs.readFileSync(mfFile)); man.activity = man.activity || {};
const campsOf = async slug => { const s = must(await svc.from('schools').select('id,campuses(id,name,created_at)').eq('slug', slug).single(), 'sch'); return { id: s.id, camps: s.campuses.sort((a, z) => a.created_at.localeCompare(z.created_at)) }; };
const adminTag = (slug, ci) => `${slug}-admin${ci + 1}`, acctTag = (slug, ci) => `${slug}-acct${ci + 1}`;
(async () => {
  const b = await L.launch(); const pwSeed = U.get('seedpool').pw;
  if (stage === 'accts') { // missing accountants for roshan campuses 2,3 (service createUser, no e-mail; admin-API path for these is proven by acct1)
    const { id, camps } = await campsOf('roshan');
    for (const ci of [1, 2]) { const em = L.plus(`roshan-acct${ci + 1}`); const nm = ['Sobia Nasir', 'Tahir Mehmood'][ci - 1];
      const u = must(await svc.auth.admin.createUser({ email: em, password: pwSeed, email_confirm: true, user_metadata: { full_name: nm, role: 'accountant' } }), 'acct');
      must(await svc.from('profiles').insert({ id: u.user.id, school_id: id, campus_id: camps[ci].id, role: 'accountant', full_name: nm, email: em, title: 'Campus Accountant', must_change_password: false, is_active: true }), 'prof'); U.save(acctTag('roshan', ci), em, pwSeed); L.log('PASS', 'seed-acct', em + ' created (service, no e-mail)'); }
    await b.close(); return;
  }
  for (const slug of ['alhira', 'roshan']) { if (only && only !== slug) continue;
    const { id: sid, camps } = await campsOf(slug); man.activity[slug] = man.activity[slug] || {};
    for (const [ci, camp] of camps.entries()) {
      const t0 = Date.now();
      if (stage === 'challans') { const ses = await U.session(b, slug, acctTag(slug, ci)); const res = [];
        for (const m of MONTHS) { const r = await L.api(ses, 'POST', '/api/accountant/challans', { billing_month: m, due_date: m + '-10' }); res.push(`${m}:${r.status}:${r.json?.generated ?? r.json?.created ?? r.json?.count ?? JSON.stringify(r.json).slice(0, 60)}(${r.ms}ms)`); }
        L.log('INFO', `challans-${slug}`, `${camp.name} ${res.join(' ')}`); }
      if (stage === 'payments') { const ses = await U.session(b, slug, acctTag(slug, ci)); const jobs = [];
        for (const m of MONTHS) { const ch = []; for (let f = 0; ; f += 1000) { const r = must(await svc.from('fee_challans').select('id,billing_month,tuition_pkr,activity_pkr,computer_pkr,extra_charges,fine_pkr,discount_amount_pkr,paid_pkr,due_date').eq('campus_id', camp.id).eq('billing_month', m).range(f, f + 999), 'ch'); ch.push(...r); if (r.length < 1000) break; }
          const old = MONTHS.indexOf(m) < 6; const pFull = old ? 0.25 : m === '2026-12' ? 0.35 : m === '2026-11' ? 0.6 : 0.8, pPart = old ? 0.1 : 0.15;
          for (const c of ch) { const sumX = Array.isArray(c.extra_charges) ? c.extra_charges.reduce((a, e) => a + Number(e.amount ?? 0), 0) : 0; const tot = c.tuition_pkr + c.activity_pkr + c.computer_pkr + sumX - c.discount_amount_pkr - c.paid_pkr; if (tot <= 0) continue; const x = rnd();
            if (x < pFull) jobs.push({ c, amt: tot }); else if (x < pFull + pPart) jobs.push({ c, amt: Math.max(500, Math.round(tot * (0.3 + rnd() * 0.4) / 50) * 50) }); } }
        let ok = 0, bad = 0, sum = 0; await pool(jobs, 8, async j => { const d = new Date(j.c.billing_month + '-10T12:00:00Z'); d.setUTCDate(d.getUTCDate() + Math.floor(rnd() * 14) - 3); let pd = d.toISOString().slice(0, 10); if (pd > TODAY) pd = TODAY;
          const r = await L.api(ses, 'POST', '/api/accountant/payments', { challan_id: j.c.id, amount_pkr: j.amt, method: pick(['Cash', 'Cash', 'Bank Transfer', 'Online (1Link)', 'Cheque', 'Card']), paid_date: pd, apply_late_fine: false });
          if (r.status === 201) { ok++; sum += j.amt; } else { bad++; if (bad < 4) L.log('FAIL', `payments-${slug}`, `${r.status} ${JSON.stringify(r.json).slice(0, 140)} amt ${j.amt}`); } });
        L.log(bad ? 'FAIL' : 'PASS', `payments-${slug}`, `${camp.name}: ${ok}/${jobs.length} recorded via /api/accountant/payments, sum PKR ${sum}, ${((Date.now() - t0) / 1000).toFixed(0)}s`); man.activity[slug][camp.name + ':payments'] = { ok, bad, sum }; }
      if (stage === 'attendance') { const ses = await U.session(b, slug, adminTag(slug, ci)); const cls = must(await svc.from('classes_sections').select('id,grade,section').eq('campus_id', camp.id), 'cls');
        const stu = []; for (let f = 0; ; f += 1000) { const r = must(await svc.from('students').select('id,class_id').eq('campus_id', camp.id).range(f, f + 999), 'stu'); stu.push(...r); if (r.length < 1000) break; }
        const days = []; for (let d = new Date('2026-11-01T00:00:00Z'); d.toISOString().slice(0, 10) <= '2026-12-19'; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() !== 0) days.push(d.toISOString().slice(0, 10));
        const abs = new Map(stu.map(s => [s.id, rnd() < 0.15 ? 0.2 : 0.03])); const jobs = []; for (const c of cls) { const mem = stu.filter(s => s.class_id === c.id); for (const d of days) jobs.push({ mem, d }); }
        let ok = 0, bad = 0, rows = 0; await pool(jobs, 8, async j => { const r = await L.api(ses, 'POST', '/api/teacher/attendance', { att_date: j.d, entries: j.mem.map(s => { const x = rnd(); return { student_id: s.id, status: x < abs.get(s.id) ? 'Absent' : x < abs.get(s.id) + 0.05 ? 'Late' : 'Present' }; }) });
          if (r.status === 200 || r.status === 201) { ok++; rows += j.mem.length; } else { bad++; if (bad < 4) L.log('FAIL', `attendance-${slug}`, `${r.status} ${JSON.stringify(r.json).slice(0, 140)}`); } });
        L.log(bad ? 'FAIL' : 'PASS', `attendance-${slug}`, `${camp.name}: ${ok}/${jobs.length} class-days (${rows} rows) via /api/teacher/attendance as campus admin, ${((Date.now() - t0) / 1000).toFixed(0)}s`); man.activity[slug][camp.name + ':attendance'] = { ok, bad, rows }; }
      if (stage === 'marks') { const ses = await U.session(b, slug, adminTag(slug, ci)); const sj = (await L.api(ses, 'GET', '/api/admin/subjects')).json.subjects.slice(0, 5); const cls = must(await svc.from('classes_sections').select('id').eq('campus_id', camp.id), 'cls');
        const stu = []; for (let f = 0; ; f += 1000) { const r = must(await svc.from('students').select('id,class_id').eq('campus_id', camp.id).range(f, f + 999), 'stu'); stu.push(...r); if (r.length < 1000) break; }
        const jobs = []; for (const c of cls) for (const term of ['First Term', 'Mid-Term']) for (const sub of sj) jobs.push({ mem: stu.filter(s => s.class_id === c.id), term, sub });
        let ok = 0, bad = 0, rows = 0; await pool(jobs, 8, async j => { const r = await L.api(ses, 'POST', '/api/teacher/exam-marks', { term: j.term, subject: j.sub, entries: j.mem.map(s => ({ student_id: s.id, total_marks: 100, obtained_marks: Math.max(0, Math.min(100, Math.round(62 + (rnd() - 0.4) * 55))) })) });
          if (r.status === 200 || r.status === 201) { ok++; rows += j.mem.length; } else { bad++; if (bad < 4) L.log('FAIL', `marks-${slug}`, `${r.status} ${JSON.stringify(r.json).slice(0, 140)}`); } });
        L.log(bad ? 'FAIL' : 'PASS', `marks-${slug}`, `${camp.name}: ${ok}/${jobs.length} class-term-subject sets (${rows} rows), subjects ${sj.join('/')}, ${((Date.now() - t0) / 1000).toFixed(0)}s`); man.activity[slug][camp.name + ':marks'] = { ok, bad, rows }; }
      fs.writeFileSync(mfFile, JSON.stringify(man, null, 1));
    }
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
