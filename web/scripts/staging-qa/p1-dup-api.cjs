// Phase 1: server-side rejection of duplicate name / slug / bad e-mail on POST /api/super-admin/schools (staging).
const L = require('./lib.cjs'); const g = L.guard('p1-dup-api');
(async () => {
  const b = await L.launch(); const ctx = await L.newContext(b); const { page } = await L.uiLogin(ctx, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  const base = { name: 'Dup Test', slug: 'duptest', city: 'Lahore', plan: 'Starter', principalEmail: L.plus('dup'), campusCount: 1, status: 'Active' };
  const cases = { 'duplicate slug': { ...base, name: 'Another Name', slug: 'alhira' }, 'duplicate name': { ...base, name: 'Al-Hira Grammar School', slug: 'alhira2' }, 'bad email': { ...base, principalEmail: 'not-an-email' },
    'reserved slug': { ...base, slug: 'admin' }, 'empty name': { ...base, name: '' }, 'bad plan': { ...base, plan: 'Platinum' }, 'campusCount 999': { ...base, campusCount: 999 }, 'students over plan cap': { ...base, plan: 'Starter', expectedStudents: 5000, studentLimit: 5000 } };
  for (const [k, body] of Object.entries(cases)) { const r = await L.api(ctx, 'POST', '/api/super-admin/schools', body); L.log(r.status >= 400 ? 'PASS' : 'FAIL', 'sa-create-' + k, `status ${r.status} ${JSON.stringify(r.json).slice(0, 150)}`); }
  await b.close();
})();
