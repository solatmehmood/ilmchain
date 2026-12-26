const K = require('./lib.cjs'); const S = K.suite('shell');
const NAV = ['Overview And Session', 'School Setup', 'Staff', 'Students And Admissions', 'Sibling Links', 'Promotion', 'Alumni', 'Attendance', 'Timetable', 'Syllabus', 'Online Classes', 'Tests And Exams', 'Results', 'Parent Meetings (PTM)', 'School Reports', 'Expenses And Assets', 'Complaints And Feedback', 'How To Use'];
const h1 = (p) => p.locator('#content h1').first().innerText();
(async () => {
  const U = K.users(); const { p, log, ctx } = await K.session(U.admin);
  await S.t('AD-SHL-01', 'Smoke', 'Sign in as School Admin', 'Lands on /admin; school, campus and session shown in the sidebar', async () => {
    K.ok(new URL(p.url()).pathname === '/admin', 'at ' + p.url()); await K.go(p, '/admin');
    const a = await p.locator('aside').first().innerText(); for (const x of ['City Grammar School', 'Gulberg Campus', (await K.sessionId()).name]) K.ok(a.includes(x), 'sidebar missing ' + x);
  });
  await S.t('AD-SHL-02', 'Security', 'Sign in with a wrong password', 'Stays on login with an error in the card', async () => {
    const c = await (await ctx.browser()).newContext(); const q = await c.newPage(); await q.goto(K.APP + '/qa-citygrammar/login', { waitUntil: 'networkidle' });
    await q.fill('input[type=email]', U.admin); await q.fill('input[type=password]', 'nope-12345'); await q.keyboard.press('Enter'); await K.w(2500);
    K.ok(q.url().includes('/login'), 'left the login page'); K.ok(/invalid|incorrect/i.test(await q.locator('body').innerText()), 'no error text'); await c.close();
  });
  await S.t('AD-SHL-03', 'Security', 'Sign in on this school with another school’s admin', 'Refused', async () => {
    const c = await (await ctx.browser()).newContext(); const q = await c.newPage(); await q.goto(K.APP + '/qa-citygrammar/login', { waitUntil: 'networkidle' });
    await q.fill('input[type=email]', U.otherAdmin); await q.fill('input[type=password]', K.L.TP); await q.keyboard.press('Enter'); await K.w(3000);
    K.ok(q.url().includes('/login'), 'signed in at ' + q.url()); await c.close();
  });
  await S.t('AD-SHL-04', 'Security', 'Open /admin/students signed out, then call the students API', 'Sent to login; API answers 401', async () => {
    const c = await (await ctx.browser()).newContext(); const q = await c.newPage(); await q.goto(K.APP + '/admin/students', { waitUntil: 'networkidle' });
    K.ok(/login/.test(q.url()), 'at ' + q.url()); const r = await c.request.get(K.APP + '/api/admin/students'); K.eq(r.status(), 401, 'status'); await c.close();
  });
  await S.t('AD-SHL-05', 'Security', 'Accountant opens /admin and calls admin APIs', 'No admin page; admin-only API answers 403', async () => {
    const a = await K.session(U.accountant); await a.p.goto(K.APP + '/admin/setup', { waitUntil: 'networkidle' }); await K.w(1500);
    K.ok(!new URL(a.p.url()).pathname.startsWith('/admin') || !/School Setup/.test(await a.p.locator('body').innerText()), 'accountant sees School Setup at ' + a.p.url());
    for (const [m, u] of [['POST', '/api/admin/classes'], ['PATCH', '/api/admin/session'], ['PUT', '/api/admin/subjects'], ['POST', '/api/admin/class-subjects'], ['POST', '/api/admin/students'], ['POST', '/api/admin/families']]) { const r = await a.ctx.request.fetch(K.APP + u, { method: m, data: {} }); K.ok([401, 403].includes(r.status()), m + ' ' + u + ' ' + r.status()); }
    await a.ctx.close();
  });
  await S.t('AD-SHL-06', 'Smoke', 'Click every sidebar item', 'Each opens its own page with a heading; no console errors or failed requests', async () => {
    await K.go(p, '/admin'); log.console.length = 0; log.net.length = 0; const seen = new Set();
    for (const n of NAV) { const link = p.locator('aside a.nav-item').filter({ hasText: n }).first(); const href = await link.getAttribute('href'); await link.click(); await p.waitForURL((u) => u.pathname === href, { timeout: 15000 }); await p.locator('#content h1').first().waitFor(); await K.w(500); const t = href === '/admin' ? 'overview' : await h1(p); K.ok(!seen.has(t), n + ' shows the same page as another item'); seen.add(t); }
    K.ok(!log.console.length, 'console: ' + log.console[0]); K.ok(!log.net.length, 'requests: ' + log.net[0]);
  });
  const unmarkedNow = async () => { const sid = await K.school(), cid = await K.campus(); const cls = K.must(await K.sb.from('classes_sections').select('id,grade,section').eq('campus_id', cid).eq('session_id', (await K.sessionId()).id), 'cls'); const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date()); const att = K.must(await K.sb.from('attendance').select('student_id, students(class_id)').eq('school_id', sid).eq('campus_id', cid).eq('att_date', today), 'att'); const done = new Set(att.map((a) => a.students.class_id)); return cls.filter((c) => !done.has(c.id)).length; };
  await S.t('AD-SHL-07', 'Regression', 'Open the bell', 'Unmarked-sections item counts only sections with no attendance today (database)', async () => {
    await K.go(p, '/admin'); await p.locator('[aria-label=Notifications]').click(); await K.w(800); const txt = await p.locator('.menu-wrap', { hasText: 'Notifications' }).last().innerText();
    const n = await unmarkedNow(); const m = txt.match(/(\d+) sections? not marked today/); K.eq(m ? +m[1] : 0, n, 'unmarked sections'); await p.keyboard.press('Escape'); return `${n} unmarked`;
  });
  await S.t('AD-SHL-08', 'Regression', 'Click the attendance notification', 'Attendance page opens', async () => {
    await K.go(p, '/admin'); await p.locator('[aria-label=Notifications]').click(); await K.w(600); await p.getByText(/sections? not marked today/).first().click(); await p.waitForURL(/\/admin\/attendance/, { timeout: 10000 });
  });
  await S.t('AD-SHL-09', 'Regression', 'Mark All Read, then reload', 'Unread badge gone and stays gone', async () => {
    await K.go(p, '/admin'); await p.locator('[aria-label=Notifications]').click(); await K.w(600); const b = p.getByText('Mark All Read'); if (await b.isVisible()) await b.click(); await K.w(1500); await K.go(p, '/admin'); await p.locator('[aria-label=Notifications]').click(); await K.w(600);
    K.ok(!/\(\d+ unread\)/.test(await p.locator('.menu-wrap', { hasText: 'Notifications' }).last().innerText()), 'still unread after reload'); await p.keyboard.press('Escape');
  });
  const cmd = async (label) => { await K.go(p, '/admin'); await p.keyboard.press('Control+k'); await p.locator('#cmdk').waitFor(); await p.locator('#cmdk input').fill(label); await K.w(400); await p.keyboard.press('Enter'); await K.w(1200); };
  await S.t('AD-SHL-10', 'Regression', 'Quick search: pick each page by name', 'That page opens', async () => {
    const hrefs = await p.locator('aside a.nav-item').evaluateAll((a) => a.map((e) => [e.innerText.split('\n')[0].trim(), e.getAttribute('href')]));
    const bad = []; for (const [n, h] of hrefs) { await cmd(n); if (new URL(p.url()).pathname !== h) bad.push(`${n} -> ${new URL(p.url()).pathname}`); } K.ok(!bad.length, bad.join('; '));
  });
  await S.t('AD-SHL-11', 'Regression', 'Quick search: run each quick action', 'Each opens its own form in a drawer', async () => {
    await K.go(p, '/admin'); await p.keyboard.press('Control+k'); await K.w(500); const acts = await p.locator('#cmdk').evaluate((el) => el.innerText.split(/ACTIONS/i)[1].split('\n').map((x) => x.trim()).filter((x) => x && x !== 'Quick action' && !/navigate|select|close|Esc|↵|↑|open/i.test(x) && x !== x.toUpperCase())); await p.keyboard.press('Escape');
    const got = [], bad = []; for (const a of acts) { await cmd(a); const d = p.locator('.drawer, [role=dialog]').last(); if (await d.isVisible()) { got.push(`${a} = ${(await d.innerText()).split('\n')[0]}`); await p.keyboard.press('Escape'); } else bad.push(a); }
    K.ok(!bad.length, 'no form for: ' + bad.join(', ')); return got.join('; ');
  });
  await S.t('AD-SHL-12', 'Regression', 'Collapse the sidebar and expand it again', 'Sidebar hides and returns; page stays usable', async () => {
    await K.go(p, '/admin'); const left = () => p.evaluate(() => document.querySelector('#content').getBoundingClientRect().left); const a = await left(); await p.locator('.menu-toggle').click(); await K.w(700); const b = await left(); await p.locator('.menu-toggle').click(); await K.w(700); K.ok(b < a, `content did not move (${a} to ${b})`); K.eq(Math.round(await left()), Math.round(a), 'restored position');
  });
  await S.t('AD-SHL-13', 'Smoke', 'Open the assistant button', 'Chat panel opens and closes', async () => {
    await K.go(p, '/admin'); await p.getByText('Ask Mushir').click(); await K.w(700); K.ok(await p.locator('textarea, input[placeholder*="Ask" i], input[placeholder*="message" i]').last().isVisible(), 'no chat input'); await p.keyboard.press('Escape');
  });
  await S.t('AD-SHL-14', 'Security', 'Profile menu > Logout, then press Back', 'Login page; no admin page or data after Back', async () => {
    const a = await K.session(U.admin); await K.go(a.p, '/admin/students'); await a.p.locator('.menu-btn').click(); await a.p.locator('.menu-item', { hasText: 'Logout' }).click(); await a.p.waitForURL(/login/, { timeout: 15000 });
    await a.p.goBack(); await K.w(2500); const r = await a.ctx.request.get(K.APP + '/api/admin/students'); K.eq(r.status(), 401, 'API after logout'); await K.go(a.p, '/admin/students'); K.ok(/login/.test(a.p.url()), 'at ' + a.p.url()); await a.ctx.close();
  });
  await S.done(); process.exit(0);
})();
