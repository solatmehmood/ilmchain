// What does a signed-in page show after its session is revoked elsewhere? (stg-run-1224 teacher)
const path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('revoked-page');
(async () => {
  const br = await L.launch(); const u = U.get('stg-run-1224-teacher1');
  const login = async () => { const c = await L.newContext(br, { viewport: { width: 1280, height: 800 } }); await L.uiLogin(c, '/stg-run-1224/login', u.email, u.pw); return c; };
  const a = await login(), b = await login(); const p = a.pages()[0]; await p.waitForTimeout(3000);
  const out = await L.api(b, 'POST', '/api/auth/signout'); console.log('signout elsewhere', out.status); await p.waitForTimeout(10000);
  const look = async label => { const t = (await p.locator('body').innerText()).replace(/\s+/g, ' '); console.log(label, new URL(p.url()).pathname, 'len=' + t.length, t.slice(0, 90)); await p.screenshot({ path: path.join(L.OUT, 'shots', `revoked-${label}.png`) }); };
  await p.locator('a[href="/teacher/exams"]').first().click().catch(e => console.log('click', e.message.split('\n')[0])); await p.waitForTimeout(8000); await look('client-nav');
  const seen = {}; p.on('request', r => { const k = new URL(r.url()).pathname; if (!k.startsWith('/_next/static')) seen[k] = (seen[k] || 0) + 1; }); const nav = []; p.on('framenavigated', f => f === p.mainFrame() && nav.push(new URL(f.url()).pathname)); await p.goto(g.app + '/teacher/diary', { waitUntil: 'commit', timeout: 60000 }); await p.waitForTimeout(20000); await look('full-load'); console.log('navigations', nav.length, nav.slice(0, 8).join(' ')); console.log('top requests', JSON.stringify(Object.entries(seen).sort((x, y) => y[1] - x[1]).slice(0, 8)));
  await p.waitForTimeout(20000); await look('after-40s'); console.log('navigations', nav.length);
  await br.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
