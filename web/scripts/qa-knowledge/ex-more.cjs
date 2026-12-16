/**
 * Executive Principal checks beyond the main flows: uploads, CSV contents, offline writes, session expiry,
 * deep link after login, two tabs, Mark All Read, and a smoke of every other school role (shared code).
 * Needs a fresh `ex-setup.cjs` fixture and a Supabase-mode server on APP_URL. Local DB only.
 */
const L = require('./sa-lib.cjs');
const { sb } = L;
const X = require(L.OUT + '/ex.json');
const { chromium } = require(L.PW);
const fs = require('fs');
const { execSync } = require('child_process');

let br, pass = 0, fail = 0;
const chk = (ok, id, what, detail = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'} [${id}] ${what}${detail ? ' :: ' + String(detail).slice(0, 400) : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function login(slug, email) {
  const c = await br.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), p = await c.newPage();
  await p.goto(`${L.APP}/${slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(300); if ((await p.inputValue('input[type=email]')) === email) break; }
  await p.fill('input[type=password]', X.password);
  await p.keyboard.press('Enter');
  await p.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(2800);
  return { c, p };
}
const go = async (p, path) => { await p.goto(L.APP + path, { waitUntil: 'networkidle' }); await p.waitForTimeout(2200); };
const text = async (p, sel = 'body') => (await p.locator(sel).innerText().catch(() => '')).replace(/\s+/g, ' ');
const step = async (name, fn) => {
  if (process.env.STEPS && !new RegExp(process.env.STEPS).test(name)) return;
  console.log('\n----- ' + name);
  try { await fn(); } catch (e) { fail++; console.log(`FAIL [${name}] step crashed :: ${String(e).slice(0, 500)}`); }
  for (const c of br.contexts()) await c.close();
};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWQ0AAAAASUVORK5CYII=', 'base64');

(async () => {
  br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const S = X.A.id;

  await step('uploads', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/settings');
    const files = p.locator('#content input[type=file]');
    await files.nth(0).setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
    await wait(1500);
    chk(await p.locator('#sg-prof-preview img').count(), 'upload', 'picture preview appears');
    await p.locator('#content button:has-text("Save Changes")').click(); await wait(3500);
    chk((await sb.from('profiles').select('avatar_url').eq('id', X.U.group.id).single()).data.avatar_url, 'upload', 'picture stored in the database');
    await files.nth(1).setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: PNG });
    await wait(4000);
    chk((await sb.from('schools').select('logo_url').eq('id', S).single()).data.logo_url, 'upload', 'school logo stored in the database');
    await p.locator('#content button:has-text("Reset To Crest")').click(); await wait(3500);
    chk(!(await sb.from('schools').select('logo_url').eq('id', S).single()).data.logo_url, 'upload', 'Reset To Crest clears the stored logo');
  });

  await step('csv exports', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    const read = async (dl) => {
      const f = await dl.path(), name = dl.suggestedFilename();
      return /\.zip$/i.test(name) ? execSync(`unzip -p "${f}"`).toString() : fs.readFileSync(f, 'utf8');
    };
    const { data: campuses } = await sb.from('campuses').select('name').eq('school_id', S);
    const want = [
      ['Campus Summary', (t) => campuses.every((c) => t.includes(c.name)) && !/undefined|NaN|\[object/.test(t)],
      ['Expenses By Campus', (t) => /OpEx/.test(t) && /CapEx/.test(t) && !/undefined|NaN|\[object/.test(t)],
      ['Complaints By Campus', (t) => t.split('\n').length > 1 && !/undefined|NaN|\[object/.test(t)],
    ];
    for (const [label, ok] of want) {
      await go(p, '/executive/campuses');
      await p.locator('#content button:has-text("Export")').click(); await wait(900);
      await p.locator('.ex-opt', { hasText: label }).click();
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.locator('button:has-text("Download CSV")').click()]);
      const t = await read(dl);
      chk(ok(t), 'csv', `${label} contains the school's rows`, t.replace(/\s+/g, ' ').slice(0, 260));
    }
  });

  await step('offline write', async () => {
    const { c, p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/notices');
    const n0 = (await sb.from('notices').select('id', { count: 'exact', head: true }).eq('school_id', S)).count;
    await p.locator('#content button:has-text("New Announcement")').click(); await wait(900);
    await p.fill('#sg-nt-title', 'QA-Test offline');
    await p.fill('#sg-nt-body', 'typed while offline');
    await p.uncheck('#sg-nt-email');
    await c.setOffline(true);
    await p.click('button:has-text("Publish Announcement")'); await wait(3500);
    chk(!/Announcement published/i.test(await text(p)), 'offline', 'no success toast when the request fails');
    chk((await p.locator('#sg-nt-body').inputValue()) === 'typed while offline', 'offline', 'typed text is kept');
    await c.setOffline(false);
    await p.click('button:has-text("Publish Announcement")'); await wait(3500);
    const n1 = (await sb.from('notices').select('id', { count: 'exact', head: true }).eq('school_id', S)).count;
    chk(n1 === n0 + 1, 'offline', 'retry after reconnect stores exactly one row', `${n0} -> ${n1}`);
  });

  await step('session expiry', async () => {
    const { c, p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/staff');
    await c.clearCookies({ name: /^(sb-|ilm_mw_v)/ });
    await p.goto(L.APP + '/executive/finance'); await wait(3500);
    chk(new URL(p.url()).pathname === `/${X.A.slug}/login`, 'session', "lost session lands on the school's own login", p.url());
  });

  await step('deep link', async () => {
    const { c, p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive');
    await c.clearCookies({ name: /^(sb-|ilm_mw_v)/ });
    await p.evaluate(() => localStorage.clear());
    await p.goto(L.APP + '/executive/finance', { waitUntil: 'networkidle' });
    chk(/next=%2Fexecutive%2Ffinance/.test(p.url()), 'deeplink', 'signed-out deep link keeps the target', p.url());
    for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', X.U.group.email); await p.waitForTimeout(300); if ((await p.inputValue('input[type=email]')) === X.U.group.email) break; }
    await p.fill('input[type=password]', X.password);
    await p.keyboard.press('Enter'); await wait(9000);
    chk(new URL(p.url()).pathname === '/executive/finance', 'deeplink', 'sign-in lands on the page that was asked for', p.url().replace(L.APP, ''));
  });

  await step('two tabs', async () => {
    const { c, p } = await login(X.A.slug, X.U.group.email);
    const q = await c.newPage();
    await go(p, '/executive/notices'); await go(q, '/executive/notices');
    await p.locator('#content button:has-text("New Announcement")').click(); await wait(900);
    await p.fill('#sg-nt-title', 'QA-Test from tab one');
    await p.fill('#sg-nt-body', 'b');
    await p.uncheck('#sg-nt-email');
    await p.click('button:has-text("Publish Announcement")'); await wait(3500);
    await q.reload({ waitUntil: 'networkidle' }); await wait(3000);
    chk((await text(q, '#content')).includes('QA-Test from tab one'), 'tabs', 'second tab shows the change after reload');
  });

  await step('mark all read', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await p.locator('#bell-wrap > button').click(); await wait(700);
    const btn = p.locator('#bell-menu button:has-text("Mark All Read")');
    if (await btn.count()) { await btn.click(); await wait(2000); }
    await p.reload({ waitUntil: 'networkidle' }); await wait(4000);
    chk(!/unread\)/.test(await p.locator('#bell-menu').textContent()), 'bell', 'no unread items after Mark All Read and reload');
  });

  await step('complaints page', async () => {
    const { p } = await login(X.A.slug, X.U.group.email);
    await go(p, '/executive/complaints');
    for (const f of ['Complaints', 'Suggestions', 'Feedback', 'All']) {
      await p.locator('#content button', { hasText: new RegExp(`^${f}$`) }).first().click(); await wait(600);
      chk(!/undefined|NaN|\[object/.test(await text(p, '#content')), 'complaints', `filter ${f} renders cleanly`);
    }
    const { data: iss } = await sb.from('issues').select('id, subject').eq('school_id', S).eq('status', 'Open').limit(1);
    await p.locator('#content tr', { hasText: iss[0].subject }).click(); await wait(1500);
    await p.locator('.drawer.open textarea').fill('QA-Test reply from complaints page');
    const sel = p.locator('.drawer.open select');
    if (await sel.count()) await sel.first().selectOption('Resolved');
    const box = p.locator('.drawer.open input[type=checkbox]');
    if (await box.count()) await box.first().uncheck();
    await p.locator('.drawer.open button', { hasText: /Send|Save/ }).last().click(); await wait(3500);
    const row = (await sb.from('issues').select('official_response').eq('id', iss[0].id).single()).data;
    chk(row.official_response === 'QA-Test reply from complaints page', 'complaints', 'reply from the Complaints page is stored', JSON.stringify(row));
  });

  await step('admin staff attendance', async () => {
    const { p } = await login(X.A.slug, X.U.admin.email);
    await go(p, '/admin/attendance');
    await p.locator('#content button', { hasText: /Staff/ }).first().click(); await wait(1500);
    const g = p.locator('#content [role=radiogroup], #content .att-btns').first();
    await g.locator('button', { hasText: /^(Absent|A)$/ }).click(); await wait(500);
    await p.locator('#content button:visible, .savebar button:visible', { hasText: /Save/ }).last().click(); await wait(3500);
    const { data } = await sb.from('staff_attendance').select('status, campus_id').eq('school_id', S);
    chk((data || []).some((r) => r.campus_id === X.A.campuses[0]), 'admin', 'School Admin staff marks are stored', JSON.stringify(data));
  });

  for (const [key, pages] of [
    ['admin', ['', '/attendance', '/staff', '/settings']],
    ['accountant', ['', '/payroll', '/settings']],
    ['teacher', ['', '/students', '/settings']],
    ['parent', ['', '/settings']],
  ]) {
    await step(`smoke ${key}`, async () => {
      const { p } = await login(X.A.slug, X.U[key].email);
      const errs = [];
      p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
      p.on('response', (r) => { if (r.status() >= 500) errs.push(`${r.status()} ${r.url()}`); });
      for (const u of pages) {
        await go(p, `/${key}${u}`);
        chk(new URL(p.url()).pathname.startsWith(`/${key}`), key, `/${key}${u} opens`, p.url());
      }
      chk(!errs.length, key, 'no page errors or 5xx', errs.join(' | '));
    });
  }

  await br.close();
  console.log(`\nSUMMARY ex-more: pass=${pass} fail=${fail}`);
})();
