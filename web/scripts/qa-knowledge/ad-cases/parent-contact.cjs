// Parent Contact School tabs.
const K = require('./lib.cjs'); const S = K.suite('parent-contact');
(async () => {
  const { p, log } = await K.session('qa-cg-parent1@ilmchain.test', { width: 1440, height: 900 });
  for (const r of ['complaints', 'ptm']) {
    await S.t(`PA-CON-01-${r}`, 'Smoke', r, 'Cards, pills, month filter; no overflow or console error', async () => {
      log.console.length = 0; await K.go(p, `/parent/${r}`); await p.locator('.pc-list').waitFor({ timeout: 90000 }); await K.w(3000);
      await p.screenshot({ path: `${K.OUT}/shots/con-${r}.png`, fullPage: true });
      K.ok(await p.locator('.pc-list .stat').count() === 3, 'cards'); K.ok(await p.locator('.pc-list .pg-filters').getByText('All months').count() === 1, 'month');
      const rows = p.locator('.pc-note'); if (await rows.count()) { await rows.first().click(); await p.locator('[role=dialog]:visible .pc-tv').waitFor(); await K.w(600); await p.screenshot({ path: `${K.OUT}/shots/con-${r}-view.png` }); await p.keyboard.press('Escape'); await K.w(600); }
      await p.setViewportSize({ width: 390, height: 900 }); await K.w(500); await p.screenshot({ path: `${K.OUT}/shots/con-${r}-m.png` });
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); await p.setViewportSize({ width: 1440, height: 900 });
      K.ok(wide <= 0, `overflow ${wide}`); K.ok(!log.console.length, log.console[0]);
    });
  }
  await S.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
