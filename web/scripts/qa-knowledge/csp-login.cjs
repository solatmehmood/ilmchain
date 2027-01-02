// Local production build on :3012. Every role's pages raise no policy violation; a new browser can reach its school's sign-in. Temporary accounts, removed after.
const fs = require('fs'), path = require('path'); const W = path.resolve(__dirname, '../..');
const env = {}; for (const l of fs.readFileSync(W + '/.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const url = env.NEXT_PUBLIC_SUPABASE_URL; if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('local only');
const app = 'http://127.0.0.1:3012'; const { createClient } = require(W + '/node_modules/@supabase/supabase-js'); const S = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { chromium } = require(require(W + '/scripts/design-qa/roles.cjs').PW);
let failed = 0; const check = (ok, n) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }; const wait = ms => new Promise(z => setTimeout(z, ms));
const PAGES = { superadmin: ['/super-admin', '/super-admin/schools', '/super-admin/guides', '/super-admin/billing', '/super-admin/settings'], group: ['/owner', '/owner/campuses', '/owner/staff', '/owner/settings'], admin: ['/admin', '/admin/students', '/admin/setup', '/admin/timetable', '/admin/reports', '/admin/settings', '/admin/guides'], accountant: ['/accountant', '/accountant/challans', '/accountant/payroll'], teacher: ['/teacher', '/teacher/attendance', '/teacher/online', '/teacher/guides'], parent: ['/parent', '/parent/fees', '/parent/guides'] };
const ids = []; 
(async () => {
  const school = (await S.from('schools').select('id,slug').eq('status', 'Active').is('deleted_at', null).like('slug', 'qa-%').limit(1)).data[0]; const campus = (await S.from('campuses').select('id').eq('school_id', school.id).limit(1)).data[0];
  const before = (await S.from('schools').select('enabled_roles').eq('id', school.id).single()).data.enabled_roles; await S.from('schools').update({ enabled_roles: { ...before, group: true, admin: true, accountant: true, teacher: true, parent: true } }).eq('id', school.id);
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    for (const [role, pages] of Object.entries(PAGES)) {
      const email = `qa-csp-${role}@example.com`, password = 'Tmp-' + Math.random().toString(36).slice(2) + '9!'; const id = (await S.auth.admin.createUser({ email, password, email_confirm: true })).data.user.id; ids.push(id);
      const p0 = await S.from('profiles').upsert({ id, role, full_name: 'QA CSP', email, school_id: role === 'superadmin' ? null : school.id, campus_id: ['superadmin', 'group'].includes(role) ? null : campus.id, is_active: true }); if (p0.error) { check(false, role + ' account: ' + p0.error.message); continue; }
      const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const bad = new Set(); await c.exposeFunction('cspHit', v => bad.add(v)); await c.addInitScript(() => document.addEventListener('securitypolicyviolation', e => window.cspHit(e.violatedDirective + ' ' + (e.blockedURI || 'inline').slice(0, 60))));
      const p = await c.newPage(); p.on('pageerror', e => bad.add('error ' + e.message.slice(0, 80)));
      await p.goto(app + (role === 'superadmin' ? '/login' : `/${school.slug}/login`), { waitUntil: 'networkidle' }); await p.locator('input[type=email]').fill(email); await p.locator('input[type=password]').fill(password); await p.locator('form button[type=submit]').first().click(); await wait(5000);
      for (const u of pages) { await p.goto(app + u, { waitUntil: 'networkidle' }); await wait(1200); if (!new URL(p.url()).pathname.startsWith(u)) bad.add(`${u} opened ${new URL(p.url()).pathname}`); }
      check(!bad.size, `${role}: ${pages.length} pages ${[...bad].slice(0, 4).join(' | ')}`); await c.close();
    }
    const c = await b.newContext(); const p = await c.newPage(); await p.goto(app + '/admin/students', { waitUntil: 'networkidle' }); check(p.url().includes('/login?next=%2Fadmin%2Fstudents'), 'new browser lands on the platform sign-in with the page kept');
    await p.locator('#sg-school-address').fill('super-admin'); await p.getByRole('button', { name: 'Continue' }).click(); check(await p.getByText('Use the name in your school').isVisible(), 'a reserved word is refused');
    await p.screenshot({ path: process.argv[2] + '/find-school.png' });
    await p.locator('#sg-school-address').fill(school.slug); await p.getByRole('button', { name: 'Continue' }).click(); await p.waitForURL(`${app}/${school.slug}/login**`); await wait(1500); check(p.url().endsWith(`/${school.slug}/login?next=%2Fadmin%2Fstudents`), 'school sign-in opens with the page kept');
    const admin = `qa-csp-admin@example.com`; const pw = 'Tmp-' + Math.random().toString(36).slice(2) + '9!'; await S.auth.admin.updateUserById(ids[2], { password: pw }); await p.locator('input[type=email]').fill(admin); await p.locator('input[type=password]').fill(pw); await p.locator('form button[type=submit]').first().click(); await wait(6000); check(new URL(p.url()).pathname === '/admin/students', 'after sign-in: ' + new URL(p.url()).pathname);
    const n = await b.newContext(); const q = await n.newPage(); await q.goto(`${app}/${school.slug}/login`, { waitUntil: 'networkidle' }); await wait(1000); await q.goto(app + '/teacher', { waitUntil: 'networkidle' }); check(new URL(q.url()).pathname === `/${school.slug}/login`, 'a visited school page is remembered: ' + new URL(q.url()).pathname);
    await q.goto(app + '/super-admin', { waitUntil: 'networkidle' }); check(new URL(q.url()).pathname === '/login', 'super admin links still open the platform sign-in');
  } finally {
    await b.close(); for (const id of ids) { await S.from('profiles').delete().eq('id', id); await S.auth.admin.deleteUser(id); } await S.from('schools').update({ enabled_roles: before }).eq('id', school.id); console.log('cleanup done');
  }
  console.log(failed ? failed + ' FAILED' : 'ALL PASS');
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
