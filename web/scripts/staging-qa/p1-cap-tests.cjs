// Phase 1: CSV import (UI + API) and plan limits on throwaway schools. Starter: 300 students / 1 campus. Growth: 2 campuses.
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs'); const g = L.guard('p1-cap-tests'); const U = require('./users.cjs'); const svc = L.serviceClient();
const cnt = async sid => (await svc.from('students').select('*', { count: 'exact', head: true }).eq('school_id', sid)).count;
const mkRows = (n, cls, off = 0) => Array.from({ length: n }, (_, i) => ({ full_name: `Cap Student ${off + i + 1}`, class_name: cls, guardian_name: `Guardian ${off + i + 1}`, guardian_phone: '+92 300 1234567' }));
const csv = rows => rows.map(r => r.map(c => /[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(',')).join('\n');
const H = ['Name', 'Class', 'Gender', 'Guardian', 'Phone', 'Email', 'Admitted On', 'Discount Type', 'Discount Value', 'Discount Unit', 'Discount Note'];
(async () => {
  const b = await L.launch(); const slug = 'stg-cap-starter';
  const sid = (await svc.from('schools').select('id').eq('slug', slug).single()).data.id;
  const adm = await U.session(b, slug, slug + '-admin1');
  for (const [g1, sec] of [['Class One', 'A']]) { const r = await L.api(adm, 'POST', '/api/admin/classes', { grade: g1, section: sec, capacity: 200, tuition_pkr: 6500, activity_pkr: 1000, computer_pkr: 0 }); L.log([200, 201, 409].includes(r.status) ? 'PASS' : 'FAIL', 'cap-class', `${g1}-${sec} ${r.status}`); }
  const CL = 'Class One-A';
  // --- API import: mixed valid + bad rows, per-row errors
  const bad = [...mkRows(3, CL), { full_name: '', class_name: CL, guardian_name: 'G' }, { full_name: 'No Guardian', class_name: CL }, { full_name: 'Bad Mail', class_name: CL, guardian_name: 'G', guardian_email: 'nope' }, { full_name: 'Bad Class', class_name: 'Class Nine-Z', guardian_name: 'G' }, { full_name: 'Bad Disc', class_name: CL, guardian_name: 'G', concession_type: 'Merit', concession_value: 150 }, { full_name: 'Needs Note', class_name: CL, guardian_name: 'G', concession_type: 'Custom', concession_value: 5 }];
  let r = await L.api(adm, 'POST', '/api/admin/students/import', { rows: bad });
  L.log(r.status === 201 && r.json.imported === 3 && r.json.failed.length === 6 ? 'PASS' : 'FAIL', 'csv-api-badrows', `status ${r.status} imported ${r.json?.imported} failed ${r.json?.failed?.length}: ${(r.json?.failed || []).map(f => f.error).join(' | ').slice(0, 300)}`);
  r = await L.api(adm, 'POST', '/api/admin/students/import', { rows: mkRows(501, CL, 1000) }); L.log(r.status === 400 ? 'PASS' : 'FAIL', 'csv-api-501-rows', `status ${r.status} ${r.json?.error}`);
  r = await L.api(adm, 'POST', '/api/admin/students/import', { rows: [] }); L.log(r.status === 400 ? 'PASS' : 'FAIL', 'csv-api-empty', `status ${r.status}`);
  // --- UI import: valid file (120 rows) and file with bad rows
  const ctxUi = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const u = U.get(slug + '-admin1'); const { page } = await L.uiLogin(ctxUi, `/${slug}/login`, u.email, u.pw);
  const ui = async (name, text, expectTxt) => { await page.goto(g.app + '/admin/students', { waitUntil: 'networkidle' }); await page.getByRole('button', { name: /Import/i }).first().click(); await page.waitForTimeout(600);
    fs.writeFileSync('/tmp/claude-1000/' + name + '.csv', text); await page.setInputFiles('input[type=file]', '/tmp/claude-1000/' + name + '.csv'); await page.waitForTimeout(1200);
    const body = await page.locator('body').innerText(); await page.screenshot({ path: path.join(L.OUT, 'shots', `p1-csv-${name}.png`) });
    const btn = page.getByRole('button', { name: /^Import \d* ?Students?$/ }); const label = await btn.first().innerText().catch(() => 'n/a'); return { body, label, btn }; };
  const good = [H, ...Array.from({ length: 120 }, (_, i) => [`Ui Student ${i + 1}`, CL, i % 2 ? 'Male' : 'Female', `Ui Guardian ${i + 1}`, '+92 321 7654321', '', '2026-04', 'None', '', '', ''])];
  let o = await ui('ui-valid', csv(good)); await o.btn.first().click(); await page.waitForTimeout(8000); let n = await cnt(sid);
  L.log(n === 123 ? 'PASS' : 'FAIL', 'csv-ui-valid-120', `button "${o.label}", students now ${n} (expect 3 api + 120 = 123)`);
  const badcsv = [H, ['Ok One', CL, 'Male', 'G One', '+92 300 1111111', '', '2026-04', 'None', '', '', ''], ['', CL, '', 'G', '', '', '', '', '', '', ''], ['No Class', 'Class Nine-Z', '', 'G', '', '', '', '', '', '', ''], ['Bad Mail', CL, '', 'G', '', 'x@', '', '', '', '', ''], ['Bad Gender', CL, 'Robot', 'G', '', '', '', '', '', '', ''], ['Bad Date', CL, '', 'G', '', '', '31/31/2026', '', '', '', ''], ['Ok Two', CL, 'Female', 'G Two', '', '', '2026-04', 'None', '', '', ''], ['Ok One', CL, 'Male', 'G One', '+92 300 1111111', '', '2026-04', 'None', '', '', '']];
  o = await ui('ui-badrows', csv(badcsv)); L.log(/Unknown class/.test(o.body) && /Invalid guardian email/.test(o.body) && /Gender must be/.test(o.body) ? 'PASS' : 'FAIL', 'csv-ui-bad-rows', `button "${o.label}"; errors shown: unknownClass=${/Unknown class/.test(o.body)} badEmail=${/Invalid guardian email/.test(o.body)} gender=${/Gender must be/.test(o.body)} date=${/Admitted date/.test(o.body)}`);
  await o.btn.first().click().catch(() => {}); await page.waitForTimeout(5000); n = await cnt(sid); L.log('INFO', 'csv-ui-bad-rows', `after import of valid rows: students ${n} (3 valid incl. duplicate-by-name "Ok One" x2 -> duplicates accepted? expect 126)`);
  // --- fill to exactly 300 via API import
  let have = await cnt(sid); while (have < 300) { const k = Math.min(300 - have, 500); const x = await L.api(adm, 'POST', '/api/admin/students/import', { rows: mkRows(k, CL, 5000 + have) }); if (x.status !== 201) { L.log('FAIL', 'cap-fill', `${x.status} ${JSON.stringify(x.json).slice(0, 150)}`); break; } have = await cnt(sid); }
  L.log(have === 300 ? 'PASS' : 'FAIL', 'cap-fill-300', `students ${have}`);
  // --- 301st: single add, CSV import (UI + API), 10 parallel adds
  r = await L.api(adm, 'POST', '/api/admin/students', { full_name: 'Student 301', class_name: CL, guardian_name: 'G' }); L.log(r.status >= 400 && await cnt(sid) === 300 ? 'PASS' : 'FAIL', 'cap-301-add', `status ${r.status} ${JSON.stringify(r.json?.error).slice(0, 160)} count ${await cnt(sid)}`);
  r = await L.api(adm, 'POST', '/api/admin/students/import', { rows: mkRows(5, CL, 9000) }); L.log(r.status >= 400 && await cnt(sid) === 300 ? 'PASS' : 'FAIL', 'cap-301-import-api', `status ${r.status} ${JSON.stringify(r.json?.error || r.json?.failed).slice(0, 200)} count ${await cnt(sid)}`);
  const par = await Promise.all(Array.from({ length: 10 }, (_, i) => L.api(adm, 'POST', '/api/admin/students', { full_name: 'Parallel ' + i, class_name: CL, guardian_name: 'G' }))); const cp = await cnt(sid);
  L.log(cp === 300 ? 'PASS' : 'FAIL', 'cap-parallel-10', `statuses ${par.map(x => x.status).join(',')} count ${cp}`);
  o = await ui('ui-1200', csv([H, ...Array.from({ length: 1200 }, (_, i) => [`Big ${i}`, CL, 'Male', `G ${i}`, '', '', '2026-04', 'None', '', '', ''])])); L.log('INFO', 'csv-ui-1200', `button "${o.label}"; shows over-500 message: ${/500/.test(o.body)}`); await o.btn.first().click().catch(() => {}); await page.waitForTimeout(8000);
  const toast = await page.locator('.toast, [role=status], #toasts').allInnerTexts().catch(() => []); const c1200 = await cnt(sid); L.log(c1200 === 300 ? 'PASS' : 'FAIL', 'cap-csv-ui-1200', `count after 1200-row upload ${c1200}; toast: ${toast.join(' | ').slice(0, 200)}`);
  // --- campus limits
  const own = await U.session(b, slug, slug + '-owner'); r = await L.api(own, 'POST', '/api/executive/campuses', { name: 'Second Campus', slug: 'second-campus', city: 'Lahore' }); const cc = (await svc.from('campuses').select('id', { count: 'exact', head: true }).eq('school_id', sid)).count;
  L.log(r.status >= 400 && cc === 1 ? 'PASS' : 'FAIL', 'cap-starter-2nd-campus', `status ${r.status} ${JSON.stringify(r.json?.error)} campuses ${cc}`);
  const gslug = 'stg-cap-growth'; const gid = (await svc.from('schools').select('id').eq('slug', gslug).single()).data.id; const go = await U.session(b, gslug, gslug + '-owner');
  const r2 = await L.api(go, 'POST', '/api/executive/campuses', { name: 'Growth Second', slug: 'growth-second', city: 'Lahore' }); const r3 = await L.api(go, 'POST', '/api/executive/campuses', { name: 'Growth Third', slug: 'growth-third', city: 'Lahore' }); const gc = (await svc.from('campuses').select('id', { count: 'exact', head: true }).eq('school_id', gid)).count;
  L.log(r2.status === 201 && r3.status >= 400 && gc === 2 ? 'PASS' : 'FAIL', 'cap-growth-campus-limit', `2nd ${r2.status}, 3rd ${r3.status} ${JSON.stringify(r3.json?.error)} campuses ${gc}`);
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
