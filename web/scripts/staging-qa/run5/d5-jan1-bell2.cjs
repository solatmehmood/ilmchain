// 1 Jan: a bell item (its title, not Read) opens the thing it is about.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d5jan-bell2');
(async () => {
  const u = logins(); const b = await L.launch();
  for (const [key, want] of process.argv[2] === 'owner' ? [['A_OWNER', /open complaint/]] : [['A1_P1', /Reading: page 48/], ['A1_P1', /Appreciation/], ['A_ADMIN1', null]]) {
    const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const { page: p } = await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']);
      await wait(3000); await p.locator('button[aria-label*="otification" i]:visible').first().click(); await wait(1200);
      const box = want ? null : await p.getByText('Mark All Read').boundingBox();
      if (want) await p.getByText(want).filter({ visible: true }).first().click(); else { await shot(p, 'd5jan-bell-admin'); await p.mouse.click(box.x - 150, box.y + 65); }
      await wait(2500); await shot(p, `d5jan-bell2-${key}`);
      L.log('INFO', 'd5jan-bell2', `${key} ${want || 'first item'}: ${new URL(p.url()).pathname}${new URL(p.url()).search}; drawer ${(await p.locator('.drawer.open').count()) ? (await p.locator('.drawer.open').last().innerText()).replace(/\s+/g, ' ').slice(0, 120) : 'none'}`);
    } catch (e) { L.log('FAIL', 'd5jan-bell2', `${key}: ${e.message.split('\n')[0]}`); }
    await c.close();
  }
  await b.close();
})();
