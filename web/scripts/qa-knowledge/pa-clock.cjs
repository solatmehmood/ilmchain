// Parent time-of-day checks: online class state at fixed PKT times (page.clock), incl. a class that runs past midnight. Needs pa-setup fixture.
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW);
const F = JSON.parse(fs.readFileSync(path.join(L.OUT, 'pa.json'), 'utf8'));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  for (const [label, iso] of [['23:55 PKT 17 Dec (class started 5 min ago)', '2026-12-17T18:55:00Z'], ['00:10 PKT 18 Dec (class still running, 40 min from 23:50)', '2026-12-17T19:10:00Z'], ['00:31 PKT 18 Dec (ended)', '2026-12-17T19:31:00Z']]) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
    await p.goto(`${L.APP}/${F.A.slug}/login`); await p.fill('input[type=email]', F.U.p1.email); await p.fill('input[type=password]', F.password);
    await p.getByRole('button', { name: /sign in/i }).click(); await p.waitForURL(/\/parent/);
    await p.clock.setFixedTime(new Date(iso));
    for (const r of ['/online', '']) {
      await p.goto(`${L.APP}/parent${r}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(900);
      const t = (await p.locator('#content').innerText()).replace(/\n+/g, ' | ');
      const live = /Live/.test(t), mid = (t.match(/QA-Test Midnight[^|]*\|[^|]*\|[^|]*\|?[^|]*/) || [''])[0];
      console.log(`OBS [${label}] /parent${r} today=${(t.match(/(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*day, \d+ \w+ 2026/) || [''])[0]} live=${live} midnightRow=${mid.replace(/\s+/g, ' ').slice(0, 140)}`);
      if (r === '/online') console.log('   ' + t.split('QA-TEST')[1]?.slice(0, 520));
    }
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error('CLOCK FAIL', e.stack); process.exit(1); });
