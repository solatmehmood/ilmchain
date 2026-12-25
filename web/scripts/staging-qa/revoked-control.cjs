// Control for revoked-page.cjs: the same client navigation with a valid session, then with a revoked one; logs API statuses.
const path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('revoked-control');
(async () => {
  const br = await L.launch(); const u = U.get('stg-run-1224-teacher1');
  for (const revoke of [false, true]) {
    const login = async () => { const c = await L.newContext(br, { viewport: { width: 1280, height: 800 } }); await L.uiLogin(c, '/stg-run-1224/login', u.email, u.pw); return c; };
    const a = await login(), b = await login(); const p = a.pages()[0]; await p.waitForTimeout(5000);
    if (revoke) { await L.api(b, 'POST', '/api/auth/signout'); await p.waitForTimeout(10000); }
    const api = []; p.on('response', r => r.url().includes('/api/') && api.push(r.status() + ' ' + new URL(r.url()).pathname));
    await p.waitForSelector('a[href="/teacher/exams"]', { state: 'attached', timeout: 45000 }).catch(() => console.log('no link; at', p.url())); await p.evaluate(() => document.querySelector('a[href="/teacher/exams"]')?.click()); await p.waitForTimeout(12000);
    console.log(revoke ? 'REVOKED' : 'VALID', new URL(p.url()).pathname, (await p.locator('main, body').first().innerText()).replace(/\s+/g, ' ').split('How To Use').pop().slice(0, 260)); console.log('api', [...new Set(api)].join(', '));
    await a.close(); await b.close();
  }
  await br.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
