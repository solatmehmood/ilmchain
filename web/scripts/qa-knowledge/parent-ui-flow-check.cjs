// Parent Module UI, Routes, Legacy Redirects, Button Alignment/Naming, Form Validation & Flow Test Suite.
// Works in both mock mode and Supabase mode against a running dev/prod server.
// Usage:
//   APP_URL=http://127.0.0.1:3010 node scripts/qa-knowledge/parent-ui-flow-check.cjs

const { PW } = require('../design-qa/roles.cjs');
const { chromium } = require(PW);

const APP = process.env.APP_URL || 'http://127.0.0.1:3010';
const results = [];
const rec = (name, ok, detail = '') => {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''));
};

const PARENT_ROUTES = [
  { path: '/parent', name: 'Overview' },
  { path: '/parent/fees', name: 'Fees & Receipts' },
  { path: '/parent/diary', name: 'Daily Diary' },
  { path: '/parent/online', name: 'Online Classes' },
  { path: '/parent/tests', name: 'Tests & Results' },
  { path: '/parent/report-card', name: 'Report Card' },
  { path: '/parent/complaints', name: 'Complaints & Feedback' },
  { path: '/parent/ptm', name: 'Parent Meetings' },
  { path: '/parent/guides', name: 'How To Use' },
  { path: '/parent/settings', name: 'Account Settings' },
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
    await page.waitForTimeout(1000);
    for (let i = 0; i < 8; i++) {
      await page.fill('input[type=email]', 'imran.malik@family.pk');
      await page.waitForTimeout(250);
      if ((await page.inputValue('input[type=email]')) === 'imran.malik@family.pk') break;
    }
    await page.fill('input[type=password]', 'Beacons@2026');
    await page.click('button[type=submit]');
    await page.waitForURL(/\/parent/, { timeout: 60000 });
    rec('flow: parent login lands on /parent', new URL(page.url()).pathname === '/parent', page.url());

    // 2. Routes, Shell, No-SMS Rule & .page-actions Button Alignment
    for (const r of PARENT_ROUTES) {
      await page.goto(APP + r.path, { waitUntil: 'networkidle', timeout: 90000 });
      await page.waitForTimeout(700);

      const shellOk = await page.evaluate(() => Boolean(document.querySelector('#sidebar') && document.querySelector('.topbar') && document.querySelector('#content')));
      rec(`route ${r.path}: renders shell + #content`, shellOk);

      const hasSms = await page.evaluate(() => /\bSMS\b/i.test(document.body.innerText));
      rec(`content ${r.path}: no SMS wording`, !hasSms);

      const align = await page.evaluate(() => {
        const btns = [...document.querySelectorAll('.page-actions button, .page-actions a.btn')].filter((el) => el.offsetParent !== null);
        if (btns.length < 2) return { skip: true, count: btns.length };
        const rects = btns.map((el) => {
          const b = el.getBoundingClientRect();
          return { label: el.innerText.trim(), h: Math.round(b.height), mid: Math.round(b.top + b.height / 2) };
        });
        const hs = rects.map((x) => x.h);
        const ms = rects.map((x) => x.mid);
        return { skip: false, maxHDiff: Math.max(...hs) - Math.min(...hs), maxMidDiff: Math.max(...ms) - Math.min(...ms), rects };
      });
      if (!align.skip) {
        rec(`alignment ${r.path}: uniform height & vertical center in .page-actions`, align.maxHDiff <= 1 && align.maxMidDiff <= 2, JSON.stringify(align.rects));
      }
    }

    // 3. Legacy redirects + catch-all route
    for (const [from, to] of [
      ['/parent/exams', '/parent/tests'],
      ['/parent/feedback', '/parent/complaints'],
      ['/parent/attendance', '/parent'],
    ]) {
      await page.goto(APP + from, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForURL((u) => new URL(u).pathname === to, { timeout: 10000 }).catch(() => {});
      const landed = new URL(page.url()).pathname;
      rec(`redirect ${from} -> ${to}`, landed === to, `landed ${landed}`);
    }
    await page.goto(APP + '/parent/non-existent-subpage', { waitUntil: 'networkidle', timeout: 90000 });
    rec('route /parent/[...slug]: renders placeholder without crash', await page.locator('#content').isVisible());

    // 4. Child Switcher flow on Overview
    await page.goto(APP + '/parent', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(700);
    const childBtns = page.locator('.child-bar button');
    if ((await childBtns.count()) >= 2) {
      const firstLabel = (await childBtns.nth(0).innerText()).trim();
      const secondLabel = (await childBtns.nth(1).innerText()).trim();
      await childBtns.nth(1).click();
      await page.waitForTimeout(400);
      const secondActive = await childBtns.nth(1).evaluate((el) => el.classList.contains('on') || el.getAttribute('aria-pressed') === 'true');
      rec('flow: Child Switcher switches active child', secondActive, `${firstLabel} -> ${secondLabel}`);
    }

    // 5. Complaints & Feedback flow: Submit Complaint / Feedback CTA, FormError & valid submission
    await page.goto(APP + '/parent/complaints', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(700);
    const hasProperCta = (await page.locator('.page-actions button:text-is("Submit Complaint / Feedback")').count()) === 1;
    const hasOldSendMsg = (await page.locator('.page-actions button:text-is("Send Message")').count()) > 0;
    rec('complaints: button labeled "Submit Complaint / Feedback" (not "Send Message")', hasProperCta && !hasOldSendMsg);

    await page.click('.page-actions button:text-is("Submit Complaint / Feedback")');
    await page.waitForSelector('#fb-form');
    await page.click('button[form=fb-form]');
    const fbErr = await page.waitForSelector('#fb-form .form-error.show', { timeout: 3000 }).then(() => true).catch(() => false);
    rec('complaints: empty submit shows FormError', fbErr);

    await page.fill('#fb-form input[name=subject]', 'QA Parent Complaint');
    await page.fill('#fb-form textarea[name=body]', 'Checking complaint submission flow.');
    await page.click('button[form=fb-form]');
    const fbToast = await page.waitForSelector('#toasts .toast', { timeout: 4000 }).then(() => true).catch(() => false);
    rec('complaints: valid complaint submission shows toast', fbToast);

    // 6. Fees flow: voucher drawer must NOT expose "Record payment" (security guard)
    await page.goto(APP + '/parent/fees', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(700);
    const feeRow = page.locator('#content tbody tr.click, #content tbody tr.clickable').first();
    if ((await feeRow.count()) > 0) {
      await feeRow.click();
      await page.waitForSelector(':is(.modal,.drawer).open', { timeout: 4000 });
      const hasRecordPay = (await page.locator(':is(.modal,.drawer).open button:has-text("Record payment")').count()) > 0;
      rec('security UI: parent voucher drawer hides "Record payment"', !hasRecordPay);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }

    // 7. Quick Search (Ctrl+K)
    await page.keyboard.press('Control+k');
    const cmdkOpen = await page.waitForFunction(() => {
      const el = document.querySelector('#cmdk');
      return el && !el.hidden;
    }, null, { timeout: 4000 }).then(() => true).catch(() => false);
    rec('shell: Ctrl+K opens quick search', cmdkOpen);
    await page.keyboard.press('Escape');

    // 8. Mobile 375px check
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(APP + '/parent', { waitUntil: 'networkidle', timeout: 90000 });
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
    const U = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const K = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (U && K) {
      await fetch(U + '/rest/v1/issues?subject=eq.' + encodeURIComponent('QA Parent Complaint'), {
        method: 'DELETE',
        headers: { apikey: K, Authorization: 'Bearer ' + K },
      }).catch(() => {});
    }
  }

  const failed = results.filter((x) => !x).length;
  console.log(`\nPARENT UI & FLOW SUITE: ${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('CRASH:', e);
  process.exit(2);
});
