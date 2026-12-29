// Every page of every role at 1440 and 390: overflow, page order (head, cards, pills/filters, list), tray tabs, raw ids, errors.
const K = require('./lib.cjs'); const { state } = K;
(async () => {
  const sc = state.school; const st = Object.fromEntries(state.staff.map((s) => [s.key, s]));
  const who = [['superadmin', '/login', state.sa.email, K.L.TP], ['owner', `/${sc.slug}/login`, sc.owner, sc.ownerPassword], ['admin', `/${sc.slug}/login`, st.admin1.email, st.admin1.password], ['accountant', `/${sc.slug}/login`, st.acct1.email, st.acct1.password], ['teacher', `/${sc.slug}/login`, st.t1.email, st.t1.password], ['parent', `/${sc.slug}/login`, state.parent.email, state.parent.password]].filter((x) => !process.argv[2] || process.argv[2] === x[0]);
  let pages = 0, found = 0, views = 0;
  for (const [role, route, email, pw] of who) {
    const U = await K.open(role, route, email, pw); const p = U.p;
    const links = await p.evaluate(() => [...new Set([...document.querySelectorAll('nav a[href], aside a[href]')].map((a) => a.getAttribute('href').split('?')[0]).filter((h) => h.startsWith('/')))]);
    if (role === 'parent') links.push(...['timetable', 'syllabus', 'tests', 'online', 'report-card', 'remarks', 'complaints', 'ptm'].map((x) => links[0] + '/' + x).filter((x) => !links.includes(x)));
    for (const vw of [1440, 390]) {
      await p.setViewportSize({ width: vw, height: 900 });
      for (const l of links) {
        const n = K.errors.length; const say = (x) => { found++; console.log(`${role} ${vw} ${l}: ${x}`); };
        try { await p.goto(K.APP + l, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#content h1', { timeout: 30000 }); await K.w(2500); } catch { say('did not load'); continue; }
        pages++;
        const check = () => p.evaluate(() => {
          const out = []; const c = document.querySelector('#content');
          const o = document.documentElement.scrollWidth - innerWidth; if (o > 1) out.push('overflow +' + o);
          const vis = (e) => e.getClientRects().length > 0 && e.getBoundingClientRect().height > 0;
          const stats = [...c.querySelectorAll('.stats')].find(vis);
          if (stats) { const top = stats.getBoundingClientRect().top; const above = [...c.querySelectorAll('.pg-filters, .pg-tabs, .seg-pills, .segx, .seg')].filter((e) => vis(e) && !e.closest('table') && e.getBoundingClientRect().bottom <= top + 2); if (above.length) out.push('above cards: ' + above.map((e) => e.className).join(',').slice(0, 80)); }
          for (const s of c.querySelectorAll('.segx, .seg')) { if (!vis(s) || s.matches('[data-st]') || s.closest('.pay-method')) continue; const bg = getComputedStyle(s).backgroundColor; if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') { out.push('tray tabs ' + s.className); break; } }
          const id = c.innerText.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i); if (id) out.push('raw id ' + id[0]);
          const junk = c.innerText.match(/\bNaN\b|\bundefined\b|\[object Object\]|\bnull\b|Invalid Date/); if (junk) out.push('text ' + junk[0]);
          return out;
        });
        (await check()).forEach(say);
        // every other tab on the page
        const tabs = p.locator('#content .seg-pills button:visible, #content .segx button:visible, #content .pg-tabs button:visible'); const count = Math.min(await tabs.count(), 12);
        for (let i = 0; i < count; i++) { try { const t = tabs.nth(i); const label = (await t.innerText()).replace(/\s+/g, ' '); await t.click({ timeout: 4000 }); await K.w(700); views++; (await check()).forEach((x) => say(`[${label}] ${x}`)); } catch { /* the tab set changed under us */ } }
        K.errors.slice(n).forEach(say);
      }
    }
    console.log(`done ${role}: ${links.length} pages ${links.join(' ')}`); await U.ctx.close();
  }
  console.log(`swept ${pages} pages and ${views} tab views, ${found} findings`);
  process.exit(0);
})().catch((e) => { console.log('STOP', e.message.split('\n')[0]); process.exit(1); });
