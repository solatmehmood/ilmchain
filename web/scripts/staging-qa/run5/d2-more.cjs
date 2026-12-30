// Day 2: owner renames School C and puts the name back, staff directory count, bell items open something,
// second child's fees in a sibling parent's account.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d2-more');
const out = (ok, s, m) => L.log(ok ? 'PASS' : 'FAIL', s, m);
(async () => {
  const b = await L.launch(); const u = logins(); const s = L.serviceClient();
  const open = async (slug, key) => { const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(ctx, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { ctx, p: r.page }; };
  const go = async (p, route) => { await p.goto(g.app + route, { waitUntil: 'networkidle', timeout: 90000 }); await wait(5000); };
  const step = async (name, fn) => { try { await fn(); } catch (e) { L.log('FAIL', name, e.message.replace(/\s+/g, ' ').slice(0, 200)); } };
  await step('d2-owner-name', async () => {
    const { p, ctx } = await open('riverside-academy', 'C_OWNER'); const name = 'Riverside Learning Academy';
    for (const next of [name + ' Multan', name]) {
      await go(p, '/owner/settings'); await p.locator('#sg-school-name').fill(next);
      const res = p.waitForResponse(r => r.url().includes('/api/') && !r.url().includes('ui-state') && r.request().method() !== 'GET', { timeout: 40000 });
      await p.getByRole('button', { name: /Save School Name/i }).click(); const r = await res; await wait(2000);
      const row = (await s.from('schools').select('name').eq('slug', 'riverside-academy').single()).data;
      await go(p, '/owner/settings'); const shown = await p.locator('#sg-school-name').inputValue();
      out(row.name === next && shown === next, 'd2-owner-name', `${r.status()} saved "${row.name}", shown after reload "${shown}"`);
    }
    await ctx.close();
  });
  await step('d2-staff-directory', async () => {
    for (const [k, slug] of [['A', 'crescent-model'], ['B', 'margalla-heights'], ['C', 'riverside-academy']]) {
      const { p, ctx } = await open(slug, k + '_OWNER'); await go(p, '/owner/staff'); await shot(p, `d2-${k}-staff`);
      const sch = (await s.from('schools').select('id').eq('slug', slug).single()).data;
      const db = (await s.from('profiles').select('full_name,role').eq('school_id', sch.id)).data.filter(x => !['parent', 'group', 'student'].includes(x.role));
      const text = await p.locator('#content').innerText(); const missing = db.filter(x => !text.includes(x.full_name)).map(x => x.full_name);
      out(!missing.length, 'd2-staff-directory', `${k}: ${db.length} staff in database, missing on screen: ${missing.join(', ') || 'none'}`); await ctx.close();
    }
  });
  for (const [slug, key] of [['crescent-model', 'A1_PSIB'], ['crescent-model', 'A1_T1'], ['crescent-model', 'A_ADMIN1'], ['crescent-model', 'A_ACCT1'], ['crescent-model', 'A_OWNER']]) await step('d2-bell', async () => {
    const { p, ctx } = await open(slug, key); await wait(5000);
    await p.locator('#bell-wrap > button').click(); await wait(700); const items = p.locator('#bell-menu .notif'); const n = await items.count();
    if (!n) { const t = await p.locator('#bell-menu').innerText(); out(/caught up/i.test(t), 'd2-bell', `${key}: empty menu`); return ctx.close(); }
    const first = (await items.first().innerText()).replace(/\s+/g, ' '); const from = p.url(); await items.first().click(); await wait(3500);
    const drawer = await p.locator('[role=dialog]:visible').count(); await shot(p, `d2-bell-${key}`);
    out(p.url() !== from || drawer > 0, 'd2-bell', `${key}: ${n} items, "${first.slice(0, 70)}" opened ${drawer ? 'a drawer' : new URL(p.url()).pathname + new URL(p.url()).search}`); await ctx.close();
  });
  await step('d2-second-child', async () => {
    for (const [slug, key, name, due] of [['crescent-model', 'A1_PSIB', 'Fahad Malik', '8,500'], ['margalla-heights', 'B1_PSIB', 'Hassan Butt', '16,200']]) {
      const { p, ctx } = await open(slug, key); await go(p, '/parent/fees'); await p.locator('#content button', { hasText: name }).first().click(); await wait(2000);
      const t = await p.locator('#content').innerText(); await shot(p, `d2-${key}-second-child`); out(t.includes(due), 'd2-second-child', `${name}: PKR ${due} shown ${t.includes(due)}`); await ctx.close();
    }
  });
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
