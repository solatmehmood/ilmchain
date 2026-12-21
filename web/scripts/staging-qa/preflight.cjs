// Phase 0 preflight for the staging E2E skill. READ-ONLY. Proves the stack under test is the real database (not mock),
// the deployed app points at the staging Supabase, Super Admin signs in, and prints API latency + function region.
// Usage: cd web && node scripts/staging-qa/preflight.cjs
const L = require('./lib.cjs');
(async () => {
  const g = L.guard('preflight'); const E = L.env; let bad = 0;
  const ok = (m) => L.log('PASS', 'preflight', m), no = (m) => { bad++; L.log('FAIL', 'preflight', m); };
  const H = { 'x-vercel-protection-bypass': E.VERCEL_AUTOMATION_BYPASS_SECRET || '' };
  // 1. URL + deployment protection
  const r0 = await fetch(g.app + '/login', { redirect: 'manual' }); const r1 = await fetch(g.app + '/login', { headers: H });
  (r1.status === 200 ? ok : no)(`app reachable with bypass: ${r1.status} (without: ${r0.status})`);
  // 2. Supabase project reachable + keys
  const a = await fetch(g.supa + '/auth/v1/settings', { headers: { apikey: E.STAGING_SUPABASE_ANON_KEY } });
  (a.status === 200 ? ok : no)(`supabase auth settings: ${a.status}`);
  const s = await fetch(g.supa + '/rest/v1/profiles?select=id&limit=1', { headers: { apikey: E.STAGING_SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + E.STAGING_SUPABASE_SERVICE_ROLE_KEY } });
  (s.status === 200 ? ok : no)(`service key works: ${s.status}`);
  // 3. Deployed bundle uses THIS Supabase project (not prod, not another)
  const html = await (await fetch(g.app + '/login', { headers: H })).text();
  const chunks = [...new Set([...html.matchAll(/\/_next\/static\/[^"']+\.js/g)].map(m => m[0]))].slice(0, 40);
  const hosts = new Set();
  for (const c of chunks) { const t = await (await fetch(g.app + c, { headers: H })).text(); (t.match(/[a-z0-9]{20}\.supabase\.co/g) || []).forEach(h => hosts.add(h)); }
  (hosts.size === 1 && hosts.has(g.sHost) ? ok : no)(`bundle supabase host(s): ${[...hosts].join(',') || 'none'} expected ${g.sHost}`);
  // 4. UI sign-in as Super Admin + real-DB proof (mode:'supabase', no demo tenant)
  const b = await L.launch(); const ctx = await L.newContext(b);
  const { page, errs, url } = await L.uiLogin(ctx, '/login', E.STAGING_SA_EMAIL, E.STAGING_SA_PASSWORD);
  (/\/super-admin/.test(url) ? ok : no)(`super admin landed on ${url}`);
  const txt = (await page.innerText('body')).replace(/\s+/g, ' ');
  const dm = txt.match(/.{0,60}(Beaconwood|Beacons Academy).{0,60}/i);
  (!dm ? ok : no)('no mock demo tenant visible' + (dm ? ' -> ' + dm[0] : ''));
  const sc = await L.api(ctx, 'GET', '/api/super-admin/schools');
  (sc.json && sc.json.mode === 'supabase' ? ok : no)(`API mode=${sc.json && sc.json.mode} status=${sc.status} schools=${sc.json && sc.json.schools && sc.json.schools.length}`);
  // 5. latency x6 + function region
  const ms = []; for (let i = 0; i < 6; i++) ms.push((await L.api(ctx, 'GET', '/api/super-admin/schools')).ms);
  L.log('INFO', 'preflight', `schools API ms: ${ms.join(' ')} (median ${[...ms].sort((x, y) => x - y)[3]})`);
  const hr = await ctx.request.get(g.app + '/api/super-admin/schools'); L.log('INFO', 'preflight', 'x-vercel-id: ' + hr.headers()['x-vercel-id'] + '  (compare function region with DB region)');
  // ERR_NETWORK_CHANGED = known harness flake (QA_PLAYBOOK s5)
  const real = errs.filter(e => !/fonts\.gstatic|ERR_FAILED|ERR_NETWORK_CHANGED/.test(e));
  (real.length === 0 ? ok : no)(`console/page errors: ${real.length} ${real.slice(0, 3).join(' | ')}`);
  await b.close();
  console.log(bad ? `PREFLIGHT FAILED (${bad})` : 'PREFLIGHT OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('ERR', e.message); process.exit(3); });
