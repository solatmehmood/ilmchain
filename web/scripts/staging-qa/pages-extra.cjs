// Pages the walk does not reach: public pages, unknown URLs under each portal (and their guards), and the year pages after Start New Year.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('pages-extra');
(async () => {
  const S = L.serviceClient(), br = await L.launch(), out = [];
  const rec = (id, ok, info = '') => { out.push({ id, ok: !!ok, info }); console.log(ok ? 'PASS' : 'FAIL', id, String(info).slice(0, 150)); };
  const campus = (await S.from('campuses').select('slug,schools!inner(slug)').eq('schools.slug', 'alhira').limit(1).single()).data.slug;
  const visit = async (p, url) => { const errs = []; const onE = e => errs.push(e.message.slice(0, 100)), onC = m => m.type() === 'error' && errs.push(m.text().slice(0, 100)); p.on('pageerror', onE); p.on('console', onC);
    let r; for (let i = 0; i < 3; i++) { errs.length = 0; try { r = await p.goto(g.app + url, { waitUntil: 'networkidle', timeout: 60000 }); await p.waitForTimeout(2500); } catch (e) { errs.push(e.message.split('\n')[0]); } if (!errs.some(e => /ERR_|Failed to fetch|Loading chunk/.test(e))) break; await p.waitForTimeout(8000); }
    p.off('pageerror', onE); p.off('console', onC); const t = (await p.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' '); return { status: r?.status(), t, errs, at: new URL(p.url()).pathname }; };
  const demo = /Beaconwood|Riverside Montessori/;
  const anon = await L.newContext(br, { viewport: { width: 1280, height: 800 } }); const ap = await anon.newPage();
  for (const [route, url] of [['/', '/'], ['/login', '/login'], ['/[schoolSlug]/login', '/alhira/login'], ['/[schoolSlug]/[campusSlug]/login', `/alhira/${campus}/login`], ['/reset-password', '/reset-password'], ['/design-system', '/design-system']]) {
    const v = await visit(ap, url); const errs = v.errs.filter(e => !/status of 40[134]/.test(e));
    rec('page:public:' + route, v.t.length > 0 && !errs.length && !demo.test(v.t) && !/CH-20\d\d|STU-\d/.test(v.t) && !/Something went wrong/i.test(v.t), `${v.status} ${v.at} errs=${errs.slice(0, 2).join(' | ')} ${demo.test(v.t) ? 'DEMO DATA' : ''} ${v.t.slice(0, 60)}`);
  }
  const roles = [['superadmin', 'super-admin'], ['owner', 'executive'], ['admin', 'admin'], ['accountant', 'accountant'], ['teacher', 'teacher'], ['parent', 'parent']];
  const tag = { owner: 'owner', admin: 'admin1', accountant: 'acct1', teacher: 'teacher1', parent: 'fam1' }; const ctxs = {};
  const login = async (role, school) => { const c = await L.newContext(br, { viewport: { width: 1280, height: 800 } }); const u = role === 'superadmin' ? { email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD } : U.get(`${school}-${tag[role]}`); await L.uiLogin(c, role === 'superadmin' ? '/login' : `/${school}/login`, u.email, u.pw); return c; };
  for (const [role, seg] of roles) for (const [sch, letter] of role === 'superadmin' ? [['', 'platform']] : [['alhira', 'A'], ['roshan', 'B']]) {
    const c = await login(role, sch); if (letter !== 'B') ctxs[role] = c; const p = c.pages()[0]; const v = await visit(p, `/${seg}/qa-no-such-page`); const errs = v.errs.filter(e => !/status of 40[134]/.test(e));
    rec(`page:${role}:${letter}:/${seg}/[...slug]`, !errs.length && !demo.test(v.t) && !/Something went wrong/i.test(v.t) && v.t.length > 0, `${v.status} ${v.at} ${errs.slice(0, 2).join(' | ')} ${v.t.slice(0, 80)}`);
    if (letter === 'B') await c.close();
  }
  for (const [role, seg] of roles) {
    const bad = []; let n = 0;
    for (const [who, c] of [['anonymous', anon], ...Object.entries(ctxs).filter(([r]) => r !== role)]) { const r = await c.request.get(`${g.app}/${seg}/qa-no-such-page`, { maxRedirects: 0, timeout: 60000 }); n++; const loc = r.headers()['location'] || ''; if (!(r.status() >= 300 && r.status() < 400 && !loc.includes(`/${seg}/`)) && r.status() !== 404) bad.push(`${who}:${r.status()}`); }
    rec(`pageguard:/${seg}/[...slug]`, !bad.length, `${n} wrong-role requests, not refused: ${bad.join() || 'none'}`);
  }
  const u = U.get('stg-run-1224-admin1'); const c = await L.newContext(br, { viewport: { width: 1280, height: 800 } }); await L.uiLogin(c, '/stg-run-1224/login', u.email, u.pw); const p = c.pages()[0];
  for (const url of ['/admin', '/admin/students', '/admin/alumni', '/admin/setup']) { const v = await visit(p, url); rec('year:' + url, !v.errs.length && !/Something went wrong/i.test(v.t) && (url !== '/admin' || /2027/.test(v.t)), v.errs.slice(0, 2).join() || v.t.slice(0, 80)); }
  fs.writeFileSync(path.join(L.OUT, 'logs', 'pages-extra.json'), JSON.stringify(out, null, 1)); console.log(`checks ${out.length}, failed ${out.filter(x => !x.ok).length}`); await br.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
