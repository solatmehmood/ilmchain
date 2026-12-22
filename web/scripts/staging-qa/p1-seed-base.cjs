// Phase 1: classes (real admin API), teachers (service createUser: no e-mail), students (8/school real admin API incl. edge names + 2 guardian logins; rest service insert), bulk parents.
// Usage: node p1-seed-base.cjs   (idempotent per step: skips when classes exist)
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs'); L.guard('p1-seed-base'); const U = require('./users.cjs'); const svc = L.serviceClient();
let seed = 20261221; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; const pick = a => a[Math.floor(rnd() * a.length)];
const FM = ['Ahmed', 'Ali', 'Hamza', 'Usman', 'Bilal', 'Hassan', 'Zain', 'Abdullah', 'Faisal', 'Omar', 'Saad', 'Talha', 'Daniyal', 'Huzaifa', 'Arham', 'Rayyan', 'Mustafa', 'Shayan', 'Ibrahim', 'Yousuf'];
const FF = ['Ayesha', 'Fatima', 'Zainab', 'Maryam', 'Hira', 'Sana', 'Areeba', 'Noor', 'Iqra', 'Laiba', 'Amna', 'Eman', 'Mahnoor', 'Hoorain', 'Alina', 'Rida', 'Khadija', 'Minahil', 'Aiza', 'Anabia'];
const LN = ['Khan', 'Malik', 'Butt', 'Sheikh', 'Chaudhry', 'Qureshi', 'Siddiqui', 'Raza', 'Ansari', 'Mirza', 'Bhatti', 'Awan', 'Javed', 'Iqbal', 'Hussain', 'Rana', 'Cheema', 'Gill', 'Abbasi', 'Niazi'];
const FA = ['Muhammad', 'Tariq', 'Imran', 'Khalid', 'Shahid', 'Nadeem', 'Asif', 'Kamran', 'Rashid', 'Naveed', 'Zahid', 'Aamir', 'Saleem', 'Waqas'];
const GR = ['Nursery', 'KG', 'Class One', 'Class Two', 'Class Three', 'Class Four', 'Class Five', 'Class Six', 'Class Seven', 'Class Eight'];
const tuition = (gi, prem) => [4500, 5500, 6500, 7000, 7500, 8500, 9500, 10500, 12000, 14000][gi] + prem;
const SC = {
  alhira: { code: 'AHG', camps: [{ grades: GR, secB: [2, 3, 4], prem: 0, per: 25, admin: 'alhira-admin1' }] },
  roshan: { code: 'RSN', camps: [{ grades: GR, secB: [2, 3, 4], prem: 0, per: 23, admin: 'roshan-admin1' }, { grades: GR, secB: [], prem: 3000, per: 26, admin: 'roshan-admin2' }, { grades: GR.slice(1, 7), secB: [], prem: 0, per: 24, admin: 'roshan-admin3' }] },
};
const must = (r, w) => { if (r.error) throw new Error(w + ': ' + r.error.message); return r.data; };
const pool = async (items, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } })); };
const mfFile = path.join(L.OUT, 'manifest.json'); const man = JSON.parse(fs.readFileSync(mfFile)); man.seed = man.seed || {};
(async () => {
  const b = await L.launch(); const pwSeed = U.get('seedpool').pw || (() => { const p = 'Stg' + require('crypto').randomBytes(5).toString('hex') + '#7'; U.save('seedpool', 'n/a', p); return p; })();
  for (const slug of ['alhira', 'roshan']) {
    const cfg = SC[slug]; const sch = must(await svc.from('schools').select('id,campuses(id,name,created_at)').eq('slug', slug).single(), 'school'); const camps = sch.campuses.sort((a, z) => a.created_at.localeCompare(z.created_at));
    const ses = must(await svc.from('academic_sessions').select('id').eq('school_id', sch.id).eq('is_default', true).single(), 'session');
    man.seed[slug] = { school: sch.id, campuses: {} };
    for (const [ci, cc] of cfg.camps.entries()) {
      const camp = camps[ci]; const existing = must(await svc.from('classes_sections').select('id').eq('campus_id', camp.id), 'cls');
      const resume = existing.length > 0; if (resume) L.log('INFO', 'seed-' + slug, `${camp.name}: ${existing.length} classes exist (resume), skipping teacher/class/real-student steps`);
      const specs = []; cc.grades.forEach((g, gi0) => { const gi = GR.indexOf(g); specs.push({ g, gi, sec: 'A' }); if (cc.secB.includes(gi)) specs.push({ g, gi, sec: 'B' }); });
      // teachers: service createUser (no e-mail). Teacher 1 of campus 0 is the real-path teacher.
      const tmap = {}; let tn = 0;
      if (!resume) for (const s of specs) {
        let tid; if (ci === 0 && s.g === 'Class One' && s.sec === 'A') tid = (await svc.from('profiles').select('id').eq('email', L.plus(`${slug}-teacher1`)).single()).data.id;
        else { const nm = `${pick(rnd() < 0.7 ? FF : FM)} ${pick(LN)}`; const em = L.plus(`${slug}-t${ci + 1}-${++tn}`);
          const u = must(await svc.auth.admin.createUser({ email: em, password: pwSeed, email_confirm: true, user_metadata: { full_name: nm, role: 'teacher' } }), 'teacher');
          must(await svc.from('profiles').insert({ id: u.user.id, school_id: sch.id, campus_id: camp.id, role: 'teacher', full_name: nm, email: em, phone: `+92 3${pick(['00', '12', '21', '33', '45'])} ${Math.floor(1000000 + rnd() * 8999999)}`, title: 'Teacher', assignment: `${s.g}-${s.sec}`, must_change_password: false, is_active: true }), 'tprofile'); tid = u.user.id; }
        tmap[s.g + s.sec] = tid;
      }
      // classes + fee structures through the real admin API
      const adm = await U.session(b, slug, cc.admin); const clsIds = {};
      if (!resume) await pool(specs, 4, async s => { const r = await L.api(adm, 'POST', '/api/admin/classes', { grade: s.g, section: s.sec, room: `R-${s.gi + 1}${s.sec}`, capacity: 40, teacher_id: tmap[s.g + s.sec], tuition_pkr: tuition(s.gi, cc.prem), activity_pkr: s.gi >= 2 ? 1000 : 500, computer_pkr: s.gi >= 4 ? 600 : 0 });
        if (r.status !== 201 && r.status !== 200) L.log('FAIL', 'admin-class-' + slug, `${s.g}-${s.sec} ${r.status} ${JSON.stringify(r.json).slice(0, 120)}`); else clsIds[s.g + s.sec] = (r.json.class ?? r.json.data?.class ?? r.json).id; });
      if (!resume) L.log('PASS', 'admin-classes-' + slug, `${camp.name}: ${Object.keys(clsIds).length}/${specs.length} classes created via /api/admin/classes`);
      const cls = must(await svc.from('classes_sections').select('id,grade,section').eq('campus_id', camp.id), 'cls2');
      // students: 8 real (edge names), rest bulk
      const real = [
        ['Muhammad Abdul Rehman Bin Abdul Wahid Al Qadri Khan Niazi Abbasi Siddiqui Chaudhry', 'Male'], ["Aisha O'Neil Khan", 'Female'], ['علی رضا', 'Male'], ['Zara  Malik', 'Female'], ['  Hamza Butt  ', 'Male'], ['Ayesha Khan', 'Female'], ['Ayesha Khan', 'Female'], ['Bilal Ahmed', 'Male']];
      const target = cls.find(c => c.grade === 'Class Three' && c.section === 'A') || cls[0]; const stuEmail = [L.plus(`${slug}-guardian1`), L.plus(`${slug}-guardian1`)];
      if (ci === 0 && !resume) { man.realStudents = man.realStudents || {}; const out = [];
        for (const [i, [nm, g]] of real.entries()) { const r = await L.api(adm, 'POST', '/api/admin/students', { full_name: nm, gender: g, date_of_birth: '2017-03-1' + (i % 9 + 1), class_id: target.id, class_name: `${target.grade}-${target.section}`, guardian_name: 'Muhammad Tariq', guardian_relation: 'Father', guardian_phone: '+92 300 55' + (51000 + i), address: 'House 12, Street 4, ' + (slug === 'alhira' ? 'Faisalabad' : 'Lahore'), admitted_on: '2026-04-06', ...(i < 2 ? { guardian_email: stuEmail[0], gen_challan: false } : {}) });
          out.push(r.status); L.log(r.status === 201 ? 'PASS' : 'FAIL', `admin-add-student-${slug}-${i}`, `"${nm.slice(0, 30)}" status ${r.status} ${r.status !== 201 ? JSON.stringify(r.json).slice(0, 150) : ''}${i < 2 && r.status === 201 ? ' emailStatus=' + (r.json.guardian?.emailStatus?.status ?? r.json.emailStatus?.status ?? 'n/a') + ' reused=' + (r.json.guardian?.reusedExisting ?? '?') : ''}`); if (i < 2 && r.status === 201) man.emails_sent = (man.emails_sent || 0) + (i === 0 ? 1 : 0); }
        man.realStudents[slug] = out; }
      // bulk students
      const have = must(await svc.from('students').select('id', { count: 'exact', head: false }).eq('campus_id', camp.id), 'cnt').length;
      const rows = []; let adm_no = (man.seed[slug].adm || 0) + have; const sectionsCount = cls.length;
      for (const c of cls) { const gi = GR.indexOf(c.grade); const n = cc.per + Math.floor(rnd() * 8) - 3 - (c.id === target.id && ci === 0 ? 8 : 0);
        for (let r = 1; r <= n; r++) { const girl = rnd() < 0.49, ln = pick(LN), fn = pick(girl ? FF : FM); const ph = `+92 3${pick(['00', '01', '12', '21', '33', '45'])} ${Math.floor(1000000 + rnd() * 8999999)}`;
          const NONE = { concession_type: 'None', concession_value: 0, concession_unit: 'pct' }; const conc0 = rnd() < 0.08 ? { concession_type: 'Merit', concession_value: pick([10, 15, 25]), concession_unit: 'pct' } : rnd() < 0.04 ? { concession_type: 'Teacher Child', concession_value: 50, concession_unit: 'pct' } : NONE; const conc = conc0;
          rows.push({ admission_no: `${cfg.code}-2026-${String(++adm_no).padStart(4, '0')}`, school_id: sch.id, campus_id: camp.id, session_id: ses.id, class_id: c.id, class_name: `${c.grade}-${c.section}`, roll_no: r + (c.id === target.id && ci === 0 ? 8 : 0), full_name: `${fn} ${ln}`, guardian_name: `${pick(FA)} ${ln}`, guardian_phone: ph, admitted_on: '2026-04-0' + (1 + Math.floor(rnd() * 8)), gender: girl ? 'Female' : 'Male', date_of_birth: `${2026 - 3 - gi - (rnd() < .5 ? 0 : 1)}-0${1 + Math.floor(rnd() * 9)}-1${Math.floor(rnd() * 9)}`, guardian_relation: 'Father', ...conc }); } }
      for (let i = 0; i < rows.length; i += 200) must(await svc.from('students').insert(rows.slice(i, i + 200)), 'students');
      man.seed[slug].campuses[camp.name] = { id: camp.id, classes: cls.length, bulkStudents: rows.length, realStudents: ci === 0 ? 8 : 0 }; man.seed[slug].adm = adm_no;
      L.log('PASS', 'seed-students-' + slug, `${camp.name}: ${rows.length} bulk students (service insert) + ${ci === 0 ? 8 : 0} via real API`);
      fs.writeFileSync(mfFile, JSON.stringify(man, null, 1));
    }
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
