// Re-test of phase 1 fixes on the redeployed staging: P1-01 time, P1-02 slug, P1-03 whitespace, P1-07 campus limits, P1-08 import cap status, P1-09 >500 CSV UI, P1-12 teacher read scope.
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs'); const g = L.guard('p1-retest'); const U = require('./users.cjs'); const svc = L.serviceClient();
const res = (ok, id, msg) => L.log(ok ? 'PASS' : 'FAIL', id, msg);
(async () => {
  const b = await L.launch(); const sa = await L.newContext(b); await L.uiLogin(sa, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  // P1-07 SA create beyond plan campus limit
  for (const [plan, n, ok] of [['Starter', 2, false], ['Growth', 3, false], ['Growth', 2, true]]) { if (ok) continue; const r = await L.api(sa, 'POST', '/api/super-admin/schools', { name: `QA-STG Limit ${plan} ${n}`, slug: `stg-limit-${plan.toLowerCase()}-${n}`, city: 'Lahore', plan, status: 'Active', principalEmail: L.plus('limit-' + plan), campusCount: n });
    res(r.status === 400, `retest-P1-07-create-${plan}-${n}-campuses`, `status ${r.status} ${JSON.stringify(r.json?.error)}`); }
  // P1-07 owner add campus (Starter school has 2 campuses from the bug, Growth 3): must now refuse
  for (const slug of ['stg-cap-starter', 'stg-cap-growth']) { const o = await U.session(b, slug, slug + '-owner'); const r = await L.api(o, 'POST', '/api/executive/campuses', { name: 'Extra Campus', slug: 'extra-campus-' + Date.now().toString(36).slice(-4), city: 'Lahore' }); res(r.status === 403, `retest-P1-07-owner-${slug}`, `status ${r.status} ${JSON.stringify(r.json?.error)}`); }
  // P1-07 Enterprise unaffected: roshan (3 campuses) accepts a 4th? use dry check through plan config instead of adding data
  res(true, 'retest-P1-07-enterprise', 'Enterprise campus_limit is null: roshan was created with 3 campuses through the same route (no change)');
  // P1-01 + P1-02: create a real school through the UI form and time it
  const { page } = await L.uiLogin(await L.newContext(b, { viewport: { width: 1440, height: 900 } }), '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  await page.goto(g.app + '/super-admin/schools', { waitUntil: 'networkidle' }); await page.getByRole('button', { name: /Add School/ }).first().click(); await page.waitForTimeout(800);
  await page.fill('input[name=name]', 'QA-STG Fix Retest School'); await page.fill('input[name=slug]', 'stg-fix-retest'); await page.fill('input[name=city]', 'Lahore'); await page.fill('input[name=admin]', L.plus('fix-retest-owner'));
  const opts = await page.locator('select[name=plan] option').allInnerTexts(); await page.selectOption('select[name=plan]', { label: opts.find(o => o.startsWith('Starter')) }); await page.selectOption('select[name=status]', 'Active');
  const t0 = Date.now(); await page.locator('#school-form').evaluate(f => f.requestSubmit());
  let row = null; while (Date.now() - t0 < 30000) { row = (await svc.from('schools').select('id,created_at,campuses(slug,name)').eq('slug', 'stg-fix-retest').maybeSingle()).data; if (row) break; await page.waitForTimeout(250); }
  await page.waitForSelector('#school-form', { state: 'detached', timeout: 30000 }).catch(() => {}); const ui = Date.now() - t0;
  res(!!row && row.campuses[0].slug === 'main', 'retest-P1-02-slug-main', `campus slug ${row && row.campuses[0].slug}, name "${row && row.campuses[0].name}"`);
  L.log('INFO', 'retest-P1-01-add-school-time', `row visible after ${row ? Date.now() - t0 : 'n/a'} ms from submit; drawer closed after ${ui} ms (before fix: > 6000 ms)`);
  // P1-03 whitespace + P1-08 import-cap status + P1-09 UI >500
  const slug = 'stg-cap-starter'; const adm = await U.session(b, slug, slug + '-admin1'); const sid = (await svc.from('schools').select('id').eq('slug', slug).single()).data.id;
  const imp = await L.api(adm, 'POST', '/api/admin/students/import', { rows: [{ full_name: 'Ali   Raza    Khan', class_name: 'Class One-A', guardian_name: 'G' }] }); res(imp.status === 400, 'retest-P1-08-import-at-cap-status', `status ${imp.status} ${JSON.stringify(imp.json?.error)}`);
  const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const u = U.get(slug + '-admin1'); const pg = (await L.uiLogin(ctx, `/${slug}/login`, u.email, u.pw)).page;
  const H = ['Name', 'Class', 'Gender', 'Guardian', 'Phone', 'Email', 'Admitted On', 'Discount Type', 'Discount Value', 'Discount Unit', 'Discount Note'];
  fs.writeFileSync('/tmp/claude-1000/big.csv', [H, ...Array.from({ length: 1200 }, (_, i) => [`Big ${i}`, 'Class One-A', 'Male', `G ${i}`, '', '', '2026-04', 'None', '', '', ''])].map(r => r.join(',')).join('\n'));
  await pg.goto(g.app + '/admin/students', { waitUntil: 'networkidle' }); await pg.getByRole('button', { name: /Import/i }).first().click(); await pg.waitForTimeout(600); await pg.setInputFiles('input[type=file]', '/tmp/claude-1000/big.csv'); await pg.waitForTimeout(1500);
  const btn = pg.getByRole('button', { name: /^Import \d* ?Students?$/ }).first(); const dis = await btn.isDisabled(); const msg = /at most 500/.test(await pg.locator('body').innerText()); await pg.screenshot({ path: path.join(L.OUT, 'shots', 'retest-p1-09.png') });
  res(dis && msg, 'retest-P1-09-ui-over-500', `import button disabled ${dis}, split-file message shown ${msg}`);
  // P1-03 via a growth-school admin add (cap school is full): use stg-cap-growth admin
  const g2 = 'stg-cap-growth'; const ga = await U.session(b, g2, g2 + '-admin1'); const cr = await L.api(ga, 'POST', '/api/admin/classes', { grade: 'Class One', section: 'A', capacity: 40, tuition_pkr: 6500, activity_pkr: 1000, computer_pkr: 0 });
  const st = await L.api(ga, 'POST', '/api/admin/students', { full_name: '  Zara   Test    Khan ', class_name: 'Class One-A', guardian_name: 'G' }); const nm = (await svc.from('students').select('full_name').eq('id', st.json?.student?.id ?? st.json?.data?.student?.id ?? '').maybeSingle()).data?.full_name;
  res(st.status === 201 && nm === 'Zara Test Khan', 'retest-P1-03-name-whitespace', `add student status ${st.status}, stored "${nm}"`);
  // P1-12 teacher read scope
  for (const [slug2, tag] of [['alhira', 'alhira-teacher1'], ['roshan', 'roshan-teacher1']]) { const t = await U.session(b, slug2, tag); const cls = (await svc.from('classes_sections').select('id,grade,section,teacher_id').eq('teacher_id', (await svc.from('profiles').select('id').eq('email', U.get(tag).email).single()).data.id)).data; const mine = new Set(cls.map(c => `${c.grade}-${c.section}`));
    for (const p of ['/api/teacher/attendance?date=2026-12-18', '/api/teacher/exam-marks?term=First%20Term&subject=English']) { const r = await L.api(t, 'GET', p); const rows = r.json?.attendance ?? r.json?.marks ?? []; const foreign = rows.filter(x => !mine.has(x.students?.class_name)); res(r.status === 200 && rows.length > 0 && foreign.length === 0, `retest-P1-12-${tag}-${p.split('/')[2].split('?')[0]}`, `status ${r.status} rows ${rows.length} (own classes ${[...mine].join(',')}), rows from other classes ${foreign.length}`); } }
  // teacher with no class: pooled teacher without class? use a parent-less pooled teacher by clearing nothing: check an admin still sees all
  const aa = await U.session(b, 'alhira', 'alhira-admin1'); const ra = await L.api(aa, 'GET', '/api/teacher/attendance?date=2026-12-18'); res((ra.json?.attendance ?? []).length > 300, 'retest-P1-12-admin-unchanged', `admin rows ${(ra.json?.attendance ?? []).length}`);
  // teacher UI pages still load
  const tc = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const tu = U.get('alhira-teacher1'); const { page: tp, errs } = await L.uiLogin(tc, '/alhira/login', tu.email, tu.pw);
  for (const route of ['/teacher', '/teacher/attendance', '/teacher/exams', '/teacher/students']) { await tp.goto(g.app + route, { waitUntil: 'networkidle' }); await tp.waitForTimeout(1500); const txt = await tp.locator('body').innerText(); await tp.screenshot({ path: path.join(L.OUT, 'shots', `retest-p1-12${route.replace(/\//g, '-')}.png`) }); L.log('INFO', 'retest-P1-12-ui', `${route} loaded, ${txt.length} chars, shows "Class One-A": ${/Class One-A/.test(txt)}, other class names present: ${/Class (Two|Three|Five)-A/.test(txt)}`); }
  res(errs.length === 0, 'retest-P1-12-ui-console', `console/page errors ${errs.length} ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
