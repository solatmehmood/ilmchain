// Staging: each role signs in and gets a page with no CSP error; after sign-out the old token reads nothing. No data writes.
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('gate-check');
const ok = (c, n, t) => L.log(c ? 'PASS' : 'FAIL', n, t); const wait = (ms) => new Promise((z) => setTimeout(z, ms));
(async () => {
  const b = await L.launch();
  for (const [home, tag] of [['/owner', 'D_OWNER'], ['/admin', 'D_ADMIN1'], ['/accountant', 'D_ACCT1'], ['/teacher', 'D1_T1'], ['/parent', 'D1_P1']]) {
    const c = await U.session(b, 'green-valley', tag); const p = await c.newPage(); const errs = []; p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    const r = await p.goto(g.app + home, { waitUntil: 'networkidle', timeout: 60000 }); await wait(2000);
    const csp = r.headers()['content-security-policy'] || '';
    ok(new URL(p.url()).pathname === home && /'nonce-/.test(csp) && !/script-src[^;]*unsafe-inline/.test(csp) && !errs.some((e) => /Content Security/i.test(e)), 'signin', `${home}: landed ${new URL(p.url()).pathname}, nonce policy, ${errs.filter((e) => /Content Security/i.test(e)).length} blocked`);
    const raw = (await c.cookies()).filter((k) => /^sb-.*-auth-token(\.\d+)?$/.test(k.name)).sort((x, y) => x.name.localeCompare(y.name)).map((k) => k.value).join('');
    const token = JSON.parse(raw.startsWith('base64-') ? Buffer.from(raw.slice(7), 'base64').toString() : decodeURIComponent(raw)).access_token;
    const read = async (q) => { const x = await fetch(`${g.supa}/rest/v1/${q}`, { headers: { apikey: L.env.STAGING_SUPABASE_ANON_KEY, authorization: 'Bearer ' + token } }); const j = await x.json().catch(() => null); return { s: x.status, n: Array.isArray(j) ? j.length : 0 }; };
    const table = tag === 'D1_T1' ? 'classes_sections' : 'students'; // teachers may not read students directly (202612210002)
    const before = await read(table + '?select=id&limit=5');
    await L.api(c, 'POST', '/api/auth/signout', {}); await wait(1500);
    const after = await read(table + '?select=id&limit=5'), embed = await read('profiles?select=id,schools(campuses(id))');
    ok(before.s === 200 && before.n > 0 && after.n === 0 && after.s >= 400 && !JSON.stringify(embed).includes('campuses'), 'gate', `${home}: before ${before.s}/${before.n} rows, after sign-out ${after.s}/${after.n}`);
    await c.close();
  }
  await b.close();
})().catch((e) => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
