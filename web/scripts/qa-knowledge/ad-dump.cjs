// School Admin: open each primary drawer and print its fields and buttons (read-only, never submits). Helper for writing ad-flows.cjs.
// Usage: SA_OUT=<scratch with ad.json> APP_URL=http://localhost:3013 node scripts/qa-knowledge/ad-dump.cjs
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs');
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ad.json'), 'utf8'));
const { chromium } = require(L.PW);
const CASES = [['', 'Add Student'], ['setup', 'Edit Profile'], ['setup', 'Edit Session'], ['setup', 'Add Event'], ['setup', 'Add Section'], ['setup', 'Add Subject'], ['setup', 'Edit Rules'], ['setup', 'Add Staff'], ['students', 'Import Students'], ['siblings', 'Link Siblings'], ['test-schedule', 'Schedule Test'], ['ptm', 'Schedule PTM'], ['expenses', 'Record Expense'], ['complaints', 'View / Reply']];
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await (await br.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  await p.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', X.U.admin.email); await p.waitForTimeout(300); if (await p.inputValue('input[type=email]') === X.U.admin.email) break; }
  await p.fill('input[type=password]', X.password); await p.keyboard.press('Enter');
  await p.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 });
  for (const [s, b] of CASES) {
    await p.goto(`${L.APP}/admin${s ? '/' + s : ''}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    const btn = p.locator('#content button', { hasText: b }).first();
    if (!await btn.count()) { console.log(`## ${s} :: ${b} -> button not found`); continue; }
    await btn.click(); await p.waitForTimeout(900);
    console.log(`## ${s} :: ${b}\n` + await p.evaluate(() => {
      const d = [...document.querySelectorAll('.drawer, .modal, [role=dialog]')].filter(e => e.offsetParent || e.getClientRects().length).pop();
      if (!d) return '  no overlay';
      const f = [...d.querySelectorAll('input, select, textarea')].map(e => `  ${e.tagName.toLowerCase()} name=${e.name || '-'} type=${e.type} val=${JSON.stringify(e.value)} ph=${JSON.stringify(e.placeholder || '')} max=${e.maxLength > 0 ? e.maxLength : '-'} lbl=${JSON.stringify((e.closest('.field')?.querySelector('.lbl')?.textContent || '').trim())}${e.tagName === 'SELECT' ? ' opts=' + [...e.options].map(o => o.text).join('|') : ''}`);
      return f.join('\n') + '\n  buttons: ' + [...d.querySelectorAll('button')].map(x => x.textContent.trim() + (x.disabled ? ' [disabled]' : '')).join(' | ');
    }));
  }
  await br.close();
})();
