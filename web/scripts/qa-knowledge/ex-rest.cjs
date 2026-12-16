/**
 * Executive Principal: forgot/reset password (no email delivery), avatar validation, forced password change,
 * keyboard-only use and bad-input fuzz. Needs a fresh `ex-setup.cjs` fixture and a Supabase-mode server on APP_URL. Local DB only.
 */
const L = require('./sa-lib.cjs');
const { sb } = L;
const X = require(L.OUT + '/ex.json');
const { chromium } = require(L.PW);

let br, pass = 0, fail = 0;
const chk = (ok, id, what, detail = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} [${id}] ${what}${detail !== '' ? ' :: ' + String(detail).slice(0, 400) : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const G = X.U.group, S = X.A.id, C1 = X.A.campuses[0];
async function login(password = X.password) {
  const c = await br.newContext({ viewport: { width: 1440, height: 900 } }), p = await c.newPage();
  await p.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', G.email); await p.waitForTimeout(300); if ((await p.inputValue('input[type=email]')) === G.email) break; }
  await p.fill('input[type=password]', password);
  await p.keyboard.press('Enter');
  await p.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(2800);
  return { c, p };
}
const go = async (p, path) => { await p.goto(L.APP + path, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(2200); };
const text = async (p, sel = 'body') => (await p.locator(sel).innerText().catch(() => '')).replace(/\s+/g, ' ');
const api = (p, method, path, body) => p.evaluate(async ([m, u, b]) => {
  const r = await fetch(u, { method: m, headers: { 'content-type': 'application/json' }, body: b === null ? undefined : JSON.stringify(b) });
  return { status: r.status, json: await r.json().catch(() => null) };
}, [method, path, body ?? null]);
const step = async (name, fn) => {
  if (process.env.STEPS && !new RegExp(process.env.STEPS).test(name)) return;
  console.log('\n----- ' + name);
  try { await fn(); } catch (e) { fail++; console.log(`FAIL [${name}] step crashed :: ${String(e).slice(0, 500)}`); }
  for (const c of br.contexts()) await c.close();
};
const PAGES = ['', '/campuses', '/staff', '/finance', '/ops', '/complaints', '/notices', '/guides', '/settings'];

(async () => {
  br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });

  await step('avatar validation', async () => {
    const { p } = await login();
    for (const [label, v] of [['javascript:', 'javascript:alert(1)'], ['http:', 'http://x.test/a.png'], ['svg data', 'data:image/svg+xml;base64,PHN2Zz4='], ['html data', 'data:text/html;base64,PGI+'], ['plain text', 'hello'], ['number', 42], ['too big', 'data:image/png;base64,' + 'A'.repeat(210000)], ['long https', 'https://x.test/' + 'a'.repeat(600)]]) {
      const r = await api(p, 'PATCH', '/api/auth/me', { avatarUrl: v });
      chk(r.status === 400, 'avatar', `${label} is refused`, r.status);
    }
    let r = await api(p, 'PATCH', '/api/auth/me', { avatarUrl: 'https://example.test/a.png' });
    chk(r.status === 200, 'avatar', 'https URL is accepted', r.status);
    r = await api(p, 'PATCH', '/api/auth/me', { avatarUrl: null });
    chk(r.status === 200, 'avatar', 'null removes the picture', r.status);
  });

  await step('bad input API', async () => {
    const { p } = await login();
    const bad = [undefined, null, '', '   ', 42, {}, [], true];
    const run = async (label, method, path, base, field, values) => {
      const out = [];
      for (const v of values) { const r = await api(p, method, path, { ...base, [field]: v }); if (!(r.status >= 400 && r.status < 500)) out.push(`${JSON.stringify(v)}=>${r.status}`); }
      chk(!out.length, 'fuzz', `${label}: ${values.length} bad values refused with 4xx`, out.join(' | '));
    };
    const ex = { campus_id: C1, category: 'Utilities', description: 'QA-Test fuzz', amount: 5 };
    await run('expense amount', 'POST', '/api/executive/expenses', ex, 'amount', [null, '', 'abc', -3, 12.5, 1e15, {}]);
    await run('expense campus_id', 'POST', '/api/executive/expenses', ex, 'campus_id', ['x', "' or 1=1 --", '00000000-0000-0000-0000-000000000000']);
    await run('notice title', 'POST', '/api/executive/notices', { summary: 's', audience: 'Parents & Staff' }, 'title', bad);
    await run('notice campus_id', 'POST', '/api/executive/notices', { title: 'QA-Test fuzz', summary: 's' }, 'campus_id', ['x', '00000000-0000-0000-0000-000000000000']);
    await run('staff email', 'POST', '/api/executive/staff', { full_name: 'QA-Test Fuzz', role: 'teacher', campus_id: C1 }, 'email', [...bad, 'bad', 'a@b']);
    await run('staff name', 'POST', '/api/executive/staff', { email: 'qa-test-fuzz-name@ilmchain.test', role: 'teacher', campus_id: C1 }, 'full_name', bad);
    await run('staff role', 'POST', '/api/executive/staff', { full_name: 'QA-Test Fuzz', email: 'qa-test-fuzz-role@ilmchain.test', campus_id: C1 }, 'role', ['superadmin', 'group', 'root']);
    await run('issue id', 'PATCH', '/api/executive/issues', { status: 'Resolved' }, 'id', ['x', 42, '00000000-0000-0000-0000-000000000000']);
    let n5 = [];
    for (const u of ['/api/executive/campuses', '/api/executive/staff', '/api/executive/expenses', '/api/executive/issues', '/api/executive/notices']) {
      for (const m of ['POST', 'PATCH']) {
        const st = await p.evaluate(async ([m, u]) => (await fetch(u, { method: m, headers: { 'content-type': 'application/json' }, body: '{broken' })).status, [m, u]);
        if (st >= 500) n5.push(`${m} ${u} ${st}`);
      }
    }
    chk(!n5.length, 'fuzz', 'malformed JSON never causes a 5xx on any Executive route', n5.join(' | '));
  });

  await step('bad input UI', async () => {
    const { p } = await login();
    let fired = false;
    p.on('dialog', (d) => { fired = true; d.dismiss(); });
    const evil = 'QA-Test <img src=x onerror="window.__fz=1"> 😀 مدرسة';
    await go(p, '/executive/notices');
    await p.locator('#content button:has-text("New Announcement")').click(); await wait(900);
    await p.click('button:has-text("Publish Announcement")'); await wait(900);
    chk(await p.locator('.drawer.open').count(), 'fuzz-ui', 'empty announcement is not published, form stays open');
    await p.fill('#sg-nt-title', '     '); await p.fill('#sg-nt-body', '     ');
    await p.click('button:has-text("Publish Announcement")'); await wait(900);
    chk(await p.locator('.drawer.open').count(), 'fuzz-ui', 'spaces-only announcement is not published');
    await p.fill('#sg-nt-title', evil); await p.fill('#sg-nt-body', evil);
    await p.uncheck('#sg-nt-email');
    await p.click('button:has-text("Publish Announcement")'); await wait(4000);
    await p.reload({ waitUntil: 'networkidle' }); await wait(2500);
    chk((await text(p, '#content')).includes('<img src=x'), 'fuzz-ui', 'HTML + emoji + Urdu title is stored and shown as plain text');
    chk(!fired && !(await p.evaluate(() => window.__fz)), 'fuzz-ui', 'no script runs from the announcement text');
    await go(p, '/executive/settings');
    const name0 = (await sb.from('profiles').select('full_name').eq('id', G.id).single()).data.full_name;
    await p.fill('#sg-prof-name', '    ');
    await p.locator('#content button:has-text("Save Changes")').click(); await wait(2500);
    chk((await sb.from('profiles').select('full_name').eq('id', G.id).single()).data.full_name === name0, 'fuzz-ui', 'spaces-only name is not saved on Settings');
    await go(p, '/executive/settings');
    const ph = p.locator('#content input[type=tel], #sg-prof-phone').first();
    const phone0 = (await sb.from('profiles').select('phone').eq('id', G.id).single()).data.phone;
    await ph.fill('abcdef');
    await p.locator('#content button:has-text("Save Changes")').click(); await wait(2500);
    const phone1 = (await sb.from('profiles').select('phone').eq('id', G.id).single()).data.phone;
    chk(phone1 === phone0, 'fuzz-ui', 'letters in the phone field are not saved on Settings', `${phone0} -> ${phone1}`);
  });

  await step('delete then close the tab', async () => {
    const { p } = await login();
    await go(p, '/executive/staff');
    const t = X.U.teacher;
    await p.locator('#content tr').filter({ hasText: t.email }).locator('button.gs-del').click(); await wait(900);
    await p.locator('button:visible', { hasText: 'Yes, Delete' }).click(); await wait(2000);
    await p.goto('about:blank'); await wait(4000);
    chk(!(await sb.from('profiles').select('id').eq('id', t.id).maybeSingle()).data, 'delete', 'account is removed when the page is left inside the Undo window');
  });

  await step('keyboard', async () => {
    const { p } = await login();
    for (const path of PAGES) {
      await go(p, '/executive' + path);
      const seen = new Set(); let inContent = 0, invisible = [];
      for (let i = 0; i < 70; i++) {
        await p.keyboard.press('Tab');
        const f = await p.evaluate(() => {
          const e = document.activeElement; if (!e || e === document.body) return null;
          const r = e.getBoundingClientRect();
          return { key: e.tagName + '|' + (e.getAttribute('aria-label') || e.textContent || e.id || '').trim().slice(0, 50), content: !!e.closest('#content'), hidden: !!e.closest('.drawer:not(.open), [inert], [aria-hidden="true"]') || r.width === 0 };
        });
        if (!f) continue;
        seen.add(f.key); if (f.content) inContent++; if (f.hidden) invisible.push(f.key);
      }
      chk(seen.size > 5 && inContent > 0, 'kbd', `${path || '/overview'}: Tab reaches the page content`, `${seen.size} stops`);
      chk(!invisible.length, 'kbd', `${path || '/overview'}: focus never lands on a hidden control`, [...new Set(invisible)].slice(0, 5).join(' | '));
    }
    for (const [path, opener] of [['/staff', 'Add Staff'], ['/finance', 'Add Expense'], ['/notices', 'New Announcement']]) {
      await go(p, '/executive' + path);
      const b = p.locator('#content button:visible', { hasText: opener }).first();
      await b.focus(); await p.keyboard.press('Enter'); await wait(1000);
      chk(await p.locator('.drawer.open').count(), 'kbd', `Enter on "${opener}" opens its drawer`);
      await p.keyboard.press('Escape'); await wait(900);
      chk(!(await p.locator('.drawer.open').count()), 'kbd', `Escape closes "${opener}"`);
    }
    await p.keyboard.press('Control+k'); await wait(700);
    chk(await p.locator('#cmdk:visible').count(), 'kbd', 'Ctrl+K opens quick search');
    await p.keyboard.press('Escape'); await wait(700);
    chk(!(await p.locator('#cmdk:visible').count()), 'kbd', 'Escape closes quick search');
    await go(p, '/executive/notices');
    await p.locator('#content button:has-text("New Announcement")').focus(); await p.keyboard.press('Enter'); await wait(1000);
    await p.locator('#sg-nt-title').focus(); await p.keyboard.type('QA-Test keyboard only');
    await p.locator('#sg-nt-body').focus(); await p.keyboard.type('sent without a mouse');
    await p.locator('#sg-nt-email').focus(); await p.keyboard.press('Space');
    await p.locator('button:has-text("Publish Announcement")').focus(); await p.keyboard.press('Enter'); await wait(4000);
    chk((await sb.from('notices').select('id').eq('school_id', S).eq('title', 'QA-Test keyboard only')).data.length === 1, 'kbd', 'an announcement can be published with the keyboard only');
  });

  await step('forced password change', async () => {
    await sb.from('profiles').update({ must_change_password: true }).eq('id', G.id);
    const { p } = await login();
    chk(new URL(p.url()).pathname === '/executive/settings', 'forced', 'sign-in lands on Settings', p.url());
    for (const path of PAGES.filter((x) => x !== '/settings')) {
      await go(p, '/executive' + path);
      chk(new URL(p.url()).pathname === '/executive/settings', 'forced', `URL /executive${path} is blocked`, p.url());
    }
    const links = await p.locator('.sidebar a:visible, .sidebar button.nav-item:visible').allInnerTexts();
    for (const l of links.map((x) => x.trim()).filter(Boolean)) {
      await p.locator('.sidebar a:visible, .sidebar button.nav-item:visible', { hasText: l }).first().click({ timeout: 3000 }).catch(() => {}); await wait(1200);
      chk(new URL(p.url()).pathname === '/executive/settings', 'forced', `sidebar "${l}" does not leave Settings`, p.url());
    }
    for (const u of ['overview', 'campuses', 'staff', 'expenses', 'issues', 'notices']) {
      const r = await api(p, 'GET', '/api/executive/' + u);
      chk(r.status === 403, 'forced', `API ${u} is refused until the password is changed`, r.status);
    }
  });

  await step('forgot and reset password', async () => {
    await sb.from('profiles').update({ must_change_password: false }).eq('id', G.id);
    const c = await br.newContext(), p = await c.newPage();
    await p.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' }); await wait(1500);
    await p.locator('button:has-text("Forgot password?")').click(); await wait(600);
    chk(await p.locator('#sg-forgot-email').count(), 'forgot', 'Forgot password opens the reset form');
    const post = (email, ip) => c.request.post(L.APP + '/api/auth/forgot-password', { data: { email }, headers: { 'x-forwarded-for': ip } });
    chk((await post('not-an-email', '10.9.0.1')).status() === 400, 'forgot', 'invalid email is refused');
    // Unknown address only: a known one would make the server try to send mail, which the owner tests by hand.
    const u = await post('qa-test-nobody@ilmchain.test', '10.9.0.2');
    chk(u.status() === 200 && (await u.json()).sent === true, 'forgot', 'unknown address gets the neutral answer');
    await post('qa-test-nobody@ilmchain.test', '10.9.0.2'); await post('qa-test-nobody@ilmchain.test', '10.9.0.2');
    chk((await post('qa-test-nobody@ilmchain.test', '10.9.0.2')).status() === 429, 'forgot', '4th request for one address is rate limited');

    const link = async () => (await sb.auth.admin.generateLink({ type: 'recovery', email: G.email })).data.properties.hashed_token;
    const submit = async (a, b) => {
      await p.fill('#sg-reset-pass', a); await p.fill('#sg-reset-confirm', b);
      await p.locator('button[type=submit]').click(); await wait(3500);
      return text(p);
    };
    const back = encodeURIComponent(`/${X.A.slug}/login`);
    await p.goto(`${L.APP}/reset-password?from=${back}`, { waitUntil: 'networkidle' }); await wait(1500);
    chk(/invalid or expired/i.test(await submit('QaNew!Pass2026', 'QaNew!Pass2026')), 'reset', 'link without a token changes nothing');
    const token = await link();
    const url = `${L.APP}/reset-password?from=${back}&token_hash=${token}`;
    await p.goto(url, { waitUntil: 'networkidle' }); await wait(1500);
    chk(/at least 8 characters\./i.test(await submit('short', 'short')), 'reset', 'short password is refused');
    chk(/do not match/i.test(await submit('QaNew!Pass2026', 'QaNew!Pass2027')), 'reset', 'mismatched passwords are refused');
    chk(/Password Updated|updated successfully/i.test(await submit('QaNew!Pass2026', 'QaNew!Pass2026')), 'reset', 'valid link sets the new password');
    await c.close();
    let s = await login('QaNew!Pass2026');
    chk(new URL(s.p.url()).pathname.startsWith('/executive'), 'reset', 'sign-in works with the new password', s.p.url());
    await s.c.close();
    s = await login(X.password);
    chk(/login/.test(s.p.url()), 'reset', 'the old password no longer works', s.p.url());
    await s.c.close();
    const c2 = await br.newContext(), q = await c2.newPage();
    await q.goto(url, { waitUntil: 'networkidle' }); await wait(1500);
    await q.fill('#sg-reset-pass', 'QaAgain!Pass26'); await q.fill('#sg-reset-confirm', 'QaAgain!Pass26');
    await q.locator('button[type=submit]').click(); await wait(3500);
    chk(/invalid or expired/i.test(await text(q)), 'reset', 'a used link cannot be used again');
    await sb.auth.admin.updateUserById(G.id, { password: X.password });
  });

  await br.close();
  console.log(`\nSUMMARY ex-rest: pass=${pass} fail=${fail}`);
})();
