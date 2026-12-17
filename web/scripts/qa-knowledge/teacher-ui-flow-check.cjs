// Teacher Module UI, Routes, Button Alignment/Naming, Form Validation & Interactive Flow Test Suite.
// Works in both mock mode and Supabase mode against a running dev/prod server.
// Usage:
//   APP_URL=http://127.0.0.1:3010 node scripts/qa-knowledge/teacher-ui-flow-check.cjs

const { PW } = require('../design-qa/roles.cjs');
const { chromium } = require(PW);

const APP = process.env.APP_URL || 'http://127.0.0.1:3010';
const results = [];
const rec = (name, ok, detail = '') => {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
};

const TEACHER_ROUTES = [
  { path: '/teacher', name: 'Overview', hasExports: false },
  { path: '/teacher/attendance', name: 'Daily Attendance', hasExports: true, primaryBtn: 'Mark All Present' },
  { path: '/teacher/diary', name: 'Daily Diary', hasExports: true, primaryBtn: 'Post Diary / Notice' },
  { path: '/teacher/online', name: 'Online Classes', hasExports: true, primaryBtn: 'Schedule Online Class' },
  { path: '/teacher/tests', name: 'Tests And Exams', hasExports: true, primaryBtn: 'Schedule Test / Exam' },
  { path: '/teacher/exams', name: 'Exam Marks', hasExports: true },
  { path: '/teacher/feedback', name: 'Feedback', hasExports: true, primaryBtn: 'Submit Feedback' },
  { path: '/teacher/ptm', name: 'Parent Meetings', hasExports: true, primaryBtn: 'Schedule PTM' },
  { path: '/teacher/guides', name: 'How To Use', hasExports: false },
  { path: '/teacher/settings', name: 'Account Settings', hasExports: false },
  { path: '/teacher/students', name: 'My Students (app-only)', hasExports: false },
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);

  const consoleErrs = [];
  const pageErrs = [];
  const apiErrs = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon/i.test(m.text())) consoleErrs.push(m.text().slice(0, 160));
  });
  page.on('pageerror', (e) => pageErrs.push(e.message));
  page.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 400) apiErrs.push(`${r.status()} ${r.request().method()} ${r.url().replace(APP, '')}`);
  });
  page.on('popup', (p) => p.close().catch(() => {}));

  try {
    // 1. Login flow
    await page.goto(APP + '/beacons/login', { waitUntil: 'networkidle', timeout: 90000 });
    await page.fill('input[type=email]', 'sarah.ahmed@beacons.edu');
    await page.fill('input[type=password]', 'Beacons@2026');
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/teacher/, { timeout: 60000 });
    rec('flow: teacher login lands on /teacher', new URL(page.url()).pathname === '/teacher', page.url());

    // 2. Routes, Shell, No-SMS Rule, Export Naming & Button Alignment across all teacher pages
    for (const r of TEACHER_ROUTES) {
      await page.goto(APP + r.path, { waitUntil: 'networkidle', timeout: 90000 });
      await page.waitForTimeout(800);

      const shellOk = await page.evaluate(() => Boolean(document.querySelector('#sidebar') && document.querySelector('.topbar') && document.querySelector('#content')));
      rec(`route ${r.path}: renders shell + #content`, shellOk);

      const hasSms = await page.evaluate(() => /\bSMS\b/i.test(document.body.innerText));
      rec(`content ${r.path}: no SMS wording`, !hasSms);

      if (r.hasExports) {
        const btnAudit = await page.evaluate(() => {
          const btns = [...document.querySelectorAll('.page-actions button, .page-actions a.btn')].filter((el) => el.offsetParent !== null);
          const labels = btns.map((el) => el.innerText.replace(/\s+/g, ' ').trim());
          const rects = btns.map((el) => {
            const b = el.getBoundingClientRect();
            return { label: el.innerText.trim(), h: Math.round(b.height), mid: Math.round(b.top + b.height / 2) };
          });
          const heights = rects.map((x) => x.h);
          const mids = rects.map((x) => x.mid);
          const maxHDiff = heights.length ? Math.max(...heights) - Math.min(...heights) : 0;
          const maxMidDiff = mids.length ? Math.max(...mids) - Math.min(...mids) : 0;
          return { labels, rects, maxHDiff, maxMidDiff };
        });

        const hasCsv = btnAudit.labels.includes('Export CSV');
        const hasPdf = btnAudit.labels.includes('Export PDF');
        const hasBareExport = btnAudit.labels.includes('Export') || btnAudit.labels.includes('CSV') || btnAudit.labels.includes('PDF');
        rec(`buttons ${r.path}: clean Export CSV + Export PDF (no redundant Export/CSV)`, hasCsv && hasPdf && !hasBareExport, btnAudit.labels.join(' | '));
        rec(`alignment ${r.path}: uniform height & vertical center in .page-actions`, btnAudit.maxHDiff <= 1 && btnAudit.maxMidDiff <= 2, JSON.stringify(btnAudit.rects));
      }
    }

    // Catch-all route
    await page.goto(APP + '/teacher/non-existent-subpage', { waitUntil: 'networkidle', timeout: 90000 });
    rec('route /teacher/[...slug]: renders placeholder without crash', await page.locator('#content').isVisible());

    // 3. Overview interactive flow: filters, tabs & quick search
    await page.goto(APP + '/teacher', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(800);
    await page.keyboard.press('Control+k');
    const cmdkOpen = await page.waitForFunction(() => {
      const el = document.querySelector('#cmdk');
      return el && !el.hidden;
    }, null, { timeout: 4000 }).then(() => true).catch(() => false);
    rec('shell: Ctrl+K opens quick search', cmdkOpen);
    await page.keyboard.press('Escape');

    // 4. Daily Attendance flow: Leave button, Mark All Present, Save, Export CSV modal
    await page.goto(APP + '/teacher/attendance', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(1000);
    await page.click('.page-actions button:text-is("Export CSV")');
    const attExpModal = await page.waitForSelector(':is(.modal,.drawer).open:has-text("Export Attendance")', { timeout: 4000 }).then(() => true).catch(() => false);
    rec('attendance: Export CSV opens multi-report modal', attExpModal);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    const hasRows = (await page.locator('#att-body tr[data-sid]').count()) > 0;
    if (hasRows) {
      await page.click('.page-actions button:has-text("Mark All Present")');
      await page.click('#att-body tr[data-sid] >> nth=0 >> .att-btns button.Lv');
      const lvSelected = await page.locator('#att-body tr[data-sid] >> nth=0 >> .att-btns button.Lv.on').count();
      rec('attendance: Leave (Lv) status selectable', lvSelected === 1);
      await page.click('#content .card-foot button:has-text("Save Attendance")');
      const savedToast = await page.waitForSelector('#toasts .toast:has-text("Attendance saved")', { timeout: 4000 }).then(() => true).catch(() => false);
      rec('attendance: Save Attendance succeeds with Leave status', savedToast);
    }

    // 5. Exam Marks flow: Export CSV modal + out-of-range validation
    await page.goto(APP + '/teacher/exams', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(1000);
    await page.click('.page-actions button:text-is("Export CSV")');
    const mkExpModal = await page.waitForSelector(':is(.modal,.drawer).open:has-text("Export Marks")', { timeout: 4000 }).then(() => true).catch(() => false);
    rec('exams: Export CSV opens multi-report modal', mkExpModal);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);

    if ((await page.locator('#content input.marks-in').count()) > 0) {
      await page.fill('#content input.marks-in >> nth=0', '95');
      await page.click('#content .card-foot button:has-text("Save Marks")');
      const rangeErr = await page.waitForSelector('#toasts .toast:has-text("Fix out-of-range marks")', { timeout: 4000 }).then(() => true).catch(() => false);
      rec('exams: rejects written marks > 70', rangeErr);
    }

    // 6. PTM flow: HTTPS enforcement on online link
    await page.goto(APP + '/teacher/ptm', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(800);
    await page.click('.page-actions button:has-text("Schedule PTM")');
    await page.waitForSelector('#ptm-form');
    await page.fill('#ptm-form textarea[name=agenda]', 'Quarterly review');
    // Format uses SearchSelect combobox (input.ss-input + .ss-menu .ss-opt)
    const modeInput = page.locator('#ptm-form .field:has(.lbl:has-text("Format")) .ss-input');
    if (await modeInput.count()) {
      await modeInput.click();
      await page.locator('.ss-menu .ss-opt:has-text("Online")').click();
    } else {
      await page.selectOption('#ptm-form select[name=mode]', 'Online');
    }
    await page.fill('#ptm-form input[name=link]', 'http://insecure.example.com/meet');
    await page.click('button[form=ptm-form]');
    const httpsErr = await page.waitForSelector('.form-error.show:has-text("https://")', { timeout: 3000 }).then(() => true).catch(() => false);
    rec('ptm: rejects non-https meeting link', httpsErr);
    await page.keyboard.press('Escape');

    // 7. Diary form validation (empty submit marks invalid fields + shows FormError)
    await page.goto(APP + '/teacher/diary', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(800);
    await page.click('.page-actions button:has-text("Post Diary")');
    await page.waitForSelector('#diary-form');
    await page.click('button[form=diary-form]');
    const diaryErr = await page.waitForSelector('#diary-form .form-error.show', { timeout: 3000 }).then(() => true).catch(() => false);
    rec('diary: empty submit shows FormError', diaryErr);
    await page.keyboard.press('Escape');

    // 8. Responsive check at 375px mobile (bottom nav visible, no horizontal overflow on overview)
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(APP + '/teacher', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(600);
    const mobileOk = await page.evaluate(() => {
      const bnav = document.querySelector('#bnav');
      const overflow = document.documentElement.scrollWidth > window.innerWidth + 2;
      return Boolean(bnav && getComputedStyle(bnav).display !== 'none' && !overflow);
    });
    rec('mobile 375px: #bnav visible & no horizontal overflow', mobileOk);

    // 9. Zero runtime errors
    rec('runtime: zero console/page/API 4xx+ errors', consoleErrs.length === 0 && pageErrs.length === 0 && apiErrs.length === 0, [...consoleErrs, ...pageErrs, ...apiErrs].slice(0, 5).join(' || '));
  } finally {
    await browser.close();
  }

  const failed = results.filter((x) => !x).length;
  console.log(`\nTEACHER UI & FLOW SUITE: ${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('CRASH:', e);
  process.exit(2);
});
