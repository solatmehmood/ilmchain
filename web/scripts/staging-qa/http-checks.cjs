// No browser: public/school fields, 404, robots, titles, open-redirect params, garbage cookie, unknown slug.
const L = require('./lib.cjs'); const g = L.guard('http-checks');
const H = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '' };
const get = async (p, extra = {}) => { const r = await fetch(g.app + p, { headers: { ...H, ...extra }, redirect: 'manual', signal: AbortSignal.timeout(60000) }); return { s: r.status, loc: r.headers.get('location'), h: r.headers, t: await r.text() }; };
const title = t => (t.match(/<title>(.*?)<\/title>/) || [])[1];
(async () => {
  const pub = await get('/api/public/school?slug=alhira'); console.log('PUBLIC', pub.s, pub.t.slice(0, 600));
  const nf = await get('/no-such-page-qa'); console.log('404', nf.s, title(nf.t), /ilmchain/i.test(nf.t));
  const rb = await get('/robots.txt'); console.log('ROBOTS', rb.s, rb.t.slice(0, 120).replace(/\n/g, ' '), 'x-robots-tag=', (await get('/login')).h.get('x-robots-tag'));
  for (const p of ['/', '/login', '/alhira/login', '/roshan/login', '/no-such-school-qa/login']) { const r = await get(p); console.log('TITLE', p, r.s, title(r.t)); }
  for (const p of ['/login?next=https://example.com', '/alhira/login?next=//example.com', '/admin?open=x&tab=y&forcePasswordChange=1', '/super-admin?open=sch-2']) { const r = await get(p); console.log('REDIR', p, r.s, r.loc); }
  for (const p of ['/admin', '/executive', '/parent']) { const r = await get(p, { cookie: 'sb-gopqygoeaywdxzyifbiw-auth-token=base64-Z2FyYmFnZQ' }); console.log('GARBAGE', p, r.s, r.loc); }
  const api = await get('/api/admin/classes', { cookie: 'sb-gopqygoeaywdxzyifbiw-auth-token=base64-Z2FyYmFnZQ' }); console.log('GARBAGE api', api.s, api.t.slice(0, 120));
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
