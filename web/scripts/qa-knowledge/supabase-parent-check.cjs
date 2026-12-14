// Parent portal E2E on the Supabase backend: linked children and their data load from the DB, a complaint submitted in the UI is
// verified in the DATABASE and after reload, another family's child is refused. Deletes what it creates.
// Usage (dev server with NEXT_PUBLIC_BACKEND=supabase, seed-demo-data + seed-parent-data run):
//   APP_URL=http://127.0.0.1:3012 node --env-file=.env.local scripts/qa-knowledge/supabase-parent-check.cjs
process.env.ROLE = 'parent';
const { PW } = require('../design-qa/roles.cjs'); const { chromium } = require(PW);
const APP = process.env.APP_URL || 'http://127.0.0.1:3012';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' };
const rest = async (q) => (await fetch(U + '/rest/v1/' + q, { headers: H })).json();
const SUBJ = 'QA Persist Complaint', OTHER = '55555555-5555-5555-5555-555555555502';
const res = []; const rec = (n, ok, d = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' :: ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cleanup = () => fetch(`${U}/rest/v1/issues?subject=eq.${encodeURIComponent(SUBJ)}`, { method: 'DELETE', headers: H });
(async () => {
  await cleanup();
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404 \(Not Found\)|403 \(Forbidden\)/.test(m.text())) errs.push(m.text().slice(0, 150)); });
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400 && !r.url().includes(OTHER)) errs.push('API ' + r.status() + ' ' + r.url().replace(APP, '')); });
  const body = async (path) => { await p.goto(APP + path, { waitUntil: 'networkidle', timeout: 90000 }); await sleep(2500); return p.locator('.view-enter, main').first().innerText(); };
  await p.goto(APP + '/beacons/login', { waitUntil: 'networkidle', timeout: 90000 });
  await p.fill('input[type=email]', 'imran.malik@family.pk'); await p.fill('input[type=password]', 'Beacons@2026'); await p.keyboard.press('Enter');
  await p.waitForURL(/\/parent/, { timeout: 60000 });

  let t = await body('/parent');
  rec('both linked children from DB', t.includes('Ayaan') && t.includes('Zoya') && !t.includes('Hoorain'));
  // challan / receipt numbers appear only in the drawers
  const drawer = async (row) => { await p.click(row); await p.waitForSelector('.drawer.open'); await sleep(600); const d = await p.locator('.drawer.open').innerText(); await p.keyboard.press('Escape'); await sleep(600); return d; };
  t = await body('/parent/fees');
  rec('challans from DB', (await p.locator('tr[title="Open challan"]').count()) === 2 && (await drawer('tr[title="Open challan"] >> nth=0')).includes('CH-2612-01'));
  await p.click('button:has-text("Payment Receipts")'); await sleep(800);
  rec('receipts from DB', (await drawer('tr[title="View receipt"] >> nth=0')).includes('RC-10041'));
  t = await body('/parent/diary'); rec('diary from DB', t.includes('Nouns & Verbs') && !t.includes('Letter Sounds'));
  t = await body('/parent/online'); rec('online class + teacher name from DB', t.includes('English Grammar') && t.includes('Sarah Ahmed'));
  t = await body('/parent/tests'); rec('tests from DB', t.includes('Reading Comprehension Quiz'));
  t = await body('/parent/report-card'); rec('report card from DB', t.includes('General Science') && t.includes('92'));
  t = await body('/parent/complaints'); rec('own complaints only', t.includes('Gate 2') && !t.includes('Reading Corner'));

  await p.click('.page-head button:has-text("Submit Complaint / Feedback")'); await p.waitForSelector('#fb-form');
  await p.fill('#fb-form input[name=subject]', SUBJ); await p.fill('#fb-form textarea', 'Synthetic row, safe to delete.');
  await p.click('button[form=fb-form]'); await sleep(3500);
  const row = (await rest('issues?select=type,status,reporter_role,campus_id,reporter:profiles!reporter_id(email)&subject=eq.' + encodeURIComponent(SUBJ)))[0];
  rec('complaint saved to DB as this parent', row?.reporter?.email === 'imran.malik@family.pk' && row?.status === 'Open', JSON.stringify(row));
  t = await body('/parent/complaints'); rec('complaint survives reload', t.includes(SUBJ));

  const code = await p.evaluate(async (id) => (await fetch('/api/parent/children?studentId=' + id)).status, OTHER);
  rec('other family child refused', code === 403, String(code));
  await cleanup();
  rec('no console / API errors', errs.length === 0, errs.slice(0, 5).join(' || '));
  await b.close();
  const bad = res.filter(x => !x).length; console.log(`\n${res.length - bad}/${res.length} passed`); process.exit(bad ? 1 : 0);
})().catch(async e => { console.error('CRASH', e.message); await cleanup().catch(() => {}); process.exit(2); });
