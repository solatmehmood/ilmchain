// Dump each School Setup drawer's fields. Usage: node explore2.cjs
const { L, logins, wait, shot } = require('./common.cjs');
const g = L.guard('explore2');
(async () => {
  const u = logins(); const b = await L.launch(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page } = await L.uiLogin(ctx, '/crescent-model/login', u.A_ADMIN1_EMAIL, u.A_ADMIN1_PW);
  for (const [route, tab, btn] of JSON.parse(process.argv[2])) {
    await page.goto(g.app + route, { waitUntil: 'networkidle' }); await wait(800);
    if (tab) { await page.locator('#view button, main button').filter({ hasText: new RegExp('^\\s*' + tab) }).first().click(); await wait(600); }
    if (!btn) { console.log('TAB', tab, (await page.locator('#view, main').first().innerText()).replace(/\n+/g, ' | ').slice(0, 400)); continue; }
    const loc = page.locator('#view button, main button').filter({ hasText: new RegExp(btn, 'i') });
    if (!(await loc.count())) { console.log('NO BUTTON', tab, btn); continue; }
    await loc.first().click(); await wait(1000);
    const f = page.locator('[role=dialog]').last();
    console.log('DRAWER', btn, tab || '', (await f.innerText()).replace(/\n+/g, ' | ').slice(0, 450));
    console.log('  F', JSON.stringify(await f.locator('input,select,textarea').evaluateAll(es => es.map(e => `${e.name || e.id || e.placeholder}:${e.type}=${e.value.slice(0, 20)}`))));
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
