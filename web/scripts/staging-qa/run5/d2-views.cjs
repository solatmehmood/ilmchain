// Day 2, read only: parents (fees, diary, timetable, syllabus), owner and campus admins; figures against the database; bell.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d2-views'); const fs = require('fs'), path = require('path');
const SLUG = { A: 'crescent-model', B: 'margalla-heights', C: 'riverside-academy', D: 'green-valley' };
const num = n => n.toLocaleString('en-US');
(async () => {
  const b = await L.launch(); const s = L.serviceClient(); const u = logins(); const only = process.argv[2] || '';
  const all = async (t, c = '*') => (await s.from(t).select(c)).data;
  const [schools, students, challans, attendance, profiles, links] = await Promise.all([all('schools'), all('students'), all('fee_challans'), all('attendance'), all('profiles'), all('parent_students').catch(() => null)]);
  const bal = x => x.tuition_pkr + x.activity_pkr + x.computer_pkr + (x.extra_charges || []).reduce((a, e) => a + (e.amount || e.amount_pkr || 0), 0) - x.discount_amount_pkr + x.fine_pkr - x.paid_pkr;
  const session = async (key) => { const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(ctx, `/${SLUG[key[0]]}/login`, u[key + '_EMAIL'], u[key + '_PW']); r.page.on('response', x => { if (x.status() >= 400) L.log('INFO', 'd2-http', `${key} ${x.status()} ${x.url().split('?')[0].slice(-60)}`); }); r.page.on('requestfailed', x => { const t = x.failure()?.errorText; if (t !== 'net::ERR_ABORTED') L.log('INFO', 'd2-netfail', `${key} ${t} ${x.url().split('?')[0].slice(-60)}`); }); return { ctx, p: r.page, errs: r.errs }; };
  const text = async (p, route, tag) => { await p.goto(g.app + route, { waitUntil: 'networkidle', timeout: 60000 }); await wait(4500); await shot(p, tag); return (await p.locator('body').innerText()).replace(/\s+/g, ' '); };
  const keys = [...new Set(Object.keys(u).filter(k => /^[ABCD]\d*_/.test(k)).map(k => k.replace(/_(EMAIL|PW)$/, '')))];
  for (const key of keys.filter(k => /_P(1|4|SIB)$/.test(k) && only.split(',').some(o => k.includes(o)))) {
    try {
      const { ctx, p, errs } = await session(key); const kids = (await L.api(ctx, 'GET', '/api/parent/children')).json; const list = kids?.children || kids?.data?.children || [];
      const notes = [];
      for (const k of list) {
        const st = students.find(x => x.id === (k.id || k.studentId || k.student_id)) || students.find(x => x.full_name === (k.name || k.full_name));
        const due = challans.filter(c => c.student_id === st.id).reduce((a, c) => a + bal(c), 0);
        const fees = await text(p, '/parent/fees', `d2-${key}-fees`); const att = attendance.find(a => a.student_id === st.id && a.att_date === new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10))?.status;
        notes.push(`${st.full_name}: db due ${due}, shown ${due === 0 ? 'n/a' : fees.includes(num(due))}, attendance ${att}`);
      }
      const over = await text(p, '/parent', `d2-${key}-overview`), diary = await text(p, '/parent/diary', `d2-${key}-diary`), tt = await text(p, '/parent/timetable', `d2-${key}-timetable`), sy = await text(p, '/parent/syllabus', `d2-${key}-syllabus`);
      const bad = [over, diary, tt, sy].find(t => /\b(NaN|undefined|Invalid Date)\b|Could Not Load/i.test(t));
      L.log(list.length && !bad && !errs.length ? 'PASS' : 'FAIL', 'd2-parent', `${key}: children ${list.length}; ${notes.join('; ')}; homework shown ${/page 42|exercise 6|سبق/.test(diary)}; holiday shown ${/Quaid-e-Azam|Sports Day/.test(over)}${bad ? '; bad text' : ''}${errs.length ? '; console ' + errs[0].slice(0, 80) : ''}`);
      await ctx.close();
    } catch (e) { L.log('FAIL', 'd2-parent', `${key}: ${e.message.replace(/\s+/g, ' ').slice(0, 200)}`); }
  }
  for (const key of ['D_OWNER', 'D_ADMIN1'].filter(k => only.split(',').some(o => k.includes(o)))) {
    try {
      const { ctx, p } = await session(key); const sch = schools.find(x => x.slug === SLUG[key[0]]);
      const owner = key.includes('OWNER'); const campus = owner ? null : profiles.find(x => x.email === u[key + '_EMAIL']).campus_id;
      const mine = x => x.school_id === sch.id && (!campus || x.campus_id === campus);
      const stu = students.filter(mine).length, ch = challans.filter(mine), at = attendance.filter(a => mine(a) && a.att_date === new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10));
      const billed = ch.reduce((a, c) => a + bal(c) + c.paid_pkr, 0), paid = ch.reduce((a, c) => a + c.paid_pkr, 0);
      const db = `students ${stu}, billed ${billed}, collected ${paid}, present ${at.filter(a => a.status === 'Present').length} absent ${at.filter(a => a.status === 'Absent').length} late ${at.filter(a => a.status === 'Late').length} leave ${at.filter(a => a.status === 'Leave').length} of ${at.length}`;
      const pages = owner ? ['/owner', '/owner/campuses', '/owner/finance', '/owner/ops', '/owner/staff'] : ['/admin', '/admin/attendance', '/admin/students'];
      for (const r of pages) { const t = await text(p, r, `d2-${key}${r.replace(/\//g, '-')}`); L.log(/\b(NaN|undefined|Invalid Date)\b|Could Not Load/i.test(t) ? 'FAIL' : 'INFO', 'd2-figures', `${key} ${r}: ${t.match(/(Total Students|Students|Present|Collected|Billed|Attendance)[^A-Z]{0,30}/g)?.slice(0, 6).join(' / ')}`); }
      L.log('INFO', 'd2-figures-db', `${key}: ${db}`); await ctx.close();
    } catch (e) { L.log('FAIL', 'd2-figures', `${key}: ${e.message.replace(/\s+/g, ' ').slice(0, 200)}`); }
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
