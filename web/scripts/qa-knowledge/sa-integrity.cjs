// Recompute SA Overview / Schools figures from DB rows (service client) and compare with what the UI shows.
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info } = L; const { chromium } = require(L.PW);
(async () => {
  const { data: sch } = await sb.from('schools').select('id,name,status,plan,monthly_fee_pkr,deleted_at,student_limit,campuses(id),students(count)').is('deleted_at', null);
  const dbSchools = sch.length, dbCampuses = sch.reduce((a, s) => a + s.campuses.length, 0), dbStudents = sch.reduce((a, s) => a + (s.students?.[0]?.count || 0), 0);
  const by = st => sch.filter(s => s.status === st).length, price = st => sch.filter(s => s.status === st).reduce((a, s) => a + s.monthly_fee_pkr, 0);
  const dbMrr = price('Active') + price('Grace');
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true }); const c = await br.newContext(); const p = await c.newPage();
  await p.goto(L.APP + '/login', { waitUntil: 'networkidle' }).catch(() => {});
  for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === process.env.QA_SUPERADMIN_EMAIL) break; }
  await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/, { timeout: 40000 }); await p.waitForTimeout(5000);
  const stats = await p.$$eval('.stats .stat, .stats > *', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  console.log('OVERVIEW STATS', JSON.stringify(stats));
  const txt = stats.join(' | ');
  const num = re => { const m = txt.match(re); return m ? Number(m[1].replace(/,/g, '')) : null; };
  const uiSchools = num(/Registered schools\s+([\d,]+)/i), uiCamp = num(/([\d,]+) campuses/i), uiAct = num(/([\d,]+) active/i), uiGr = num(/([\d,]+) grace/i), uiLk = num(/([\d,]+) locked/i), uiStu = num(/Total students\s+([\d,]+)/i);
  const cmp = (n, a, b) => (a === b ? ok : bad)('integrity/overview', `${n}: UI=${a} DB=${b}`);
  cmp('registered schools', uiSchools, dbSchools); cmp('campuses', uiCamp, dbCampuses); cmp('active', uiAct, by('Active')); cmp('grace', uiGr, by('Grace')); cmp('locked', uiLk, by('Locked')); cmp('total students', uiStu, dbStudents);
  const mm = txt.match(/Monthly revenue \(MRR\)\s+([^|]*?)\s+\$?\s*([\d,]+)\/yr/i); info('integrity/overview', `MRR text: ${(txt.match(/Monthly revenue \(MRR\)[^|]*/i) || [''])[0]} ; DB active+grace PKR sum = ${dbMrr}`);
  const dbM = dbMrr; info('integrity/overview', `Overdue text: ${(txt.match(/Overdue[^|]*/i) || [''])[0]} (invoices are synthesized client-side; no invoices table -> cannot be recomputed from DB rows: KNOWN)`);
  // Schools page rows vs DB
  await p.goto(L.APP + '/super-admin/schools', { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(3500);
  const rows = await p.$$eval('table tbody tr', trs => trs.map(t => t.innerText.replace(/\s+/g, ' ').trim()));
  console.log('SCHOOL ROWS', JSON.stringify(rows.map(r => r.slice(0, 140))));
  cmp('schools table rows', rows.length, dbSchools);
  for (const s of sch) { const row = rows.find(r => r.includes(s.name.slice(0, 20))); (row ? ok : bad)('integrity/schools', `${s.name} row present`); if (row) { (row.includes(s.plan) ? ok : bad)('integrity/schools', `${s.name} plan ${s.plan} shown`); (row.includes(s.status) ? ok : bad)('integrity/schools', `${s.name} status ${s.status} shown: "${row.slice(0, 120)}"`); } }
  // Deleted page
  const { data: del } = await sb.from('schools').select('name').not('deleted_at', 'is', null);
  await p.goto(L.APP + '/super-admin/deleted', { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(3000);
  const dr = await p.$$eval('table tbody tr', trs => trs.map(t => t.innerText.replace(/\s+/g, ' ').trim()));
  cmp('deleted rows', dr.length, del.length);
  // Revenue / Billing text
  await p.goto(L.APP + '/super-admin/revenue', { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(3500);
  const rv = await p.$$eval('.stats .stat, .stats > *', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim())); console.log('REVENUE STATS', JSON.stringify(rv));
  const rtxt = await p.$eval('#content', e => e.innerText.replace(/\s+/g, ' ').slice(0, 1500)); console.log('REVENUE TEXT', rtxt);
  await p.goto(L.APP + '/super-admin/billing', { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(2500);
  const bt = await p.$eval('#content', e => e.innerText.replace(/\s+/g, ' ').slice(0, 800)); console.log('BILLING TEXT', bt);
  const bad2 = /NaN|undefined|null|\[object/.test(txt + rtxt + bt); (bad2 ? bad : ok)('integrity/format', 'no NaN/undefined/null/[object] strings on Overview/Revenue/Billing');
  const rules = (await sb.from('platform_settings').select('value').eq('key', 'billing_rules').maybeSingle()).data; info('integrity/billing', 'DB billing_rules: ' + JSON.stringify(rules?.value || null).slice(0, 200));
  await br.close(); console.log('SUMMARY', JSON.stringify(L.res));
})().catch(e => { console.error('CRASH', e); process.exit(1); });
