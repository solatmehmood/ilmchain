// Executive Principal security + cross-role + guard checks against the local Supabase fixture (run after ex-setup.cjs, restore the DB afterwards).
// Usage: SA_OUT=<scratch with ex.json> APP_URL=http://localhost:3013 node scripts/qa-knowledge/ex-sec.cjs
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { sb } = L;
const { createClient } = require(path.join(L.WEB, 'node_modules/@supabase/supabase-js'));
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ex.json'), 'utf8'));
const { chromium } = require(L.PW);
const [C1, C2] = X.A.campuses, S = X.A.id;
const out = (lvl, sec, msg) => console.log(`${lvl} [${sec}] ${msg}`);
const chk = (cond, sec, pass, fail) => out(cond ? 'PASS' : 'FINDING', sec, cond ? pass : fail);
let br;
async function login(email, password = X.password, slug = X.A.slug) {
  const c = await br.newContext({ viewport: { width: 1440, height: 1000 } }), p = await c.newPage(); p.setDefaultTimeout(12000);
  await p.goto(`${L.APP}/${slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(300); if (await p.inputValue('input[type=email]') === email) break; }
  await p.fill('input[type=password]', password); await p.keyboard.press('Enter');
  await p.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 }); await p.waitForTimeout(2200);
  return { c, p };
}
const call = (c, method, route, data) => c.request.fetch(`${L.APP}/api/${route}`, { method, data: data === undefined ? undefined : data, headers: { 'Content-Type': 'application/json' }, failOnStatusCode: false, maxRedirects: 0 });
async function userClient(email) { const k = createClient(L.SUPA, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } }); const r = await k.auth.signInWithPassword({ email, password: X.password }); if (r.error) throw new Error(email + ' ' + r.error.message); return k; }
const step = async (name, fn) => { if (process.env.STEPS && !new RegExp(process.env.STEPS).test(name)) return; console.log(`\n----- ${name}`); try { await fn(); } catch (e) { out('NOT-RUN', name, String(e.message).split('\n').slice(0, 4).join(' | ')); } };
(async () => {
  br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = {};
  for (const r of ['group', 'admin', 'admin2', 'accountant', 'teacher', 'parent']) ctx[r] = await login(X.U[r].email);
  ctx.anon = { c: await br.newContext() };
  const G = ctx.group.c, p = ctx.group.p;

  await step('role x route grid', async () => {
    const R = ['campuses', 'issues', 'notices', 'overview', 'staff', 'expenses'].map(x => 'executive/' + x);
    let n = 0, five = [];
    for (const route of R) for (const m of ['GET', 'POST', 'PATCH', 'DELETE', 'PUT']) {
      const cells = [];
      for (const role of ['anon', 'group', 'admin', 'accountant', 'teacher', 'parent']) {
        const r = await call(ctx[role].c, m, route, m === 'GET' || m === 'DELETE' ? undefined : {}); n++;
        cells.push(`${role}=${r.status()}`); if (r.status() >= 500) five.push(`${m} ${route} as ${role}`);
        if (role === 'anon' && r.status() < 300) out('FINDING', 'grid', `${m} ${route} is open to anonymous`);
        if (['accountant', 'teacher', 'parent'].includes(role) && r.status() < 300) out('FINDING', 'grid', `${m} ${route} is open to ${role}`);
      }
      out('INFO', 'grid', `${m.padEnd(6)} ${route.padEnd(20)} ${cells.join(' ')}`);
    }
    chk(!five.length, 'grid', `${n} calls, no 5xx`, '5xx: ' + five.join('; '));
  });
  await step('page route x role', async () => {
    for (const role of ['admin', 'accountant', 'teacher', 'parent']) for (const u of ['', '/campuses', '/staff', '/finance', '/ops', '/complaints', '/notices', '/guides', '/settings']) {
      const r = await call({ request: ctx[role].c.request }, 'GET', '').catch(() => null);
      const g = await ctx[role].c.request.get(L.APP + '/executive' + u, { maxRedirects: 0, failOnStatusCode: false });
      chk(g.status() >= 300 && g.status() < 400, 'pages', `${role} /executive${u} -> ${g.status()} ${g.headers().location || ''}`, `${role} got ${g.status()} on /executive${u}`);
    }
  });
  await step('tenant isolation via API', async () => {
    for (const [r, key] of [['issues', 'issues'], ['notices', 'notices'], ['staff', 'staff'], ['overview', 'campuses'], ['campuses', 'campuses']]) {
      const t = await (await call(G, 'GET', 'executive/' + r)).text();
      chk(!/FOREIGN|qa-test-ex-teacher-b|QA-Test Foreign/.test(t), 'idor', `GET ${r}: no school B data`, `GET ${r} leaks school B data`);
    }
    let x = await call(G, 'PATCH', 'executive/issues', { id: X.foreignIssue, status: 'Resolved', official_response: 'hacked', notify: false });
    let row = (await sb.from('issues').select('status,official_response').eq('id', X.foreignIssue).single()).data;
    chk(x.status() >= 400 && row.status === 'Open' && !row.official_response, 'idor', `PATCH foreign issue -> ${x.status()}, row untouched`, `PATCH foreign issue -> ${x.status()}, row ${JSON.stringify(row)}`);
    x = await call(G, 'PATCH', 'executive/staff', { id: X.U.teacherB.id, full_name: 'hacked' });
    row = (await sb.from('profiles').select('full_name').eq('id', X.U.teacherB.id).single()).data;
    chk(x.status() >= 400 && row.full_name !== 'hacked', 'idor', `PATCH foreign staff -> ${x.status()}`, `PATCH foreign staff -> ${x.status()} ${JSON.stringify(row)}`);
    x = await call(G, 'DELETE', 'executive/staff?id=' + X.U.teacherB.id);
    row = (await sb.from('profiles').select('id').eq('id', X.U.teacherB.id).maybeSingle()).data;
    chk(x.status() >= 400 && row, 'idor', `DELETE foreign staff -> ${x.status()}`, `DELETE foreign staff -> ${x.status()}`);
    x = await call(G, 'PATCH', 'executive/campuses', { campusId: X.B.campuses[0], name: 'hacked' });
    chk(x.status() >= 400, 'idor', `PATCH foreign campus -> ${x.status()}`, `PATCH foreign campus -> ${x.status()}`);
    x = await call(G, 'POST', 'executive/notices', { title: 'x', summary: 'x', campus_id: X.B.campuses[0], notify: false });
    chk(x.status() === 403, 'idor', 'POST notice to foreign campus -> 403', `POST notice to foreign campus -> ${x.status()}`);
    x = await call(G, 'POST', 'executive/expenses', { campus_id: X.B.campuses[0], category: 'x', description: 'x', amount: 5 });
    chk(x.status() === 403, 'idor', 'POST expense to foreign campus -> 403', `POST expense to foreign campus -> ${x.status()}`);
    x = await call(G, 'POST', 'executive/notices', { title: 'QA-Test tamper', summary: 'x', school_id: X.B.id, notify: false });
    row = (await sb.from('notices').select('school_id').eq('title', 'QA-Test tamper').maybeSingle()).data;
    chk(!row || row.school_id === S, 'idor', 'school_id in body is ignored', 'notice written into school B via body school_id');
    x = await call(G, 'PATCH', 'executive/staff', { id: X.U.teacher.id, role: 'superadmin' });
    chk(x.status() === 400, 'escalation', 'API refuses role=superadmin', `API role=superadmin -> ${x.status()}`);
  });
  await step('input validation via API', async () => {
    const cases = [
      ['campus rename keeps head_name', async () => { await sb.from('campuses').update({ head_name: 'QA-Test Keep Me' }).eq('id', C1); const r = await call(G, 'PATCH', 'executive/campuses', { campusId: C1, city: 'QA-Test City 2' }); const h = (await sb.from('campuses').select('head_name').eq('id', C1).single()).data.head_name; chk(h === 'QA-Test Keep Me', 'api', 'PATCH city only keeps head_name', `PATCH {city} only (${r.status()}) wiped campuses.head_name to ${JSON.stringify(h)}`); }],
      ['malformed id', async () => { const r = await call(G, 'PATCH', 'executive/issues', { id: 'not-a-uuid', status: 'Open' }); const t = await r.text(); chk(r.status() < 500 && !/uuid|syntax/i.test(t), 'api', `malformed issue id -> ${r.status()} clean`, `malformed issue id -> ${r.status()} raw DB error returned to client: ${t.slice(0, 200)}`); }],
      ['impossible date', async () => { const r = await call(G, 'POST', 'executive/expenses', { campus_id: C1, category: 'Utilities', description: 'QA-Test bad date', amount: 5, date: '2026-13-45' }); chk(r.status() === 400, 'api', 'date 2026-13-45 -> 400', `date 2026-13-45 -> ${r.status()} ${(await r.text()).slice(0, 200)}`); }],
      ['int overflow', async () => { const r = await call(G, 'POST', 'executive/expenses', { campus_id: C1, category: 'Utilities', description: 'QA-Test overflow', amount: 99999999999 }); chk(r.status() === 400, 'api', 'amount > int4 -> 400', `amount 99999999999 -> ${r.status()} ${(await r.text()).slice(0, 200)}`); }],
      ['wrong type', async () => { const r = await call(G, 'POST', 'executive/notices', { title: 123, summary: ['a'] }); chk(r.status() < 500, 'api', `numeric title -> ${r.status()}`, `numeric title -> ${r.status()} (unhandled)`); }],
      ['wrong type staff', async () => { const r = await call(G, 'POST', 'executive/staff', { full_name: 5, email: {} }); chk(r.status() < 500, 'api', `numeric staff name -> ${r.status()}`, `numeric staff name -> ${r.status()} (unhandled)`); }],
      ['parallel same POST', async () => { const b = { full_name: 'QA-Test Race', email: 'qa-test-ex-race@ilmchain.test', role: 'teacher', campus_id: C1, notify: false }; const rs = await Promise.all([1, 2, 3, 4, 5].map(() => call(G, 'POST', 'executive/staff', b))); const n = (await sb.from('profiles').select('id').eq('email', b.email)).data.length; chk(n === 1, 'api', '5 parallel staff POSTs -> 1 account', `5 parallel staff POSTs -> ${n} accounts (${rs.map(r => r.status()).join(',')})`); }],
    ];
    for (const [, f] of cases) await f();
  });
  await step('deactivated staff via Supabase REST', async () => {
    const k = await userClient(X.U.teacher.email);
    const r = await call(G, 'PATCH', 'executive/staff', { id: X.U.teacher.id, is_active: false });
    out('INFO', 'deactivated', `principal deactivates teacher -> ${r.status()}`);
    const read = await k.from('students').select('full_name,guardian_email');
    chk(!read.data || read.data.length === 0, 'deactivated', 'deactivated teacher cannot read students with a live token', `deactivated teacher still reads ${read.data?.length} students (names + guardian emails) with their existing token`);
    const up = await k.from('profiles').update({ is_active: true }).eq('id', X.U.teacher.id).select('is_active');
    const now = (await sb.from('profiles').select('is_active').eq('id', X.U.teacher.id).single()).data.is_active;
    chk(now === false, 'deactivated', 'deactivated teacher cannot re-activate themselves', `deactivated teacher RE-ACTIVATED THEMSELVES with one REST call (update profiles set is_active=true); error=${up.error?.message || 'none'}`);
    await sb.from('profiles').update({ is_active: true }).eq('id', X.U.teacher.id);
  });
  await step('escalation via Supabase REST', async () => {
    const g = await userClient(X.U.group.email);
    let u = await g.from('profiles').update({ role: 'superadmin' }).eq('id', X.U.teacher.id);
    chk(!!u.error, 'escalation', 'group cannot set role=superadmin via REST', 'group set role=superadmin via REST');
    u = await g.from('profiles').update({ school_id: X.B.id }).eq('id', X.U.teacher.id);
    chk(!!u.error, 'escalation', 'group cannot move a profile to school B via REST', 'group moved a profile to school B');
    const b = await g.from('issues').select('id').eq('school_id', X.B.id);
    chk(!b.data?.length, 'escalation', 'group cannot read school B issues via REST', 'group reads school B issues');
    const s = await g.from('schools').update({ plan: 'Enterprise' }).eq('id', S).select();
    chk(!s.data?.length, 'escalation', 'group cannot change own school plan via REST', 'group changed own plan via REST');
  });
  await step('cross-role visibility', async () => {
    let r = await call(G, 'POST', 'executive/notices', { title: 'QA-Test cross South', summary: 'south only', campus_id: C2, audience: 'All Staff', notify: false });
    const a1 = await (await call(ctx.admin.c, 'GET', 'executive/notices')).text(), a2 = await (await call(ctx.admin2.c, 'GET', 'executive/notices')).text();
    chk(a2.includes('QA-Test cross South') && !a1.includes('QA-Test cross South'), 'cross', `South notice: admin South sees it, admin North does not`, `South notice (${r.status()}): adminSouth=${a2.includes('QA-Test cross South')} adminNorth=${a1.includes('QA-Test cross South')}`);
    const id = (await sb.from('issues').select('id').eq('subject', 'QA-Test Gate congestion').single()).data.id;
    await call(G, 'PATCH', 'executive/issues', { id, status: 'Resolved', official_response: 'QA-Test visible reply', notify: false });
    const ad = await (await call(ctx.admin.c, 'GET', 'executive/issues')).text(), pa = await (await call(ctx.parent.c, 'GET', 'parent/feedback')).text(), ad2 = await (await call(ctx.admin2.c, 'GET', 'executive/issues')).text();
    chk(ad.includes('QA-Test visible reply'), 'cross', 'Campus admin sees the Executive reply', 'Campus admin does not see the Executive reply');
    chk(pa.includes('QA-Test visible reply'), 'cross', 'Reporting parent sees the Executive reply', 'Reporting parent does not see the Executive reply: ' + pa.slice(0, 250));
    chk(!ad2.includes('QA-Test Gate congestion'), 'cross', 'Other campus admin does not see the North issue', 'Other campus admin sees the North issue');
    r = await call(G, 'POST', 'executive/expenses', { campus_id: C1, category: 'Utilities', description: 'QA-Test cross expense', amount: 777, date: X.today });
    const e1 = await (await call(ctx.admin.c, 'GET', 'admin/expenses-assets')).text(), e2 = await (await call(ctx.admin2.c, 'GET', 'admin/expenses-assets')).text();
    chk(e1.includes('QA-Test cross expense') && !e2.includes('QA-Test cross expense'), 'cross', 'Executive expense reaches only that campus admin', `expense: adminNorth=${e1.includes('QA-Test cross expense')} adminSouth=${e2.includes('QA-Test cross expense')} (${e1.slice(0, 200)})`);
  });
  await step('stored XSS', async () => {
    const pay = '<img src=x onerror="window.__qaXss=1">QA-Test xss';
    await call(G, 'POST', 'executive/notices', { title: pay, summary: pay, audience: 'All Staff', notify: false });
    await call(G, 'POST', 'executive/staff', { full_name: pay, email: 'qa-test-ex-xss@ilmchain.test', role: 'teacher', campus_id: C1, notify: false });
    const bad = [];
    for (const u of ['', '/campuses', '/staff', '/ops', '/notices', '/complaints']) { await p.goto(L.APP + '/executive' + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500); if (await p.evaluate(() => window.__qaXss || document.querySelector('img[src=x]') !== null)) bad.push(u || '/'); }
    chk(!bad.length, 'xss', 'payload stays text on 6 pages', 'payload rendered as HTML on: ' + bad.join(', '));
  });
  await step('delete staff + Undo (UI)', async () => {
    const email = 'qa-test-ex-undo@ilmchain.test';
    const cr = await (await call(G, 'POST', 'executive/staff', { full_name: 'QA-Test Undo Person', email, role: 'teacher', campus_id: C1, phone: '+92 300 1112233', notify: false })).json();
    const before = cr.staff, pw = cr.onboarding.tempPassword;
    await p.goto(L.APP + '/executive/staff', { waitUntil: 'networkidle' }); await p.waitForTimeout(2200);
    await p.locator('#content tr', { hasText: 'QA-Test Undo Person' }).first().locator('button:has-text("Delete")').click(); await p.waitForTimeout(900);
    const btns = await p.locator('button:visible', { hasText: /Delete/ }).allInnerTexts(); out('INFO', 'undo', 'delete dialog buttons: ' + JSON.stringify(btns.slice(-4)));
    await p.locator('button:visible', { hasText: /Yes, Delete|Delete Staff|Remove/ }).last().click(); await p.waitForTimeout(2200);
    let now = (await sb.from('profiles').select('id, is_active').eq('email', email).maybeSingle()).data;
    chk(now && now.is_active === false, 'undo', 'delete suspends the account for the Undo window', 'account is not suspended right after delete');
    await p.locator('#toasts button:has-text("Undo")').click(); await p.waitForTimeout(6000);
    now = (await sb.from('profiles').select('*').eq('email', email).maybeSingle()).data;
    out('INFO', 'undo', `before id=${before.id}; after ${JSON.stringify(now && { id: now.id, phone: now.phone, must: now.must_change_password })}`);
    chk(now && now.id === before.id, 'undo', 'Undo restored the same account', now ? 'Undo created a NEW account (different id)' : 'Undo restored nothing');
    const k = createClient(L.SUPA, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    chk(!(await k.auth.signInWithPassword({ email, password: pw })).error, 'undo', 'old password works after Undo', 'after Undo the old password no longer works, and no new password is shown');
    const logs = (await sb.from('notification_logs').select('status').eq('recipient', email)).data;
    chk(!logs.length, 'undo', 'Undo sent no credentials email', `Undo triggered ${logs.length} credentials email attempt(s) to the staff member (created with notify=false)`);
  });
  await step('replace admin: what the principal is told', async () => {
    await p.goto(L.APP + '/executive/staff', { waitUntil: 'networkidle' }); await p.waitForTimeout(2200);
    const before = (await sb.from('profiles').select('email').eq('campus_id', C2).eq('role', 'admin')).data.map(x => x.email);
    await p.locator('#content tr', { hasText: before[0] }).first().locator('button:has-text("Replace")').click(); await p.waitForTimeout(900);
    await p.locator('.drawer.open button:has-text("Add A New Person")').click().catch(() => {}); await p.waitForTimeout(300);
    await p.fill('#gs-rep-form input[name=nname]', 'QA-Test South Head New'); await p.fill('#gs-rep-form input[name=nemail]', 'qa-test-ex-repl3@ilmchain.test');
    const seen = new Set(), codes = [];
    const h = r => { if (r.url().includes('/api/executive/staff') && r.request().method() !== 'GET') codes.push(`${r.request().method()} ${r.status()}`); };
    p.on('response', h);
    await p.click('button[form=gs-rep-form]');
    for (let i = 0; i < 25; i++) { (await p.locator('#toasts > *').allInnerTexts()).forEach(t => seen.add(t.replace(/\s+/g, ' ').trim())); await p.waitForTimeout(250); }
    p.off('response', h);
    const after = (await sb.from('profiles').select('email').eq('campus_id', C2).eq('role', 'admin')).data.map(x => x.email);
    out('INFO', 'replace', `API calls: ${codes.join(' | ')}`); out('INFO', 'replace', `toasts seen: ${[...seen].join(' || ')}`); out('INFO', 'replace', `admins before ${JSON.stringify(before)} after ${JSON.stringify(after)}`);
  });
  await step('bell', async () => {
    await p.goto(L.APP + '/executive', { waitUntil: 'networkidle' }); await p.waitForTimeout(2200);
    const b = p.locator('.topbar [aria-label*="otification" i], .topbar .bell, .topbar button:has(.badge-dot)').first();
    const txt0 = (await p.locator('.topbar').innerText()).replace(/\s+/g, ' ');
    await b.click(); await p.waitForTimeout(700);
    const menu = (await p.locator('.topbar').innerText()).replace(/\s+/g, ' ');
    await p.keyboard.press('Escape'); await p.waitForTimeout(900);
    out('INFO', 'bell', `closed: "${txt0}" | open: "${menu}" | after close: "${(await p.locator('.topbar').innerText()).replace(/\s+/g, ' ')}"`);
  });
  await step('feature guards', async () => {
    const base = (await sb.from('schools').select('features').eq('id', S).single()).data.features;
    await sb.from('schools').update({ features: { ...base, complaints: false, guides: false, expenses: false } }).eq('id', S);
    const s = await login(X.U.group.email);
    out('INFO', 'features', 'sidebar with complaints/guides/expenses off: ' + (await s.p.locator('#sidebar').innerText()).replace(/\s+/g, ' '));
    for (const u of ['/complaints', '/guides']) { await s.p.goto(L.APP + '/executive' + u, { waitUntil: 'networkidle' }); await s.p.waitForTimeout(2000); const t = (await s.p.locator('#content').innerText()).replace(/\s+/g, ' ').slice(0, 260); chk(/turned off|not available|not included|disabled/i.test(t) || !s.p.url().includes(u), 'features', `${u} blocked by URL: ${t}`, `${u} opens by URL although the feature is off: ${t}`); }
    let r = await call(s.c, 'GET', 'executive/issues'); chk(r.status() === 200 && (await r.json()).issues.length === 0, 'features', 'GET issues returns nothing with complaints off', `GET executive/issues -> ${r.status()} with complaints turned off for the school`);
    r = await call(s.c, 'POST', 'executive/expenses', { campus_id: C1, category: 'Utilities', description: 'QA-Test feature off', amount: 5 }); chk(r.status() === 403, 'features', 'POST expense -> 403 with expenses off', `POST executive/expenses -> ${r.status()} with expenses turned off for the school`);
    await s.p.goto(L.APP + '/executive/ops', { waitUntil: 'networkidle' }); await s.p.waitForTimeout(2000);
    out('INFO', 'features', 'ops page with complaints off: ' + (await s.p.locator('#content').innerText()).replace(/\s+/g, ' ').slice(0, 400));
    await s.p.goto(L.APP + '/executive/finance', { waitUntil: 'networkidle' }); await s.p.waitForTimeout(2000);
    out('INFO', 'features', 'finance page with expenses off: ' + (await s.p.locator('#content').innerText()).replace(/\s+/g, ' ').slice(0, 500));
    await s.c.close();
    await sb.from('schools').update({ features: base }).eq('id', S);
  });
  await step('locked school', async () => {
    const orig = (await sb.from('schools').select('status,lockout_mode').eq('id', S).single()).data;
    const lk = await sb.from('schools').update({ status: 'Locked', lockout_mode: 'blur' }).eq('id', S); if (lk.error) throw new Error('lock: ' + lk.error.message);
    const s = await login(X.U.group.email);
    out('INFO', 'locked', 'landing: ' + s.p.url().replace(L.APP, '') + ' | ' + (await s.p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 500));
    for (const [m, route, body] of [['POST', 'executive/staff', { full_name: 'x', email: 'qa-test-ex-lock@ilmchain.test', role: 'teacher', campus_id: C1, notify: false }], ['POST', 'executive/notices', { title: 'x', summary: 'x', notify: false }], ['POST', 'executive/expenses', { campus_id: C1, category: 'x', description: 'x', amount: 5 }], ['PATCH', 'executive/campuses', { campusId: C1, city: 'x' }], ['PATCH', 'executive/issues', { id: X.foreignIssue, status: 'Open', notify: false }]]) {
      const r = await call(s.c, m, route, body); chk(r.status() === 403, 'locked', `${m} ${route} -> 403`, `${m} ${route} -> ${r.status()} while the school is Locked`);
    }
    const before = (await sb.from('schools').select('accent_color').eq('id', S).single()).data.accent_color;
    await s.p.goto(L.APP + '/executive/settings', { waitUntil: 'networkidle' }); await s.p.waitForTimeout(2000);
    out('INFO', 'locked', 'settings: ' + (await s.p.locator('#content').innerText()).replace(/\s+/g, ' ').slice(0, 300));
    await s.p.locator('#content button:has-text("Oxford Crimson")').click({ timeout: 4000 }).catch(() => out('INFO', 'locked', 'accent button not clickable'));
    await s.p.waitForTimeout(2500);
    const after = (await sb.from('schools').select('accent_color').eq('id', S).single()).data.accent_color;
    chk(before === after, 'locked', 'branding cannot change while Locked', `school accent changed ${before} -> ${after} while Locked`);
    await s.c.close();
    const un = await sb.from('schools').update(orig).eq('id', S); if (un.error) throw new Error('unlock: ' + un.error.message);
  });
  await step('forced password change', async () => {
    const st = (await sb.from('schools').select('status').eq('id', S).single()).data.status;
    chk(st === 'Active', 'forced', 'school is Active for this check', 'school is ' + st + ', forced check is not valid');
    const c = await br.newContext(), q = await c.newPage(), http = [];
    q.on('response', r => { if (r.status() >= 400) http.push(`${r.status()} ${r.url().replace(L.APP, '')}`); });
    await q.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
    for (let i = 0; i < 10; i++) { await q.fill('input[type=email]', X.U.forced.email); await q.waitForTimeout(300); if (await q.inputValue('input[type=email]') === X.U.forced.email) break; }
    await q.fill('input[type=password]', X.password); await q.keyboard.press('Enter'); await q.waitForTimeout(8000);
    chk(/settings\?forcePasswordChange=1/.test(q.url()), 'forced', 'lands on settings?forcePasswordChange=1', 'landed on ' + q.url());
    chk(!http.length, 'forced', 'no failed requests on the forced page', `${http.length} failed requests on the forced page: ${http.slice(0, 10).join(' | ')}`);
    out('INFO', 'forced', 'page: ' + (await q.locator('#content').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 500));
    await q.goto(L.APP + '/executive/staff', { waitUntil: 'networkidle' }); await q.waitForTimeout(2000);
    chk(/forcePasswordChange=1/.test(q.url()), 'forced', 'URL bypass blocked', 'URL bypass reached ' + q.url());
    await c.close();
  });
  await step('change password', async () => {
    const s = await login(X.U.groupB.email, X.password, X.B.slug), q = s.p;
    await q.goto(L.APP + '/executive/settings', { waitUntil: 'networkidle' }); await q.waitForTimeout(2000);
    const f = q.locator('#content input[type=password]');
    const tryIt = async (a, b, c2) => { await f.nth(0).fill(a); await f.nth(1).fill(b); await f.nth(2).fill(c2); await q.locator('#content button:has-text("Update Password")').click(); await q.waitForTimeout(3500); return ((await q.locator('#toasts').innerText().catch(() => '')) + ' ' + (await q.locator('#content .form-error, #content [role=alert]').allInnerTexts()).join(' ')).replace(/\s+/g, ' ').trim(); };
    const can = async pw => { const k = createClient(L.SUPA, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } }); return !(await k.auth.signInWithPassword({ email: X.U.groupB.email, password: pw })).error; };
    let m = await tryIt('wrong-password-1', 'QaTest!New2026y', 'QaTest!New2026y'); chk(await can(X.password), 'password', 'wrong current password rejected: ' + m, 'password changed with a wrong current password');
    m = await tryIt(X.password, 'short', 'short'); chk(await can(X.password), 'password', 'weak password rejected: ' + m, 'weak password accepted');
    m = await tryIt(X.password, 'QaTest!New2026y', 'QaTest!New2026z'); chk(await can(X.password), 'password', 'mismatch rejected: ' + m, 'mismatched confirmation accepted');
    m = await tryIt(X.password, 'QaTest!New2026y', 'QaTest!New2026y'); chk(await can('QaTest!New2026y') && !(await can(X.password)), 'password', 'valid change: new works, old fails: ' + m, 'valid change did not take effect: ' + m);
    await s.c.close();
  });
  await step('logout + back', async () => {
    const s = await login(X.U.group.email), q = s.p;
    await q.goto(L.APP + '/executive/settings', { waitUntil: 'networkidle' }); await q.waitForTimeout(2000);
    await q.locator('#content button:has-text("Logout")').click(); await q.waitForTimeout(1200);
    const yes = q.locator('button:visible', { hasText: /^(Yes|Log ?out|Sign out)/i }).last();
    if (!/login/.test(q.url())) await yes.click().catch(() => {});
    await q.waitForTimeout(3500);
    out('INFO', 'logout', 'after logout: ' + q.url().replace(L.APP, ''));
    const r = await call(s.c, 'GET', 'executive/staff'); chk(r.status() === 401, 'logout', 'API 401 after logout', `GET executive/staff -> ${r.status()} after logout`);
    await q.goto(L.APP + '/executive/finance', { waitUntil: 'networkidle' }); await q.waitForTimeout(2000);
    chk(/login/.test(q.url()), 'logout', 'portal URL redirects to login after logout: ' + q.url().replace(L.APP, ''), 'portal URL still opens after logout');
    await s.c.close();
  });
  await br.close();
})().catch(e => { console.error('SEC FAIL', e.stack); process.exit(1); });
