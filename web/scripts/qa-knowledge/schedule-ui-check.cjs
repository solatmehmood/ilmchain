// UI cases for syllabus + timetable (docs/qa-cases/*/timetable-syllabus.md, syllabus-rollup.md, cross-role/schedule-flow.md). MOCK mode, local only.
// Usage: (npm run dev  -> :3010)   APP_URL=http://127.0.0.1:3010 [SHOTS=<dir>] node web/scripts/qa-knowledge/schedule-ui-check.cjs
// Every case runs in a fresh browser context (mock state is per-browser localStorage), so cases do not depend on each other except where a
// case says so. Failing cases save a screenshot to SHOTS (default: os tmp dir).
const fs = require('fs'), os = require('os'), path = require('path');
const { guard } = require('./_guard.cjs');
const { app } = guard('schedule-ui-check');
const PW = process.env.PLAYWRIGHT_CORE || (process.env.HOME + '/.nvm/versions/node/v26.15.0/lib/node_modules/@playwright/cli/node_modules/playwright-core');
const { chromium } = require(PW);
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'sched-ui-'));
const LOGIN = { admin: ['admin.c1@beacons.edu', 'Beacons@2026'], teacher: ['sarah.ahmed@beacons.edu', 'Beacons@2026'], parent: ['imran.malik@family.pk', 'Beacons@2026'], group: ['principal@beacons.edu', 'Beacons@2026'] };
const results = [];
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m || 'expected equal'}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`); };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const has = (t, re, m) => { const r = re instanceof RegExp ? new RegExp(re.source, 'i') : new RegExp(re.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); if (!r.test(t)) throw new Error(`${m || 'text missing'}: ${re} not in "${t.slice(0, 200).replace(/\s+/g, ' ')}"`); };

async function newCtx(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message.slice(0, 160)));
  return { ctx, page, errors };
}
async function login(page, role) {
  // A mock login occasionally lands on another role's home (docs/KNOWN_ISSUES.md): retry once.
  for (let attempt = 0; attempt < 2; attempt++) {
    await login1(page, role);
    const home = { admin: '/admin', teacher: '/teacher', parent: '/parent', group: '/executive' }[role];
    if (!home || new URL(page.url()).pathname.startsWith(home)) return;
  }
}
async function login1(page, role) {
  await page.evaluate(() => { try { localStorage.removeItem('ilmchain_auth_session_v1'); } catch {} }).catch(() => {});
  await page.goto(`${app}/beacons/login`, { waitUntil: 'networkidle' });
  await page.locator('input[type=email]').fill(LOGIN[role][0]); await page.locator('input[type=password]').fill(LOGIN[role][1]);
  await page.locator('button:has-text("Sign In")').click(); await page.waitForURL(u => !/login/.test(u.pathname), { timeout: 30000 });
}
const go = async (page, p) => { await page.goto(app + p, { waitUntil: 'networkidle' }); await page.waitForSelector('#content', { timeout: 20000 }); };
const drawer = page => page.locator('aside.drawer.open');
async function pick(page, combo, text) {
  await combo.click();
  await page.locator('[role=listbox] [role=option]').filter({ hasText: text }).first().click();
}
const classSel = page => page.locator('#content [role=combobox][aria-label="Class"]');
const toast = (page, re) => page.locator('[role=status], [role=alert]').filter({ hasText: new RegExp(re.source, 'i') }).first().waitFor({ timeout: 5000 });
const cell = (page, day, p) => page.locator(`button.tt-cell[aria-label^="${day} ${p}:"]`);
const txt = l => l.innerText();

async function run(browser, id, role, fn) {
  const { ctx, page, errors } = await newCtx(browser);
  try {
    if (role) await login(page, role);
    await fn(page, ctx, errors);
    if (errors.length) throw new Error('console errors: ' + errors.join(' | '));
    results.push([id, true]); console.log('PASS  ' + id);
  } catch (e) {
    results.push([id, false]); console.log('FAIL  ' + id + '  ' + e.message.split('\n')[0]);
    await page.screenshot({ path: path.join(SHOTS, id + '.png') }).catch(() => {});
  } finally { await ctx.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true });

  // ---------- admin timetable ----------
  await run(browser, 'ADM-SCHED-001', 'admin', async page => {
    await go(page, '/admin/timetable');
    const body = await txt(page.locator('#content'));
    has(body, /25 of 30 teaching cells filled/);
    eq(await page.locator('table.tt-grid tbody tr').count(), 7, 'rows (6 periods + break)');
    has(body, 'Break');
    for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']) has(body, d);
    ok(await page.locator('button.tt-cell').count() === 30, '30 teaching cells (Nursery-A has no P6)');
  });
  await run(browser, 'ADM-SCHED-002', 'admin', async page => {
    await go(page, '/admin/timetable');
    await cell(page, 'Saturday', 'P1').click();
    await drawer(page).waitFor(); has(await txt(drawer(page)), /Nursery-A/);
    await pick(page, drawer(page).locator('[role=combobox]').first(), 'Mathematics');
    await drawer(page).getByRole('button', { name: 'Save' }).click();
    await toast(page, /Timetable updated/);
    has(await cell(page, 'Saturday', 'P1').getAttribute('aria-label'), /Mathematics/);
    has(await txt(page.locator('#content')), /26 of 30/);
  });
  await run(browser, 'ADM-SCHED-003', 'admin', async page => {
    await go(page, '/admin/timetable');
    await cell(page, 'Saturday', 'P1').click(); await pick(page, drawer(page).locator('[role=combobox]').first(), 'Mathematics');
    await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Timetable updated/);
    await pick(page, classSel(page), 'Prep-A');
    await cell(page, 'Saturday', 'P1').click(); await pick(page, drawer(page).locator('[role=combobox]').first(), 'Mathematics');
    await drawer(page).getByRole('button', { name: 'Save' }).click();
    await page.waitForTimeout(400);
    has(await txt(drawer(page)), /already has a class at that time/, 'clash error');
    await page.keyboard.press('Escape');
    has(await cell(page, 'Saturday', 'P1').getAttribute('aria-label'), /empty/, 'Prep-A cell stays empty');
  });
  await run(browser, 'ADM-SCHED-004', 'admin', async page => {
    await go(page, '/admin/timetable');
    await cell(page, 'Monday', 'P1').click(); await drawer(page).getByRole('button', { name: 'Clear cell' }).click();
    await toast(page, /Cell cleared/);
    has(await cell(page, 'Monday', 'P1').getAttribute('aria-label'), /empty/);
    has(await txt(page.locator('#content')), /24 of 30/);
  });
  await run(browser, 'ADM-SCHED-005', 'admin', async page => {
    await go(page, '/admin/timetable');
    const row = page.locator('table.tt-grid tbody tr').filter({ hasText: 'Break' }).first();
    eq(await row.locator('td').count(), 7, 'break row = label + one cell per day (Friday break is earlier, so no merged cell)');
    eq(await row.locator('button').count(), 0, 'no cell buttons in break row');
  });
  await run(browser, 'ADM-SCHED-006', 'admin', async page => {
    await go(page, '/admin/timetable');
    await pick(page, classSel(page), 'Class Two-B');
    has(await txt(page.locator('#content')), /No subjects assigned to this class/);
    eq(await page.locator('table.tt-grid').count(), 0, 'no grid');
  });
  await run(browser, 'ADM-SCHED-007', 'admin', async page => {
    await go(page, '/admin/timetable');
    await page.getByRole('button', { name: 'Periods' }).click(); await drawer(page).waitFor();
    const d = drawer(page);
    await d.locator('input[name=label]').fill('QA'); await d.locator('input[name=start]').fill('10:00'); await d.locator('input[name=end]').fill('09:00');
    await d.getByRole('button', { name: 'Add period' }).click();
    has(await txt(d), /End time must be after start time/);
    await d.locator('input[name=end]').fill('10:30'); await d.getByRole('button', { name: 'Add period' }).click();
    await toast(page, /Period saved/); has(await txt(d), 'QA');
    await d.getByRole('button', { name: 'Delete P1' }).click();
    has(await txt(d), /still has classes in it/, 'used period protected');
    await d.getByRole('button', { name: 'Delete QA' }).click(); await toast(page, /Period removed/);
  });
  await run(browser, 'ADM-SCHED-011', 'admin', async (page) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await go(page, '/admin/timetable');
    const overflowPage = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    ok(!overflowPage, 'page itself must not scroll sideways at 390px (only the table may)');
    await page.locator('table.tt-grid').scrollIntoViewIfNeeded();
    await cell(page, 'Monday', 'P1').scrollIntoViewIfNeeded(); await cell(page, 'Monday', 'P1').click({ force: true });
    await drawer(page).waitFor(); const box = await drawer(page).boundingBox(); ok(box && box.width <= 390 + 1, 'drawer fits the phone width');
    await page.keyboard.press('Escape'); await drawer(page).waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  });
  // ---------- admin subjects + syllabus ----------
  await run(browser, 'ADM-SCHED-008', 'admin', async page => {
    await go(page, '/admin/setup');
    const card = page.locator('.card').filter({ hasText: 'Subjects and teachers' }).first();
    await card.getByRole('button', { name: 'Add subject' }).click(); await drawer(page).waitFor();
    await drawer(page).getByRole('button', { name: 'Save' }).click();
    has(await txt(drawer(page)), /Enter a subject name/);
    await drawer(page).locator('input[name=subject]').fill('QA Art');
    await pick(page, drawer(page).locator('[role=combobox]').first(), 'Ms. Sarah Ahmed');
    await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Subject saved/);
    has(await txt(card), 'QA Art');
    await card.getByRole('button', { name: 'Remove QA Art' }).click(); await toast(page, /Subject removed/);
    await card.getByRole('button', { name: 'Remove English' }).click(); await toast(page, /still has timetable slots/);
    has(await txt(card), 'English');
  });
  await run(browser, 'ADM-SYLL-001', 'admin', async page => {
    await go(page, '/admin/syllabus');
    const body = await txt(page.locator('#content'));
    for (const s of ['English', 'Mathematics', 'Science', 'Urdu']) has(body, s);
    has(body, /50%/); ok(!/NaN/.test(body), 'no NaN');
    ok((await page.locator('[role=progressbar]').count()) >= 4, 'progress bars');
    ok((await page.locator('input[type=checkbox]:checked').count()) > 0, 'covered topics ticked');
  });
  await run(browser, 'ADM-SYLL-002', 'admin', async page => {
    await go(page, '/admin/syllabus');
    await page.getByRole('button', { name: 'Add topic' }).first().click(); await drawer(page).waitFor();
    await drawer(page).getByRole('button', { name: 'Save' }).click(); has(await txt(drawer(page)), /Enter a topic title/);
    await drawer(page).locator('input[name=title]').fill('QA topic'); await drawer(page).getByRole('button', { name: 'Save' }).click();
    await toast(page, /Topic added/); has(await txt(page.locator('#content')), /43% covered/, '3 of 7');
    await page.getByRole('button', { name: 'Edit QA topic' }).click(); await drawer(page).locator('input[name=title]').fill('QA topic 2');
    await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Topic updated/); has(await txt(page.locator('#content')), 'QA topic 2');
    await page.getByRole('button', { name: 'Delete QA topic 2' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).last().click(); await toast(page, /Topic deleted/);
    ok(!(await txt(page.locator('#content'))).includes('QA topic 2'), 'topic removed');
  });
  await run(browser, 'ADM-SYLL-003', 'admin', async page => {
    await go(page, '/admin/setup');
    const card = page.locator('.card').filter({ hasText: 'Subjects and teachers' }).first();
    await card.getByRole('button', { name: 'Add subject' }).click(); await drawer(page).locator('input[name=subject]').fill('QA Empty');
    await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Subject saved/);
    await go(page, '/admin/syllabus');
    const c = page.locator('.card').filter({ hasText: 'QA Empty' }).first();
    has(await txt(c), /No topics yet/); ok(!/NaN|%/.test((await txt(c)).replace(/No topics yet/, '')), 'no percentage shown');
  });
  await run(browser, 'ADM-SYLL-004', 'admin', async page => {
    await go(page, '/admin/syllabus');
    const before = await txt(page.locator('#content'));
    await page.locator('input[aria-label="Paragraph writing covered"]').click(); await drawer(page).waitFor();
    eq(await drawer(page).locator('input[name=date]').getAttribute('max'), '2026-12-08', 'max = today');
    eq(await drawer(page).locator('input[name=date]').inputValue(), '2026-12-08');
    await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Marked as covered/);
    ok((await page.locator('input[aria-label="Paragraph writing covered"]').isChecked()), 'ticked');
    ok(before !== (await txt(page.locator('#content'))), 'percentage changed');
  });

  // ---------- teacher ----------
  await run(browser, 'TCH-SCHED-001', 'teacher', async page => {
    await go(page, '/teacher/timetable');
    has(await txt(page.locator('#content')), /Tuesday/);
    const rows = page.locator('#content .card').first().locator('tbody tr');
    const n = await rows.count(); ok(n >= 1, 'has periods');
    const periods = [], subjects = [];
    for (let i = 0; i < n; i++) { periods.push((await rows.nth(i).locator('td').nth(0).innerText()).split('\n')[0]); subjects.push(await rows.nth(i).locator('td').nth(2).innerText()); }
    ok(new Set(periods).size === periods.length, 'no period twice: ' + periods.join(','));
    ok(subjects.every(s => s === 'English'), 'only her subject: ' + subjects.join(','));
    await rows.first().getByRole('link', { name: 'Attendance' }).click(); await page.waitForURL(/\/teacher\/attendance/);
  });
  await run(browser, 'TCH-SCHED-002', 'teacher', async page => {
    await go(page, '/teacher/timetable');
    await pick(page, page.locator('[role=combobox][aria-label="Day"]'), 'Saturday');
    has(await txt(page.locator('#content')), /No periods assigned to you on this day/);
  });
  await run(browser, 'TCH-SCHED-003', 'teacher', async page => {
    await go(page, '/teacher/timetable');
    const wk = page.locator('table[aria-label="My weekly timetable"]');
    const t = await txt(wk); has(t, /Prep-A/); has(t, /Class One-A/); has(t, /English/); has(t, /Break/);
  });
  await run(browser, 'TCH-SYLL-001', 'teacher', async page => {
    await go(page, '/teacher/syllabus');
    const pctOf = async () => +(((await txt(page.locator('#content .card').nth(1))).match(/(\d+)% covered/) || [])[1]);
    const before = await pctOf();
    await page.locator('input[aria-label="Letter writing covered"]').click(); await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Marked as covered/);
    ok((await pctOf()) > before, 'percent rises');
    await page.locator('input[aria-label="Letter writing covered"]').click(); await toast(page, /Marked as not covered/);
    eq(await pctOf(), before, 'percent returns');
  });
  await run(browser, 'TCH-SYLL-002', 'teacher', async page => {
    await go(page, '/teacher/syllabus');
    await page.getByRole('button', { name: 'Add topic' }).click(); await drawer(page).locator('input[name=title]').fill('QA teacher topic');
    await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Topic added/); has(await txt(page.locator('#content')), 'QA teacher topic');
    await page.getByRole('button', { name: 'Delete QA teacher topic' }).click(); await page.getByRole('button', { name: 'Delete', exact: true }).last().click(); await toast(page, /Topic deleted/);
  });
  await run(browser, 'TCH-SYLL-003', 'teacher', async page => {
    await go(page, '/teacher/syllabus');
    await classSel(page).click();
    const opts = (await page.locator('[role=listbox] [role=option]').allInnerTexts()).map(s => s.trim()).sort();
    eq(opts.join('|'), 'Class One-A|Prep-A', 'only her classes');
    await page.keyboard.press('Escape');
    const body = await txt(page.locator('#content')); ok(!/Mathematics|Science|Urdu/.test(body), 'no other teacher subjects');
  });
  await run(browser, 'TCH-TEST-001', 'teacher', async page => {
    await go(page, '/teacher/tests');
    await page.locator('button.btn-primary:has-text("Schedule Test")').click(); await drawer(page).waitFor();
    const group = drawer(page).locator('[role=group][aria-label="Pick topics from the syllabus"]'); await group.waitFor();
    const box = drawer(page).locator('textarea[name=topics]');
    await group.getByRole('button', { name: /short stories/i }).click(); await group.getByRole('button', { name: /letter writing/i }).click();
    eq(await box.inputValue(), 'Short stories, Letter writing');
    await group.getByRole('button', { name: /short stories/i }).click(); eq(await box.inputValue(), 'Letter writing');
    await pick(page, drawer(page).locator('[role=combobox]').nth(1), 'Computer Science');
    eq(await group.count(), 0, 'picker hidden without syllabus'); eq(await box.inputValue(), 'Letter writing', 'text kept');
  });

  // ---------- parent / group ----------
  await run(browser, 'PAR-SCHED-001', 'parent', async page => {
    await go(page, '/parent/timetable');
    has(await txt(page.locator('#content')), /Ayaan Malik · Class One-A/);
    const a = await txt(page.locator('table.tt-grid'));
    await page.locator('#content').getByText('Zoya Malik').first().click();
    await page.waitForFunction(() => /Nursery-A/.test(document.querySelector('#content h1 + p')?.textContent || ''));
    const b = await txt(page.locator('table.tt-grid')); ok(a !== b, 'grid differs per child');
  });
  await run(browser, 'PAR-SYLL-001', 'parent', async page => {
    await go(page, '/parent/syllabus');
    const boxes = page.locator('#content input[type=checkbox]'); ok((await boxes.count()) > 0, 'topics listed');
    eq(await page.locator('#content input[type=checkbox]:not([disabled])').count(), 0, 'all checkboxes disabled');
    const body = await txt(page.locator('#content')); ok(!/Add topic/.test(body), 'no add'); eq(await page.locator('#content button[aria-label^="Edit "], #content button[aria-label^="Delete "]').count(), 0, 'no edit/delete');
  });
  await run(browser, 'GRP-SYLL-001', 'group', async page => {
    await go(page, '/executive');
    const card = page.locator('.card').filter({ hasText: 'Syllabus progress' }).first();
    const t = await txt(card); has(t, /Campus 1/); has(t, /50%/); has(t, /—/); ok(!/NaN/.test(t), 'no NaN');
  });

  // ---------- cross-role (one browser profile) ----------
  await run(browser, 'XR-SCHED-001', null, async (page) => {
    await login(page, 'admin'); await go(page, '/admin/syllabus');
    await pick(page, classSel(page), 'Class One-A');
    await page.locator('.card').filter({ hasText: 'English' }).first().getByRole('button', { name: 'Add topic' }).click();
    await drawer(page).locator('input[name=title]').fill('QA cross topic'); await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Topic added/);
    await login(page, 'teacher'); await go(page, '/teacher/syllabus'); await pick(page, classSel(page), 'Class One-A');
    await page.locator('input[aria-label="QA cross topic covered"]').click(); await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Marked as covered/);
    await login(page, 'parent'); await go(page, '/parent/syllabus');
    ok(await page.locator('input[aria-label="QA cross topic covered"]').isChecked(), 'parent sees the topic covered');
  });
  await run(browser, 'XR-SCHED-002', 'admin', async page => {
    await go(page, '/admin/setup');
    const card = page.locator('.card').filter({ hasText: 'Subjects and teachers' }).first();
    await card.locator('tr', { hasText: 'Mathematics' }).getByRole('button', { name: 'Edit' }).click(); await drawer(page).waitFor();
    await pick(page, drawer(page).locator('[role=combobox]').first(), 'Ms. Bushra Naz');
    await drawer(page).getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(400);
    has(await txt(drawer(page)), /already has a class/, 'reassignment clash blocked');
    await page.keyboard.press('Escape');
    has(await txt(card.locator('tr', { hasText: 'Mathematics' })), 'Mr. Zeeshan Haider');
  });

  await browser.close();
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nSUMMARY: ${results.length - failed}/${results.length} passed` + (failed ? `  (screenshots: ${SHOTS})` : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('ERROR', e.message); process.exit(2); });
