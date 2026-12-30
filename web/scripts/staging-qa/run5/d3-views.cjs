// Day 3 views: part-marked result shows Incomplete, parent report card (Final Term), owner figures, bell items.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d3-views'); const fs = require('fs'), path = require('path');
(async () => {
  const u = logins(); const b = await L.launch(); const todo = (process.argv[2] || 'results,card,owner,bell').split(',');
  const run = async (key, slug, fn) => { const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); let p;
    try { const r = await L.uiLogin(ctx, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); p = r.page;
      const go = async route => { await p.goto(g.app + route, { waitUntil: 'networkidle', timeout: 60000 }); await wait(4000); };
      const text = async n => { await shot(p, n); const t = await p.locator('#content').innerText(); fs.writeFileSync(path.join(L.OUT, n + '.txt'), t); return t.replace(/\s+/g, ' '); };
      await fn(p, go, text, ctx); if (r.errs.length) L.log('FAIL', 'd3-views-console', `${key}: ${r.errs.slice(0, 2).join(' | ')}`);
    } catch (e) { L.log('FAIL', 'd3-views', `${key}: ${e.message.replace(/\s+/g, ' ').slice(0, 250)}`); } await ctx.close(); };
  if (todo.includes('results')) await run('A_ADMIN1', 'crescent-model', async (p, go, text) => {
    await go('/admin/exams'); await p.locator('#content button', { hasText: /^\s*Exams/ }).first().click().catch(() => {}); await wait(2000);
    await p.locator('#content .ss-wrap').first().click(); await wait(500); await p.locator('.ss-list:visible .ss-opt-lbl', { hasText: 'Final Term' }).first().click(); await wait(2500);
    await p.locator('#content .ss-wrap').nth(1).click(); await wait(500); await p.locator('.ss-list:visible .ss-opt-lbl', { hasText: 'Class One-A' }).first().click(); await wait(2000); L.log('INFO', 'd3-results', (await text('d3-admin-results')).slice(0, 900));
  });
  if (todo.includes('card')) await run('A1_P1', 'crescent-model', async (p, go, text) => {
    await go('/parent/report-card'); await p.locator('#content button', { hasText: /^\s*Final Term\s*$/ }).first().click(); await wait(2000); L.log('INFO', 'd3-card', (await text('d3-A1_P1-card-final')).slice(0, 600));
  });
  if (todo.includes('owner')) await run('A_OWNER', 'crescent-model', async (p, go, text) => {
    for (const r of ['/owner', '/owner/finance', '/owner/complaints', '/owner/results']) { await go(r); L.log('INFO', 'd3-owner', `${r}: ${(await text('d3-owner-' + (r.split('/')[2] || 'overview'))).slice(0, 500)}`); }
  });
  if (todo.includes('bell')) for (const [key, slug] of [['A1_P1', 'crescent-model'], ['A_ADMIN1', 'crescent-model'], ['A1_T1', 'crescent-model'], ['A_ACCT1', 'crescent-model'], ['A_OWNER', 'crescent-model']]) await run(key, slug, async p => {
    await wait(3000); await p.locator('button[aria-label*="otification" i]').first().click(); await wait(1200);
    const read = p.getByRole('button', { name: 'Read', exact: true }); const n = await read.count(); if (!n) return L.log('INFO', 'd3-bell', `${key}: empty`);
    const box = await read.first().boundingBox(); const before = new URL(p.url()).pathname; await p.mouse.click(box.x - 170, box.y + box.height / 2); await wait(2500); await shot(p, `d3-bell-${key}-open`);
    const dr = p.locator('.drawer.open'); L.log('INFO', 'd3-bell', `${key}: ${n} item(s), went ${before} to ${new URL(p.url()).pathname}, drawer "${(await dr.count()) ? (await dr.last().innerText()).replace(/\s+/g, ' ').slice(0, 90) : 'none'}"`);
  });
  await b.close();
})();
