/**
 * Regression checks for the Executive Principal fixes from QA run 1 (docs/progress/qa-executive-run1.md).
 * Needs a fresh `ex-setup.cjs` fixture (SA_OUT/ex.json) and a Supabase-mode server on APP_URL. Local DB only.
 * Email delivery is not tested; the server under test must run with blank provider keys.
 */
const L = require('./sa-lib.cjs');
const { sb } = L;
const X = require(L.OUT + '/ex.json');
const { chromium } = require(L.PW);
const fs = require('fs');

const env = Object.fromEntries(
  fs.readFileSync(__dirname + '/../../.env.localdb.local', 'utf8').split('\n')
    .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')])
);
const { createClient } = require('@supabase/supabase-js');
const anon = () => createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });

let br, pass = 0, fail = 0;
const chk = (ok, id, what, detail = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} [${id}] ${what}${detail ? ' :: ' + String(detail).slice(0, 400) : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function login(slug, email, ctx = null) {
  const c = ctx || (await br.newContext({ viewport: { width: 1440, height: 900 } })), p = await c.newPage();
  await p.goto(`${L.APP}/${slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(300); if ((await p.inputValue('input[type=email]')) === email) break; }
  await p.fill('input[type=password]', X.password);
  await p.keyboard.press('Enter');
  await p.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(2800);
  return { c, p };
}
const go = async (p, path) => { await p.goto(L.APP + path, { waitUntil: 'networkidle' }); await p.waitForTimeout(2200); };
const text = async (p, sel = '#content') => (await p.locator(sel).innerText().catch(() => '')).replace(/\s+/g, ' ');
const api = (p, method, path, body) => p.evaluate(async ([m, u, b]) => {
  const r = await fetch(u, { method: m, headers: b ? { 'Content-Type': 'application/json' } : undefined, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
}, [method, path, body]);
const prof = async (id) => (await sb.from('profiles').select('*').eq('id', id).maybeSingle()).data;
const step = async (name, fn) => {
  if (process.env.STEPS && !new RegExp(process.env.STEPS).test(name)) return;
  console.log('\n----- ' + name);
  try { await fn(); } catch (e) { fail++; console.log(`FAIL [${name}] step crashed :: ${String(e).slice(0, 500)}`); }
  for (const c of br.contexts()) await c.close();
};

(async () => {
  br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const S = X.A.id, [NORTH, SOUTH] = X.A.campuses;
  const cname = async (id) => (await sb.from('campuses').select('name').eq('id', id).single()).data.name;

  await step('B1 self reactivation', async () => {
    const t = X.U.teacher;
    await sb.from('profiles').update({ is_active: false }).eq('id', t.id);
    const c = anon();
    const s = await c.auth.signInWithPassword({ email: t.email, password: X.password });
    chk(!s.error, 'B1', 'deactivated user can still obtain a Supabase session (precondition)');
    await c.from('profiles').update({ is_active: true }).eq('id', t.id);
    chk((await prof(t.id)).is_active === false, 'B1', 'self reactivation over REST is refused');
    await sb.from('profiles').update({ is_active: true }).eq('id', t.id);
    const before = await prof(t.id);
    await c.from('profiles').update({ is_active: false }).eq('id', t.id);
    chk((await prof(t.id)).is_active === before.is_active, 'B1', 'self deactivation over REST is refused');
  });

  await step('B2 real campus data', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/campuses');
    await p.locator('#content tbody tr').first().click(); await wait(2000);
    let t = await text(p);
    chk(!/78%/.test(t), 'B2', 'no invented 78% academic score on campus overview');
    chk(/Results & open issues|Results And Open Issues/i.test(t) && /—/.test(t), 'B2', 'results card shows a dash');
    await p.locator('#content button.sg-stat-click').first().click(); await wait(2500);
    t = await text(p);
    const { data: stu } = await sb.from('students').select('full_name').eq('campus_id', NORTH).order('roll_no').limit(1);
    chk(!/Ayaan Tariq|Zara Siddiqui|Hamza Raza/.test(t), 'B2', 'no demo students');
    chk(t.includes(stu[0].full_name), 'B2', 'real student listed', stu[0].full_name);
    await p.locator('#content button:has-text("Attendance")').first().click(); await wait(2500);
    t = await text(p);
    chk(!/Sarah Ahmed|Usman Tariq|Areeba Khan|22 \/ 24/.test(t), 'B2', 'no demo diary or Zoom rows');
    chk(/No diary entries posted today/.test(t) && /No online classes recorded yet/.test(t), 'B2', 'empty states for diary and online classes');
  });

  await step('M5 attendance today', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/ops');
    chk(/13 of 15 students present/i.test(await text(p)), 'M5', 'today 13 of 15 present', (await text(p)).slice(0, 300));
  });

  await step('B3 announcement after rename', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/campuses');
    await p.locator('#content tbody tr').filter({ hasText: await cname(SOUTH) }).click(); await wait(1500);
    await p.locator('#content button:has-text("Edit Campus Info")').click(); await wait(900);
    await p.fill('#sg-ec-name', 'QA-Test South Renamed');
    await p.click('button:has-text("Save Campus Info")'); await wait(2500);
    await p.locator('#sidebar').getByText('Announcements').click(); await wait(2000);
    await p.locator('#content button:has-text("New Announcement")').click(); await wait(900);
    await p.fill('#sg-nt-title', 'QA-Test scoped after rename');
    await p.selectOption('#sg-nt-scope', { label: 'QA-Test South Renamed' });
    await p.click('button:has-text("Publish Announcement")'); await wait(900);
    chk((await p.locator('#sg-nt-title').isVisible()) && /details are required/i.test(await text(p, 'body')), 'm1', 'empty details: error shown, drawer stays open');
    chk(!/Announcement published/i.test(await text(p, 'body')), 'm1', 'empty details: no success toast');
    chk(!/not connected yet/i.test(await text(p, 'body')), 'm13', 'no "not connected yet" label');
    await p.fill('#sg-nt-body', 'QA body');
    await p.uncheck('#sg-nt-email');
    await p.click('button:has-text("Publish Announcement")'); await wait(3500);
    const { data } = await sb.from('notices').select('campus_id').eq('title', 'QA-Test scoped after rename');
    chk(data.length === 1 && data[0].campus_id === SOUTH, 'B3', 'stored against the renamed campus, not all campuses', JSON.stringify(data));
  });

  await step('M1 M2 replace with new person', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/staff');
    const admins = async () => (await sb.from('profiles').select('id,email').eq('campus_id', SOUTH).eq('role', 'admin').eq('is_active', true)).data;
    const before = await admins();
    await p.locator('#content button:has-text("Replace")').last().click(); await wait(1200);
    await p.locator('.drawer.open button:has-text("Add A New Person")').click();
    await p.fill('.drawer.open input[name=nname]', 'QA-Test Replacement Head');
    await p.fill('.drawer.open input[name=nemail]', 'qa-test-ex-replacement@ilmchain.test');
    await p.click('button[form=gs-rep-form]'); await wait(6000);
    const after = await admins();
    chk(before.length === 1 && after.length === 1 && after[0].email === 'qa-test-ex-replacement@ilmchain.test', 'M1', 'exactly one admin, the new one', JSON.stringify({ before, after }));
    chk((await prof(before[0].id))?.role === 'teacher', 'M1', 'previous admin is now a Teacher');
    chk(/Temporary password/i.test(await text(p, 'body')), 'M2', 'temporary password is shown');
  });

  await step('M1 replace by promotion, remove previous', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/staff');
    const before = (await sb.from('profiles').select('id').eq('campus_id', SOUTH).eq('role', 'admin')).data;
    await p.locator('#content button:has-text("Replace")').last().click(); await wait(1200);
    await p.locator('.drawer.open button:has-text("Promote Existing Staff")').click();
    const pid = await p.locator('.drawer.open select[name=pid]').inputValue();
    await p.selectOption('.drawer.open select[name=prev]', 'remove');
    await p.click('button[form=gs-rep-form]'); await wait(6000);
    const after = (await sb.from('profiles').select('id').eq('campus_id', SOUTH).eq('role', 'admin').eq('is_active', true)).data;
    chk(after.length === 1 && after[0].id === pid, 'M1', 'promoted person is the only admin', JSON.stringify({ before, after, pid }));
    chk(!(await prof(before[0].id)), 'M1', 'previous admin removed');
  });

  await step('M3 on leave, M7 email, m4 phone', async () => {
    const t = X.U.teacher;
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/staff');
    const row = () => p.locator('#content tr').filter({ hasText: t.email });
    await row().locator('button:has-text("Edit")').click(); await wait(1200);
    chk(await p.locator('.drawer.open input[name=email]').evaluate((e) => e.readOnly), 'M7', 'email is read-only when editing');
    await p.fill('.drawer.open input[name=phone]', 'abcdef');
    await p.click('button[form=gs-form]'); await wait(900);
    chk(/valid phone number/i.test(await text(p, '.drawer.open')), 'm4', 'letters refused in staff phone');
    let r = await api(p, 'PATCH', '/api/executive/staff', { id: t.id, phone: 'abcdef' });
    chk(r.status === 400, 'm4', 'API refuses letters in phone', r.status);
    await p.fill('.drawer.open input[name=phone]', '');
    await p.selectOption('.drawer.open select[name=status]', 'On Leave');
    await p.click('button[form=gs-form]'); await wait(3500);
    const row2 = await prof(t.id);
    chk(row2.is_active === true && row2.on_leave === true, 'M3', 'On Leave stored separately from access');
    await go(p, '/executive/staff');
    chk(/On Leave/.test((await row().innerText())), 'M3', 'directory shows On Leave after reload');
    const s = await login(X.A.slug, t.email);
    chk(/\/teacher/.test(s.p.url()), 'M3', 'person on leave can still sign in', s.p.url());
  });

  await step('new endpoints and guards', async () => {
    const [foreignCampus] = (await sb.from('campuses').select('id').eq('school_id', X.B.id)).data.map((c) => c.id);
    let s = await login(X.A.slug, X.U.group.email);
    let r = await api(s.p, 'GET', '/api/executive/campus-detail?campusId=' + NORTH);
    chk(r.status === 200 && r.json.students.length === 10, 'campus-detail', 'principal reads own campus', r.status);
    r = await api(s.p, 'GET', '/api/executive/campus-detail?campusId=' + foreignCampus);
    chk(r.status === 404, 'campus-detail', "another school's campus is 404", r.status);
    r = await api(s.p, 'GET', '/api/notices');
    chk(r.status === 403, 'notices-api', 'group gets 403', r.status);
    const anonCtx = await br.newContext();
    for (const u of ['/api/executive/campus-detail?campusId=' + NORTH, '/api/notices']) {
      const x = await anonCtx.request.get(L.APP + u);
      chk(x.status() === 401, 'anon', `${u.split('?')[0]} is 401 signed out`, x.status());
    }
    await sb.from('notices').insert([
      { school_id: S, campus_id: NORTH, title: 'QA-Test north parents', summary: 's', audience: 'Parents Only', event_date: '2026-12-16' },
      { school_id: X.B.id, campus_id: null, title: 'QA-Test other school', summary: 's', audience: 'Parents & Staff', event_date: '2026-12-16' },
    ]);
    for (const k of ['admin', 'accountant', 'teacher', 'parent']) {
      s = await login(X.A.slug, X.U[k].email);
      r = await api(s.p, 'GET', '/api/executive/campus-detail?campusId=' + NORTH);
      chk(r.status === 403, 'campus-detail', `${k} gets 403`, r.status);
      r = await api(s.p, 'GET', '/api/notices');
      if (k === 'admin') chk(r.status === 403, 'notices-api', 'admin gets 403', r.status);
      else chk(r.status === 200 && !r.json.notices.some((n) => n.title === 'QA-Test other school'), 'notices-api', `${k} sees nothing from another school`, JSON.stringify(r));
      if (k === 'parent') chk(r.json.notices.some((n) => n.title === 'QA-Test north parents'), 'notices-api', 'parent sees a notice scoped to their campus', JSON.stringify(r));
      await s.c.close();
    }
    const t = X.U.accountant;
    const c = anon();
    await c.auth.signInWithPassword({ email: t.email, password: X.password });
    await c.from('profiles').update({ on_leave: true }).eq('id', t.id);
    chk((await prof(t.id)).on_leave === false, 'guard', 'a user cannot set their own on_leave over REST');
  });

  await step('M4 delete and undo', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/staff');
    const t = X.U.teacher;
    const logs = async () => (await sb.from('notification_logs').select('id', { count: 'exact', head: true })).count;
    const n0 = await logs();
    const del = async () => {
      await p.locator('#content tr').filter({ hasText: t.email }).locator('button.gs-del').click(); await wait(900);
      await p.locator('button:visible', { hasText: 'Yes, Delete' }).click();
    };
    await del(); await wait(2000);
    chk((await prof(t.id))?.is_active === false, 'M4', 'access is off immediately after delete');
    await p.locator('button:visible', { hasText: 'Undo' }).last().click(); await wait(3000);
    chk((await prof(t.id))?.is_active === true, 'M4', 'Undo gives back the same account');
    const c = anon();
    chk(!(await c.auth.signInWithPassword({ email: t.email, password: X.password })).error, 'M4', 'old password still works');
    chk((await logs()) === n0, 'M4', 'Undo attempted no email');
    await wait(10000);
    chk(Boolean(await prof(t.id)), 'M4', 'account survives after the Undo window when Undo was used');
    await del(); await wait(14500);
    chk(!(await prof(t.id)), 'M4', 'without Undo the account is removed after the window');
  });

  await step('M6 staff attendance is shared', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/ops');
    await p.locator('#content button', { hasText: /^Staff$/ }).click(); await wait(1500);
    const group = p.locator('#content [role=radiogroup]').first();
    await group.locator('button.A').click(); await wait(3000);
    const { data } = await sb.from('staff_attendance').select('status').eq('school_id', S);
    chk(data?.length === 1 && data[0].status === 'A', 'M6', 'mark stored in the database', JSON.stringify(data));
    const s2 = await login(X.A.slug, X.U.group.email);
    await go(s2.p, '/executive/ops');
    await s2.p.locator('#content button', { hasText: /^Staff$/ }).click(); await wait(2500);
    chk((await s2.p.locator('#content [role=radiogroup] button.A.on').count()) === 1, 'M6', 'second browser shows the mark');
  });

  await step('M8 purchase date, m5 decimals', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/finance');
    await p.locator('#content button:has-text("Add Expense")').click(); await wait(900);
    await p.fill('#sg-exp-amt', '99.9');
    await p.click('button:has-text("Save Expense")'); await wait(900);
    chk(/valid expense amount/i.test(await text(p, 'body')), 'm5', 'decimal amount refused');
    await p.selectOption('#sg-exp-type', 'CapEx');
    await p.fill('#sg-exp-amt', '7777');
    await p.fill('#sg-exp-date', '2026-11-12');
    await p.fill('#sg-exp-desc', 'QA-Test November chairs');
    await p.click('button:has-text("Save Expense")'); await wait(3500);
    const r = await api(p, 'GET', '/api/executive/expenses');
    const row = r.json?.expenses?.find((e) => e.desc === 'QA-Test November chairs');
    chk(row?.date === '2026-11-12', 'M8', 'purchase keeps its November date', JSON.stringify(row));
  });

  await step('M9 M10 m6 API rules', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    const head = (await sb.from('campuses').select('head_name').eq('id', NORTH).single()).data.head_name;
    await sb.from('campuses').update({ head_name: 'QA-Test Head Keep' }).eq('id', NORTH);
    let r = await api(p, 'PATCH', '/api/executive/campuses', { campusId: NORTH, city: 'Karachi' });
    chk(r.status === 200 && (await sb.from('campuses').select('head_name').eq('id', NORTH).single()).data.head_name === 'QA-Test Head Keep', 'M10', 'PATCH without head_name keeps the head');
    await sb.from('campuses').update({ head_name: head }).eq('id', NORTH);
    r = await api(p, 'POST', '/api/executive/expenses', { campus_id: NORTH, category: 'Water', description: 'x', amount: 99999999999 });
    chk(r.status === 400, 'm6', 'huge amount is 400', r.status);
    r = await api(p, 'POST', '/api/executive/notices', { title: 12345, summary: 'x', notify: false });
    chk(r.status === 400, 'm6', 'numeric notice title is 400', r.status);
    r = await api(p, 'POST', '/api/executive/staff', { full_name: 12345, email: 'qa-test-num@ilmchain.test', campus_id: NORTH, notify: false });
    chk(r.status === 400, 'm6', 'numeric staff name is 400', r.status);
    r = await api(p, 'PATCH', '/api/executive/issues', { id: 'not-a-uuid', status: 'Open' });
    chk(r.status === 400 && !/uuid/i.test(r.json?.error || ''), 'm6', 'bad issue id is 400 without database text', JSON.stringify(r));
    const f = (await sb.from('schools').select('features').eq('id', S).single()).data.features;
    await sb.from('schools').update({ features: { ...f, complaints: false, expenses: false } }).eq('id', S);
    r = await api(p, 'GET', '/api/executive/issues');
    chk(r.status === 200 && r.json.issues.length === 0, 'M9', 'complaints off: no issues returned');
    const { data: iss } = await sb.from('issues').select('id').eq('school_id', S).limit(1);
    r = await api(p, 'PATCH', '/api/executive/issues', { id: iss[0].id, status: 'Open', notify: false });
    chk(r.status === 403, 'M9', 'complaints off: reply is 403', r.status);
    r = await api(p, 'POST', '/api/executive/expenses', { campus_id: NORTH, category: 'Water', description: 'x', amount: 10 });
    chk(r.status === 403, 'M9', 'expenses off: create is 403', r.status);
    r = await api(p, 'GET', '/api/executive/expenses');
    chk(r.status === 200 && r.json.expenses.length === 0, 'M9', 'expenses off: nothing returned');
    await sb.from('schools').update({ features: f }).eq('id', S);
  });

  await step('m7 m8 m9 issues page', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/ops');
    await p.locator('#content button', { hasText: /^Issues/ }).click(); await wait(1500);
    const t = await text(p);
    chk(!/To Executive/i.test(t), 'm8', 'no positional "To Executive" tag');
    chk(!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i.test(t), 'm9', 'no raw UUID references');
    const { data } = await sb.from('issues').select('status').eq('school_id', S);
    const open = data.filter((x) => x.status !== 'Resolved').length;
    const m = t.match(/Open issues\s*(\d+)\s*(\d+) student\/parent · (\d+) staff/i);
    chk(m && +m[1] === open && +m[2] + +m[3] === open, 'm7', 'open sub-counts add up', m ? m[0] : t.slice(0, 300));
  });

  await step('m2 m3 profile', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await sb.from('profiles').update({ phone: '+92 300 1234567' }).eq('id', X.U.group.id);
    await go(p, '/executive/settings');
    await p.fill('#content input[placeholder="+92 300 000 0000"]', '');
    await p.locator('#content button:has-text("Save Changes")').click(); await wait(3000);
    chk((await prof(X.U.group.id)).phone === '', 'm3', 'phone can be cleared');
    const b = await text(p, 'body');
    chk(/Profile updated/i.test(b) && !/Account settings saved/i.test(b), 'm2', 'one success toast');
    const w = await p.locator('#content .card').evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().width)));
    chk(new Set(w).size === 1, 'm12', 'settings cards share one width', JSON.stringify(w));
  });

  await step('m10 m11 layout', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await p.setViewportSize({ width: 1024, height: 900 });
    for (const path of ['/executive/campuses', '/executive/staff']) {
      await go(p, path);
      const over = await p.locator('#content .table-wrap').evaluateAll((es) => es.map((e) => e.scrollWidth - e.clientWidth));
      chk(over.every((x) => x <= 2), 'm10', `${path} tables fit at 1024`, JSON.stringify(over));
    }
  });

  await step('m14 bell survives reload', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    const unread = () => p.locator('#bell-menu').evaluate((e) => (e.textContent.match(/\((\d+) unread\)/) || [0, '0'])[1]);
    const before = await unread();
    await p.locator('#bell-wrap > button').click(); await wait(700);
    await p.keyboard.press('Escape'); await wait(2000);
    await p.reload({ waitUntil: 'networkidle' }); await wait(4000);
    chk(before !== '0' && (await unread()) === '0', 'm14', 'read state persists after reload', before);
  });

  await step('announcements reach other roles', async () => {
    await sb.from('notices').insert([
      { school_id: S, campus_id: null, title: 'QA-Test for parents', summary: 's', audience: 'Parents Only', event_date: '2026-12-16' },
      { school_id: S, campus_id: null, title: 'QA-Test staff only', summary: 's', audience: 'All Staff', event_date: '2026-12-16' },
    ]);
    let s = await login(X.A.slug, X.U.parent.email);
    let t = await s.p.locator('#bell-menu').textContent();
    chk(t.includes('QA-Test for parents') && !t.includes('QA-Test staff only'), 'notices', 'parent bell: parent notice only', t.slice(0, 300));
    const c = anon();
    await c.auth.signInWithPassword({ email: X.U.parent.email, password: X.password });
    const { data } = await c.from('notices').select('title').eq('title', 'QA-Test staff only');
    chk((data || []).length === 0, 'notices', 'parent cannot read a staff-only notice over REST');
    s = await login(X.A.slug, X.U.accountant.email);
    t = await s.p.locator('#bell-menu').textContent();
    chk(t.includes('QA-Test staff only') && !t.includes('QA-Test for parents'), 'notices', 'accountant bell: staff notice only', t.slice(0, 300));
  });

  await step('earlier month revenue', async () => {
    const { data } = await sb.from('fee_challans').select('paid_pkr').eq('school_id', S).eq('billing_month', '2026-11');
    const nov = data.reduce((a, x) => a + Number(x.paid_pkr), 0);
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/finance');
    const r = await api(p, 'GET', '/api/executive/overview');
    const api_nov = r.json.campusStats.reduce((a, c) => a + c.months.find((m) => m.m === '2026-11').collected, 0);
    chk(nov > 0 && api_nov === nov, 'months', 'November collections come from the vouchers', `${api_nov} vs ${nov}`);
    await p.locator('#content [aria-label="Select month"]').first().click(); await wait(700);
    await p.locator('button:visible', { hasText: /^Nov/ }).last().click(); await wait(1500);
    const t = await text(p);
    chk(t.includes(nov.toLocaleString('en-US')), 'months', 'Fees page shows November revenue', t.slice(0, 500));
  });

  await step('one campus principal sees all pages', async () => {
    const f = (await sb.from('schools').select('features').eq('id', X.B.id).single()).data.features;
    await sb.from('schools').update({ features: { ...f, campuses: false } }).eq('id', X.B.id);
    const { p } = await login(X.B.slug, X.U.groupB.email);
    const side = await text(p, '#sidebar');
    for (const n of ['Overview', 'Campus Selector', 'Staff Directory', 'Fees And Expenses', 'Attendance And Issues', 'Complaints And Feedback', 'Announcements', 'How To Use'])
      chk(side.includes(n), '1-campus', `sidebar has ${n}`);
    chk(!/pages? hidden/.test(side), '1-campus', 'no "pages hidden" note');
    chk(/1 Campus ·/.test(side), '1-campus', 'pill says "1 Campus"', side.slice(0, 120));
    for (const u of ['', '/campuses', '/staff', '/finance', '/ops', '/complaints', '/notices', '/guides']) {
      await go(p, '/executive' + u);
      chk(new URL(p.url()).pathname === '/executive' + u && !(await p.locator('[data-feature-off]').count()), '1-campus', `/executive${u} opens`);
    }
    const fa = (await sb.from('schools').select('features').eq('id', S).single()).data.features;
    await sb.from('schools').update({ features: { ...fa, campuses: false } }).eq('id', S);
    const s2 = await login(X.A.slug, X.U.group.email);
    chk(/pages hidden/.test(await text(s2.p, '#sidebar')), '1-campus', 'a two-campus school with the switch off stays gated');
    await sb.from('schools').update({ features: fa }).eq('id', S);
  });

  await br.close();
  console.log(`\nSUMMARY ex-fixes: pass=${pass} fail=${fail}`);
})();
