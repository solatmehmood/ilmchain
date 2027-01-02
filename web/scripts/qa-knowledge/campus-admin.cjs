// Local, app on :3012. Super Admin adds and removes campuses, School Owner replaces a campus admin; the old one is out at once. Temporary school, removed after.
const fs = require('fs'), path = require('path'); const W = path.resolve(__dirname, '../..');
const env = {}; for (const l of fs.readFileSync(W + '/.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const url = env.NEXT_PUBLIC_SUPABASE_URL; if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('local only');
const app = 'http://127.0.0.1:3012'; const { createClient } = require(W + '/node_modules/@supabase/supabase-js'); const S = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { chromium } = require(require(W + '/scripts/design-qa/roles.cjs').PW);
let failed = 0; const check = (ok, n) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }; const wait = ms => new Promise(z => setTimeout(z, ms));
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const users = [];
(async () => {
  const slug = 'qa-camp-tmp'; let sid;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    sid = must(await S.from('schools').insert({ name: 'QA Camp', slug, status: 'Active', principal_email: 'qa-camp@example.com', monthly_fee_pkr: 1000, enabled_roles: { group: true, teacher: true, accountant: true, parent: true, admin: true } }).select('id').single()).id;
    const campus = must(await S.from('campuses').insert({ school_id: sid, name: 'Main', slug: 'main' }).select('id').single()).id;
    const person = async (key, role, school = sid, camp = campus) => { const email = `qa-camp-${key}@example.com`, password = 'Tmp-' + Math.random().toString(36).slice(2) + '9!'; const id = must(await S.auth.admin.createUser({ email, password, email_confirm: true })).user.id; users.push(id); must(await S.from('profiles').upsert({ id, role, full_name: 'QA ' + key, email, school_id: school, campus_id: camp, is_active: true })); return { id, email, password }; };
    const sa = await person('sa', 'superadmin', null, null), owner = await person('owner', 'group', sid, null), admin = await person('admin', 'admin'), other = await person('teacher', 'teacher');
    const login = async u => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); await p.goto(`${app}/${u === sa ? 'login' : slug + '/login'}`, { waitUntil: 'networkidle' }); await p.locator('input[type=email]').fill(u.email); await p.locator('input[type=password]').fill(u.password); await p.locator('form button[type=submit]').first().click(); await wait(6000); return p; };
    const call = async (page, method, url, data) => { const r = await page.context().request.fetch(app + url, { method, headers: { origin: app }, data }); let j = {}; try { j = await r.json(); } catch {} return [r.status(), j]; };
    const saP = await login(sa), base = `/api/super-admin/schools/${sid}/campuses`;
    let [st, j] = await call(saP, 'POST', base, { name: 'North', slug: 'north' }); check(st === 201, 'add campus ' + st + ' ' + (j.error || '')); const north = j.campus?.id;
    [st] = await call(saP, 'POST', base, { name: 'North again', slug: 'north' }); check(st === 409, 'same short code refused ' + st);
    [st] = await call(saP, 'DELETE', `${base}?campusId=${north}`); check(st === 200, 'remove an empty campus ' + st);
    [st] = await call(saP, 'DELETE', `${base}?campusId=${campus}`); check(st === 400, 'last campus cannot be removed ' + st);
    const oa = await login(owner); [st] = await call(oa, 'POST', base, { name: 'X', slug: 'x1' }); check(st === 401 || st === 403, 'school owner cannot add a campus through the platform API ' + st);
    const ad = await login(admin); [st] = await call(ad, 'GET', '/api/executive/staff'); check(st === 200, 'campus admin works before ' + st);
    await oa.goto(app + '/owner/staff', { waitUntil: 'networkidle' }); await wait(2000);
    await oa.screenshot({ path: process.argv[2] + '/replace-0.png' });
    await oa.locator('tr', { hasText: 'QA admin' }).locator('button:has-text("Edit")').click(); await wait(1500);
    await oa.locator('button:has-text("Replace Campus Admin")').first().click(); await wait(1500);
    await oa.screenshot({ path: process.argv[2] + '/replace-1.png' });
    const form = oa.locator('.drawer').last(); await form.locator('.ss-input').first().click(); await wait(500); await oa.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: 'QA teacher' }).first().click(); await wait(800);
    await form.locator('button:has-text("Replace Campus Admin")').last().click(); await wait(6000);
    const roles = Object.fromEntries(must(await S.from('profiles').select('full_name,role,is_active').eq('school_id', sid)).map(p => [p.full_name, p.role + (p.is_active ? '' : '/off')]));
    check(roles['QA teacher'] === 'admin' && roles['QA admin'] !== 'admin', 'teacher is now campus admin, old one is not: ' + JSON.stringify(roles));
    await wait(1000); await ad.goto(app + '/admin/students', { waitUntil: 'networkidle' }); await wait(3000); check(!/\/admin/.test(ad.url()), 'old admin is moved off the admin pages: ' + ad.url().replace(app, ''));
    [st] = await call(ad, 'POST', '/api/admin/families', {}); check(st === 401 || st === 403, 'old admin refused by an admin-only API ' + st);
  } catch (e) { failed++; console.log('CRASH', e.message.split('\n')[0]); } finally {
    await b.close();
    if (sid) { const extra = must(await S.from('profiles').select('id').eq('school_id', sid)); for (const p of extra) if (!users.includes(p.id)) users.push(p.id); await S.from('notification_logs').delete().eq('school_id', sid); }
    for (const id of users) { await S.from('profiles').delete().eq('id', id); await S.auth.admin.deleteUser(id); }
    if (sid) { for (const t of ['academic_sessions', 'campuses']) await S.from(t).delete().eq('school_id', sid); const d = await S.from('schools').delete().eq('id', sid); console.log('cleanup', d.error?.message || 'ok'); }
  }
  console.log(failed ? failed + ' FAILED' : 'ALL PASS');
})();
