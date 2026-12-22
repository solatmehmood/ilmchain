// Phase 2 helper: sign in as one seeded user, open a page, print every API call with status and duration. Usage: node p2-timing.cjs <slug> <tag> <path>
const L = require('./lib.cjs'); const U = require('./users.cjs'); L.guard('p2-timing');
(async () => {
  const [slug, tag, p] = process.argv.slice(2);
  const b = await L.launch(); const ctx = await U.session(b, slug, tag); const page = ctx.pages()[0];
  page.on('requestfinished', async r => { if (r.url().includes('/api/')) { const s = await r.response(); console.log(s.status(), Math.round(r.timing().responseEnd), 'ms', new URL(r.url()).pathname + new URL(r.url()).search); } });
  page.on('response', async r => { if (r.url().includes('/api/') && r.status() >= 400) console.log('ERR', r.status(), new URL(r.url()).pathname, (await r.text().catch(() => '')).slice(0, 200)); });
  page.on('requestfailed', r => r.url().includes('/api/') && console.log('FAILED', new URL(r.url()).pathname, r.failure()?.errorText));
  const t = Date.now(); await page.goto(L.guard('t').app + p, { waitUntil: 'networkidle', timeout: 120000 }).catch(e => console.log('goto', e.message.slice(0, 80)));
  console.log('page', p, '->', new URL(page.url()).pathname, Date.now() - t, 'ms'); await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
