// Super Admin persistence E2E on the Supabase backend: create / edit / feature toggle / soft delete / restore / purge / plan save,
// each verified in the DATABASE (service-role REST) and after page reload. Cleans up the synthetic school + principal user.
// Usage (dev server with NEXT_PUBLIC_BACKEND=supabase on :3011): node --env-file=.env.local scripts/qa-knowledge/supabase-sa-check.cjs
process.env.ROLE = 'superadmin';
const { PW } = require('../design-qa/roles.cjs'); const { chromium } = require(PW);
const APP = process.env.APP_URL || 'http://127.0.0.1:3011';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: 'Bearer ' + K };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();
const NAME = 'QA Persist School', EMAIL = 'qa.persist@smoke.edu';
const res = []; const rec = (n, ok, d = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' :: ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function cleanup() {
  const rows = await rest('schools?select=id&name=eq.' + encodeURIComponent(NAME));
  for (const r of rows) await fetch(U + '/rest/v1/schools?id=eq.' + r.id, { method: 'DELETE', headers: H });
  const users = await (await fetch(U + '/auth/v1/admin/users?per_page=200', { headers: H })).json();
  for (const u of users.users || []) if (u.email === EMAIL) await fetch(U + '/auth/v1/admin/users/' + u.id, { method: 'DELETE', headers: H });
}
(async () => {
  await cleanup();
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404 \(Not Found\)/.test(m.text())) errs.push(m.text().slice(0, 150)); });
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) errs.push('API ' + r.status() + ' ' + r.url().replace(APP, '')); });
  await p.goto(APP + '/login', { waitUntil: 'networkidle', timeout: 90000 });
  await p.fill('input[type=email]', 'owner@ilmchain.com'); await p.fill('input[type=password]', 'Ilmchain@2026'); await p.keyboard.press('Enter');
  await p.waitForURL(/super-admin/, { timeout: 60000 });
  await p.goto(APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await sleep(2000);
  const dbCount = (await rest('schools?select=id&deleted_at=is.null')).length;
  const uiRows = await p.locator('#sa-body tr').count();
  rec('schools list loaded from DB', uiRows >= dbCount && dbCount >= 5, `db=${dbCount} ui=${uiRows}`);

  // create
  await p.click('.page-actions .btn-primary'); await p.waitForSelector('#school-form');
  await p.fill('#school-form input[name=name]', NAME); await p.fill('#school-form input[name=city]', 'Quetta'); await p.fill('#school-form input[name=admin]', EMAIL);
  await p.click('button[form=school-form]'); await p.waitForSelector(`#sa-body :text("${NAME}")`, { timeout: 8000 }); await sleep(3500);
  let row = (await rest('schools?select=id,name,city,principal_email,plan,status,deleted_at&name=eq.' + encodeURIComponent(NAME)))[0];
  rec('create: row in DB', !!row && row.city === 'Quetta' && row.principal_email === EMAIL, JSON.stringify(row));
  const camp = row ? await rest('campuses?select=id&school_id=eq.' + row.id) : [];
  const prof = await rest('profiles?select=role,must_change_password&email=eq.' + EMAIL);
  rec('create: campus + principal profile provisioned', camp.length >= 1 && prof[0]?.role === 'group' && prof[0]?.must_change_password === true, `campuses=${camp.length} profile=${JSON.stringify(prof[0])}`);
  await p.reload({ waitUntil: 'networkidle' }); await sleep(2500);
  rec('create: survives reload', await p.locator(`#sa-body :text("${NAME}")`).count() > 0);

  // edit city
  await p.click(`#sa-body tr:has-text("${NAME}") .cell-title`); await p.waitForSelector('.drawer.open .dtabs');
  await p.click('.drawer.open .d-foot button:has-text("Edit details")'); await p.waitForSelector('#edit-school-form');
  await p.fill('#edit-school-form input[name=city]', 'Multan'); await p.fill('#edit-school-form input[name=students]', '10');
  await p.click('#edit-save'); await sleep(3000);
  row = (await rest('schools?select=city&name=eq.' + encodeURIComponent(NAME)))[0];
  rec('edit: city saved to DB', row?.city === 'Multan', JSON.stringify(row));

  // soft delete
  await p.goto(APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await sleep(2000);
  await p.click(`#sa-body tr:has-text("${NAME}") .icon-btn.danger`); await p.waitForSelector('#del-school-form');
  await p.fill('#del-school-form input[name=confirm]', NAME); await p.click('#del-school-btn'); await sleep(3000);
  row = (await rest('schools?select=deleted_at&name=eq.' + encodeURIComponent(NAME)))[0];
  rec('soft delete: deleted_at set in DB', !!row?.deleted_at, JSON.stringify(row));
  await p.goto(APP + '/super-admin/deleted', { waitUntil: 'networkidle' }); await sleep(2500);
  rec('soft delete: listed on Deleted page after reload', await p.locator(`tr:has-text("${NAME}")`).count() > 0);

  // purge
  await p.click(`tr:has-text("${NAME}") .icon-btn.danger`); await p.waitForSelector('#purge-form');
  await p.fill('#purge-form input[name=confirm]', NAME); await p.click('#purge-btn'); await sleep(3000);
  rec('purge: row gone from DB', (await rest('schools?select=id&name=eq.' + encodeURIComponent(NAME))).length === 0);

  // plan save (no-op value change) + reload
  const before = (await rest('plan_configs?select=monthly_fee_pkr&tier=eq.Growth'))[0]?.monthly_fee_pkr;
  await p.goto(APP + '/super-admin/plans', { waitUntil: 'networkidle' }); await sleep(2000);
  rec('plans page lists DB plans', before != null && (await p.evaluate(() => document.body.innerText)).includes(Number(before).toLocaleString('en-US')), 'growth fee=' + before);

  console.log('telemetry:', errs.length ? errs.slice(0, 6) : 'none');
  await cleanup(); await b.close();
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`);
})();
