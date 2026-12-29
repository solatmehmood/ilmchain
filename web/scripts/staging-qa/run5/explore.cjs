// Look at a page (and optionally a drawer) as a saved login. Usage: node explore.cjs <KEY> <slug> <path> [button name]
const { L, logins, wait, shot } = require('./common.cjs');
const g = L.guard('explore');
const [key, slug, route, button] = process.argv.slice(2);
(async () => {
  const u = logins(); const b = await L.launch(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page, errs, url } = await L.uiLogin(ctx, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']);
  console.log('landed', new URL(url).pathname);
  await page.goto(g.app + route, { waitUntil: 'networkidle' }); await wait(1500);
  if (button) { await page.getByRole('button', { name: new RegExp(button, 'i') }).first().click(); await wait(1200); }
  await shot(page, `explore-${key}-${route.replace(/\W+/g, '-')}`);
  console.log((await page.locator('#view, main').first().innerText()).replace(/\n+/g, ' | ').slice(0, 900));
  const form = page.locator('aside form, .drawer form, form').last();
  if (await form.count()) console.log('FIELDS', JSON.stringify(await form.locator('input,select,textarea').evaluateAll(es => es.map(e => `${e.name || e.id}:${e.type}`))), (await form.innerText()).replace(/\n+/g, ' | ').slice(0, 700));
  console.log('errors', errs.join(' | ').slice(0, 300));
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
