// Phase 1: owner renames campuses + adds admins; each admin first-signs-in; admin adds accountant + teacher (real routes, real e-mails: counted).
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs'); L.guard('p1-staff'); const U = require('./users.cjs');
const svc = L.serviceClient();
const NAMES = { alhira: { admins: [['Main Campus', 'Mrs. Saima Tariq', 'admin-main']], head: ['Mrs. Saima Tariq'] }, roshan: { camps: [['Gulberg', 'Mrs. Rabia Anwar'], ['DHA Phase 5', 'Mr. Adeel Hashmi'], ['Johar Town', 'Mrs. Nighat Parveen']] } };
(async () => {
  const b = await L.launch(); const mf = path.join(L.OUT, 'manifest.json'); const man = JSON.parse(fs.readFileSync(mf)); man.emails_sent = man.emails_sent || 2; man.staffReal = man.staffReal || [];
  for (const slug of ['alhira', 'roshan']) {
    const owner = await U.session(b, slug, slug + '-owner');
    const sch = (await svc.from('schools').select('id,campuses(id,name,slug,created_at)').eq('slug', slug).single()).data; const camps = sch.campuses.sort((a, z) => a.created_at.localeCompare(z.created_at));
    const plan = slug === 'roshan' ? NAMES.roshan.camps : [['Main Campus', 'Mrs. Saima Tariq']];
    for (const [i, c] of camps.entries()) {
      const r = await L.api(owner, 'PATCH', '/api/executive/campuses', { campusId: c.id, name: plan[i][0], head_name: plan[i][1], city: slug === 'roshan' ? 'Lahore' : 'Faisalabad' });
      L.log(r.status === 200 ? 'PASS' : 'FAIL', 'campus-rename-' + slug, `${c.name} -> ${plan[i][0]} (${r.status}) ${r.status !== 200 ? JSON.stringify(r.json) : ''}`);
      const adm = { full_name: plan[i][1].replace(/^(Mrs|Mr)\. /, ''), email: L.plus(`${slug}-admin${i + 1}`), phone: '+92 300 ' + String(1200000 + i * 37), role: 'admin', campus_id: c.id };
      const ex = (await svc.from('profiles').select('id').eq('email', adm.email).maybeSingle()).data;
      if (ex) { const tp = 'Tmp' + Date.now().toString(36) + '!9'; await svc.auth.admin.updateUserById(ex.id, { password: tp }); await svc.from('profiles').update({ must_change_password: true }).eq('id', ex.id); L.log('INFO', 'owner-add-admin-' + slug + (i + 1), 'already created earlier (temp pw reset by admin API after script bug)'); await U.firstSignIn(b, slug, `${slug}-admin${i + 1}`, adm.email, tp); continue; }
      const a = await L.api(owner, 'POST', '/api/executive/staff', adm); man.emails_sent++;
      L.log(a.status === 201 ? 'PASS' : 'FAIL', 'owner-add-admin-' + slug + (i + 1), `status ${a.status} ${a.ms}ms email=${a.json?.onboarding?.emailStatus?.status ?? JSON.stringify(a.json?.onboarding?.emailStatus ?? a.json).slice(0, 80)}`);
      if (a.status === 201) { const t = a.json.onboarding.tempPassword; man.staffReal.push({ role: 'admin', slug, campus: plan[i][0], id: a.json.staff.id, email: adm.email }); await U.firstSignIn(b, slug, `${slug}-admin${i + 1}`, adm.email, t); }
    }
    // admin 1 adds accountant + teacher (real path once per school)
    const adm1 = await U.session(b, slug, `${slug}-admin1`); const c0 = camps[0].id;
    for (const [role, nm, tag] of [['accountant', 'Naveed Anjum', 'acct1'], ['teacher', 'Ayesha Siddiqui', 'teacher1']]) {
      const email = L.plus(`${slug}-${tag}`); const a = await L.api(adm1, 'POST', '/api/executive/staff', { full_name: nm, email, phone: '+92 321 ' + (role === 'teacher' ? '4455661' : '7788991'), role, campus_id: c0 }); man.emails_sent++;
      L.log(a.status === 201 ? 'PASS' : 'FAIL', `admin-add-${role}-${slug}`, `status ${a.status} ${a.ms}ms ${a.status !== 201 ? JSON.stringify(a.json) : ''}`);
      if (a.status === 201) { man.staffReal.push({ role, slug, id: a.json.staff.id, email }); await U.firstSignIn(b, slug, `${slug}-${tag}`, email, a.json.onboarding.tempPassword); }
    }
    fs.writeFileSync(mf, JSON.stringify(man, null, 1));
  }
  await b.close(); console.log('emails_sent', man.emails_sent);
})().catch(e => { console.error(e); process.exit(1); });
