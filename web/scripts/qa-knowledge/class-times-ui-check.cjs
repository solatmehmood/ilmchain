// UI cases for class-wise timetable timings (docs/qa-cases/admin/class-timings.md and friends). MOCK mode, local only.
// Usage: (npm run dev -> :3010)  APP_URL=http://127.0.0.1:3010 [SHOTS=<dir>] node web/scripts/qa-knowledge/class-times-ui-check.cjs
const fs = require('fs'), os = require('os'), path = require('path');
const { guard } = require('./_guard.cjs');
const { app } = guard('class-times-ui-check');
const PW = process.env.PLAYWRIGHT_CORE || (process.env.HOME + '/.nvm/versions/node/v26.15.0/lib/node_modules/@playwright/cli/node_modules/playwright-core');
const { chromium } = require(PW);
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'class-times-'));
const LOGIN = { admin: 'admin.c1@beacons.edu', teacher: 'sarah.ahmed@beacons.edu', parent: 'imran.malik@family.pk' };
const results = [];
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const has = (t, re, m) => { if (!re.test(t)) throw new Error(`${m || 'text missing'}: ${re} not in "${t.slice(0, 200).replace(/\s+/g, ' ')}"`); };
const drawer = page => page.locator('aside.drawer.open');
const toast = (page, re) => page.locator('[role=status], [role=alert]').filter({ hasText: re }).first().waitFor({ timeout: 6000 });
const pick = async (page, combo, text) => { await combo.click(); await page.locator('[role=listbox] [role=option]').filter({ hasText: text }).first().click(); };
const cell = (page, day, p) => page.locator(`button.tt-cell[aria-label^="${day} ${p}:"]`);
const classSel = page => page.locator('#content [role=combobox][aria-label="Class"]');

async function run(browser, id, role, fn) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message.slice(0, 160)));
  try {
    for (let attempt = 0; attempt < 2; attempt++) {   // a mock login occasionally lands on another role's home (see docs/KNOWN_ISSUES.md): retry once
      await page.goto(`${app}/beacons/login`, { waitUntil: 'networkidle' });
      await page.locator('input[type=email]').fill(LOGIN[role]); await page.locator('input[type=password]').fill('Beacons@2026');
      await page.locator('button:has-text("Sign In")').click(); await page.waitForURL(u => !/login/.test(u.pathname), { timeout: 30000 });
      if (new URL(page.url()).pathname.startsWith('/' + role)) break;
      await ctx.clearCookies(); await page.evaluate(() => localStorage.clear());
    }
    await fn(page);
    if (errors.length) throw new Error('console errors: ' + errors.join(' | '));
    results.push([id, true]); console.log('PASS  ' + id);
  } catch (e) {
    results.push([id, false]); console.log('FAIL  ' + id + '  ' + e.message.split('\n')[0] + '  @ ' + page.url());
    await page.screenshot({ path: path.join(SHOTS, id + '.png') }).catch(() => {});
  } finally { await ctx.close(); }
}
const openAdmin = async page => { await page.goto(app + '/admin/timetable', { waitUntil: 'networkidle' }); await page.waitForSelector('table.tt-grid'); };
const openTimings = async (page, cls, day) => {
  await page.getByRole('button', { name: 'Class timings' }).click(); await drawer(page).waitFor();
  if (cls) await pick(page, drawer(page).locator('[role=combobox][aria-label="Timings class"]'), cls);
  if (day) await pick(page, drawer(page).locator('[role=combobox][aria-label="Timings day"]'), day);
};
const times = (page, label) => drawer(page).locator(`input[aria-label="${label} starts"], input[aria-label="${label} ends"]`);
const save = page => drawer(page).getByRole('button', { name: /Save timings/i }).click();

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true });

  await run(browser, 'CLS-TIME-001', 'admin', async page => {           // seeded class-wise grid: Nursery-A shorter periods, no P6, short Friday
    await openAdmin(page);
    const grid = await page.locator('table.tt-grid').innerText();
    has(grid, /08:00–08:30/); has(grid, /08:30–09:00/, 'Friday P2'); has(grid, /09:30–09:50/, 'Friday break');
    ok((await page.locator('table.tt-grid td', { hasText: 'No period' }).count()) >= 5, 'P6 is "No period" Mon–Sat');
    ok(await page.locator('button.tt-cell').count() === 30, '30 editable cells (5 teaching periods x 6 days)');
  });
  await run(browser, 'CLS-TIME-002', 'admin', async page => {           // day list reads like the user's example
    await openAdmin(page);
    await page.getByRole('button', { name: 'Day list' }).click();
    const mon = await page.locator('section[data-day="1"]').innerText();
    has(mon, /08:00–08:30\s+\S+/); has(mon, /ends 11:40/); ok(!/11:50/.test(mon), 'no P6 on Monday');
    const fri = await page.locator('section[data-day="5"]').innerText(); has(fri, /ends 10:50/);
    has(await page.locator('section[data-day="6"]').innerText(), /No lessons/);
    await pick(page, classSel(page), 'Prep-A');
    has(await page.locator('section[data-day="1"]').innerText(), /08:40–09:20/, 'Prep-A keeps the campus times');
    ok(/11:50–12:30/.test(await page.locator('section[data-day="1"]').innerText()), 'Prep-A still has P6');
  });
  await run(browser, 'CLS-TIME-003', 'admin', async page => {           // drawer is prefilled for the class and says what it edits
    await openAdmin(page); await openTimings(page);
    has(await drawer(page).innerText(), /Editing:\s*Nursery-A · every day/i);
    ok(await times(page, 'P1').first().inputValue() === '08:00' && await drawer(page).locator('input[aria-label="P1 ends"]').inputValue() === '08:30', 'Nursery P1 prefilled 08:00–08:30');
    ok(await drawer(page).locator('input[aria-label="P6 no period"]').isChecked(), 'P6 flagged no period');
    await pick(page, drawer(page).locator('[role=combobox][aria-label="Timings day"]'), 'Friday');
    ok(await drawer(page).locator('input[aria-label="P2 starts"]').inputValue() === '08:30', 'Friday P2 starts 08:30');
  });
  await run(browser, 'CLS-TIME-004', 'admin', async page => {           // set a class's own times for one weekday
    await openAdmin(page); await pick(page, classSel(page), 'Prep-A');
    await openTimings(page, 'Prep-A', 'Monday');
    await drawer(page).locator('input[aria-label="P1 ends"]').fill('08:35'); await save(page); await toast(page, /Class timings saved/);
    has(await cell(page, 'Monday', 'P1').innerText(), /08:00–08:35/);
    ok(!/08:00–08:35/.test(await cell(page, 'Tuesday', 'P1').innerText()), 'Tuesday unaffected');
  });
  await run(browser, 'CLS-TIME-005', 'admin', async page => {           // overlapping periods are refused, drawer stays open
    await openAdmin(page); await pick(page, classSel(page), 'Prep-A');
    await openTimings(page, 'Prep-A', 'Monday');
    await drawer(page).locator('input[aria-label="P1 ends"]').fill('08:50'); await save(page);
    has(await drawer(page).innerText(), /would overlap/i); ok(await drawer(page).count() === 1, 'drawer stays open');
    await drawer(page).locator('input[aria-label="P1 ends"]').fill('08:00'); await save(page);
    has(await drawer(page).innerText(), /end time must be after start time/i);
  });
  await run(browser, 'CLS-TIME-006', 'admin', async page => {           // clash is judged by real times, not period numbers
    await openAdmin(page);
    await cell(page, 'Saturday', 'P1').click(); await pick(page, drawer(page).locator('[role=combobox]').first(), 'Mathematics');
    await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Timetable updated/);
    await pick(page, classSel(page), 'Prep-A');                              // Prep-A Sat P1 = 08:00–08:40 overlaps Nursery 08:00–08:30
    await cell(page, 'Saturday', 'P1').click(); await pick(page, drawer(page).locator('[role=combobox]').first(), 'Mathematics');
    await drawer(page).getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(300);
    has(await drawer(page).innerText(), /already has a class at that time/i); await page.keyboard.press('Escape');
    await openTimings(page, 'Prep-A', 'Saturday');                           // 08:30–08:40 only touches Nursery's lesson: no clash
    await drawer(page).locator('input[aria-label="P1 starts"]').fill('08:30'); await drawer(page).locator('input[aria-label="P1 ends"]').fill('08:40');
    await save(page); await toast(page, /Class timings saved/);
    await cell(page, 'Saturday', 'P1').click(); await pick(page, drawer(page).locator('[role=combobox]').first(), 'Mathematics');
    await drawer(page).getByRole('button', { name: 'Save' }).click(); await toast(page, /Timetable updated/);
  });
  await run(browser, 'CLS-TIME-007', 'admin', async page => {           // copy a class's times to other classes
    await openAdmin(page); await pick(page, classSel(page), 'Prep-A');
    await openTimings(page, 'Prep-A', 'Monday');
    await drawer(page).locator('input[aria-label="P1 ends"]').fill('08:35');
    await drawer(page).locator('label', { hasText: 'Class One-A' }).locator('input').check(); await save(page); await toast(page, /Class timings saved/);
    await pick(page, classSel(page), 'Class One-A'); has(await cell(page, 'Monday', 'P1').innerText(), /08:00–08:35/);
    await pick(page, classSel(page), 'Class One-B'); ok(!/08:00–08:35/.test(await cell(page, 'Monday', 'P1').innerText().catch(() => '')) , 'other classes unaffected');
  });
  await run(browser, 'CLS-TIME-008', 'admin', async page => {           // "no period" is refused while a lesson is there
    await openAdmin(page); await pick(page, classSel(page), 'Prep-A');
    await openTimings(page, 'Prep-A', 'Monday');
    await drawer(page).locator('input[aria-label="P1 no period"]').check(); await save(page);
    has(await drawer(page).innerText(), /lesson is still placed/i); ok(await drawer(page).count() === 1, 'drawer stays open');
  });
  await run(browser, 'CLS-TIME-009', 'admin', async page => {           // reset a class's day back to the campus schedule
    await openAdmin(page); await pick(page, classSel(page), 'Prep-A');
    await openTimings(page, 'Prep-A', 'Monday');
    await drawer(page).locator('input[aria-label="P1 ends"]').fill('08:35'); await save(page); await toast(page, /Class timings saved/);
    has(await cell(page, 'Monday', 'P1').innerText(), /08:00–08:35/);
    await openTimings(page, 'Prep-A', 'Monday');
    await drawer(page).getByRole('button', { name: /Reset to campus schedule/i }).click(); await toast(page, /reset to the campus schedule/i);
    await page.keyboard.press('Escape');
    ok(!/08:00–08:35/.test(await cell(page, 'Monday', 'P1').innerText()), 'Prep-A Monday back to 08:00–08:40');
  });
  await run(browser, 'CLS-TIME-013', 'admin', async page => {           // resetting every class's Friday would clash a teacher with Nursery-A's short Friday: refused
    await openAdmin(page); await pick(page, classSel(page), 'Prep-A');
    has(await cell(page, 'Friday', 'P1').innerText(), /08:00–08:30/, 'Friday is short for Prep-A');
    await openTimings(page, 'All classes', 'Friday');
    await drawer(page).getByRole('button', { name: /Reset to campus schedule/i }).click(); await page.waitForTimeout(300);
    has(await drawer(page).innerText(), /teacher in two classes at once/i); ok(await drawer(page).count() === 1, 'drawer stays open');
    await page.keyboard.press('Escape');
    has(await cell(page, 'Friday', 'P1').innerText(), /08:00–08:30/, 'nothing changed');
  });
  await run(browser, 'CLS-TIME-010', 'admin', async page => {           // drawer fits a phone
    await page.setViewportSize({ width: 390, height: 800 });
    await openAdmin(page); await page.getByRole('button', { name: 'Class timings' }).click(); await drawer(page).waitFor();
    const box = await drawer(page).boundingBox(); ok(box && box.width <= 391, 'drawer fits 390px');
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)), 'no page-level sideways scroll');
  });
  await run(browser, 'CLS-TIME-011', 'teacher', async page => {         // teacher sees each class's real time, ordered by time
    await page.goto(app + '/teacher/timetable', { waitUntil: 'networkidle' }); await page.waitForSelector('#content table');
    await pick(page, page.locator('[role=combobox][aria-label="Day"]'), 'Friday');
    const rows = await page.locator('#content .card').first().locator('tbody tr').allInnerTexts();
    ok(rows.length >= 1, 'has Friday periods'); ok(rows.every(r => /08:\d\d–|09:\d\d–|10:\d\d–/.test(r)), 'Friday times are the short ones: ' + rows.join(' | ').replace(/\s+/g, ' '));
    ok(!rows.some(r => /11:50–12:30/.test(r)), 'no 12:30 finish on Friday');
    const starts = rows.map(r => (r.match(/(\d\d:\d\d)–/) || [])[1]); ok(JSON.stringify(starts) === JSON.stringify([...starts].sort()), 'ordered by start time');
  });
  await run(browser, 'CLS-TIME-012', 'parent', async page => {          // parent: child's own times, grid and day list
    await page.goto(app + '/parent/timetable', { waitUntil: 'networkidle' }); await page.waitForSelector('table.tt-grid');
    has(await page.locator('table.tt-grid').innerText(), /08:00–08:30/, 'Friday short day in the grid');
    await page.getByRole('button', { name: 'Day list' }).click();
    has(await page.locator('section[data-day="5"]').innerText(), /ends 11:20|ends 10:\d\d|ends 11:\d\d/, 'Friday ends early');
    await page.locator('#content').getByText('Zoya Malik').first().click();
    await page.waitForFunction(() => /Nursery-A/.test(document.querySelector('#content h1 + p')?.textContent || ''));
    has(await page.locator('section[data-day="1"]').innerText(), /ends 11:40/, 'Nursery-A ends 11:40');
  });

  await browser.close();
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nSUMMARY: ${results.length - failed}/${results.length} passed` + (failed ? `  (screenshots: ${SHOTS})` : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('ERROR', e.message); process.exit(2); });
