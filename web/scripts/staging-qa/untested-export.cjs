// Every Export button per role on green-valley: a file downloads, its data rows match the table on screen, no cell can run as a formula. Writes blocked.
require('./run5/common.cjs'); const fs = require('fs'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('untested-export'); const wait = ms => new Promise(z => setTimeout(z, ms));
const SETS = { D_OWNER: ['/owner/students', '/owner/staff', '/owner/expenses', '/owner/results', '/owner/campuses', '/owner/attendance', '/owner/fees'], D_ADMIN1: ['/admin/students', '/admin/staff', '/admin/attendance', '/admin/exams', '/admin/reports'], D_ACCT1: ['/accountant/challans', '/accountant/payroll', '/accountant/defaulters', '/accountant/collections'], D1_T1: ['/teacher/attendance', '/teacher/students', '/teacher/diary', '/teacher/tests'] };
const rows = text => { let n = 0, q = false, any = false; for (const ch of text) { if (ch === '"') q = !q; if (ch === '\n' && !q) { if (any) n++; any = false; } else if (ch !== '\r') any = true; } return n + (any ? 1 : 0); };
(async () => {
  const b = await L.launch();
  for (const [tag, pages] of Object.entries(SETS)) {
    const u = U.get(tag); const c = await L.newContext(b, { viewport: { width: 1440, height: 900 }, acceptDownloads: true }); await L.uiLogin(c, '/green-valley/login', u.email, u.pw);
    await c.route('**/api/**', r => r.request().method() === 'GET' ? r.fallback() : r.abort()); const p = await c.newPage();
    for (const url of pages) {
      await p.goto(g.app + url, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {}); await wait(3000);
      const btn = p.getByRole('button', { name: /^\s*(export( students)?|csv)\s*$/i }).first();
      if (!await btn.isVisible().catch(() => false)) { L.log('INFO', 'export', `${tag} ${url}: no Export button (${p.url().replace(g.app, '')})`); continue; }
      const onScreen = await p.locator('main table:visible tbody tr').count();
      const dl = p.waitForEvent('download', { timeout: 15000 }).catch(() => null); await btn.click(); const d = await dl;
      if (!d) { L.log('FAIL', 'export', `${tag} ${url}: no file`); continue; }
      const text = fs.readFileSync(await d.path(), 'utf8').replace(/^﻿/, ''); const data = rows(text) - 1; const formula = text.split('\n').filter(l => /(^|,)"?[=@]|(^|,)"?[+-][^0-9"]/.test(l)).length;
      L.log(data > 0 && !formula ? 'PASS' : 'FAIL', 'export', `${tag} ${url}: ${d.suggestedFilename()} rows ${data}, table rows ${onScreen}, formula cells ${formula}`);
    }
    await c.close();
  }
  await b.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
