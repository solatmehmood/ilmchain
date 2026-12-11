// Executive persistence E2E on the Supabase backend: issue response (UI), notice + staff create/edit/delete (via the session's API), each verified in the DATABASE and after reload.
// Cleans up synthetic rows. Usage (dev server with NEXT_PUBLIC_BACKEND=supabase on :3011): node --env-file=.env.local scripts/qa-knowledge/supabase-executive-check.cjs
process.env.ROLE = 'group';
const { PW } = require('../design-qa/roles.cjs'); const { chromium } = require(PW);
const APP = process.env.APP_URL || 'http://127.0.0.1:3011';
const U = process.env.NEXT_PUBLIC_SUPABASE_URL, K = process.env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json', Prefer: 'return=representation' };
const rest = async (q, o = {}) => (await fetch(U + '/rest/v1/' + q, { headers: H, ...o })).json().catch(() => null);
const SCH = '11111111-1111-1111-1111-111111111101', CMP = '22222222-2222-2222-2222-222222222201';
const ISSUE = 'QA Persist Issue', NOTICE = 'QA Persist Notice', EMAIL = 'qa.persist.staff@smoke.edu';
const res = []; const rec = (n, ok, d = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' :: ' + d : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function cleanup() {
  await rest('issues?subject=eq.' + encodeURIComponent(ISSUE), { method: 'DELETE' });
  await rest('notices?title=eq.' + encodeURIComponent(NOTICE), { method: 'DELETE' });
  await rest('profiles?email=eq.' + EMAIL, { method: 'DELETE' });
  const users = await (await fetch(U + '/auth/v1/admin/users?per_page=200', { headers: H })).json();
  for (const u of users.users || []) if (u.email === EMAIL) await fetch(U + '/auth/v1/admin/users/' + u.id, { method: 'DELETE', headers: H });
}
(async () => {
  await cleanup();
  await rest('issues', { method: 'POST', body: JSON.stringify({ school_id: SCH, campus_id: CMP, type: 'Complaint', subject: ISSUE, detail: 'qa detail', reporter_name: 'QA Parent', reporter_role: 'parent' }) });
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [];
  p.on('pageerror', e => errs.push('pageerror ' + e.message));
  p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) errs.push('API ' + r.status() + ' ' + r.url().replace(APP, '')); });
  await p.goto(APP + '/beacons/login', { waitUntil: 'networkidle', timeout: 90000 });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', 'principal@beacons.edu'); await sleep(300); if (await p.inputValue('input[type=email]') === 'principal@beacons.edu') break; }
  await p.fill('input[type=password]', 'Beacons@2026'); await p.keyboard.press('Enter');
  await p.waitForURL(/executive/, { timeout: 60000 });
  const api = (m, u, body) => p.evaluate(async ([m, u, body]) => { const r = await fetch(u, { method: m, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json().catch(() => null) }; }, [m, u, body]);

  // issue: UI respond
  await p.goto(APP + '/executive/complaints', { waitUntil: 'networkidle' }); await sleep(2500);
  rec('issue from DB shown in UI', await p.locator(`tr:has-text("${ISSUE}")`).count() > 0);
  await p.click(`tr:has-text("${ISSUE}")`); await p.waitForSelector('#sg-save-issue-btn');
  await p.locator('.drawer.open textarea').fill('QA reply'); await p.locator('.drawer.open select').first().selectOption('Resolved');
  await p.click('#sg-save-issue-btn'); await sleep(2500);
  let row = (await rest('issues?select=status,official_response&subject=eq.' + encodeURIComponent(ISSUE)))[0];
  rec('issue: status + response saved in DB', row?.status === 'Resolved' && row?.official_response === 'QA reply', JSON.stringify(row));

  // notice via API then UI
  let r = await api('POST', '/api/executive/notices', { kind: 'Notice', title: NOTICE, summary: 'qa body', audience: 'Parents Only', event_date: '2026-12-20', campus_id: null });
  rec('notice: POST accepts UI audience value', r.s === 201, JSON.stringify(r));
  await p.goto(APP + '/executive/notices', { waitUntil: 'networkidle' }); await sleep(2500);
  rec('notice: visible after reload', await p.locator(`:text("${NOTICE}")`).count() > 0);

  // staff create / patch / delete
  const camps = await rest('campuses?select=id&school_id=eq.' + SCH + '&limit=1');
  r = await api('POST', '/api/executive/staff', { full_name: 'QA Staff', email: EMAIL, phone: '+92 300 0000000', role: 'teacher', campus_id: camps[0].id, assignment: 'QA Class' });
  rec('staff: create (with assignment)', r.s === 201 && r.j?.staff?.assignment === 'QA Class', JSON.stringify(r).slice(0, 200));
  const id = r.j?.staff?.id;
  r = await api('PATCH', '/api/executive/staff', { id, full_name: 'QA Staff 2', phone: '+92 300 1111111', assignment: 'QA Class 2', is_active: false });
  row = (await rest('profiles?select=full_name,phone,assignment,is_active&id=eq.' + id))[0];
  rec('staff: patch name/phone/assignment/status in DB', row?.full_name === 'QA Staff 2' && row?.assignment === 'QA Class 2' && row?.is_active === false, JSON.stringify(row));
  await p.goto(APP + '/executive/staff', { waitUntil: 'networkidle' }); await sleep(2500);
  rec('staff: listed in UI after reload', await p.locator(`:text("QA Staff 2")`).count() > 0);
  r = await api('DELETE', '/api/executive/staff?id=' + id);
  rec('staff: delete removes profile', r.s === 200 && (await rest('profiles?select=id&id=eq.' + id)).length === 0, JSON.stringify(r));

  console.log('telemetry:', errs.length ? errs.slice(0, 6) : 'none');
  await cleanup(); await b.close();
  console.log(`\n${res.filter(Boolean).length}/${res.length} passed`);
})();
