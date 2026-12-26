const K = require('./lib.cjs'); const S = K.suite('layout');
const PAGES = ['', '/setup', '/setup?tab=classes', '/setup?tab=subjects', '/setup?tab=discounts', '/staff', '/students', '/siblings', '/attendance', '/timetable', '/syllabus', '/online', '/test-schedule', '/exams', '/ptm', '/reports', '/expenses', '/complaints', '/promotion', '/alumni', '/guides', '/settings'];
const fs = require('fs');
(async () => {
  const { p, log } = await K.session(K.users().admin); fs.mkdirSync(K.OUT + '/layout', { recursive: true });
  let i = 1;
  for (const [w, h, name] of [[390, 844, 'phone'], [768, 1024, 'tablet'], [1366, 768, 'laptop'], [1920, 1080, 'wide']]) {
    await S.t('AD-LAY-0' + i++, 'Regression', `All ${PAGES.length} pages at ${w}px (${name})`, 'No sideways page scroll, no console errors, no "undefined" or "NaN"', async () => {
      await p.setViewportSize({ width: w, height: h }); const bad = []; log.console.length = 0;
      for (const path of PAGES) { await K.go(p, '/admin' + path); await K.w(2200); const r = await p.evaluate(() => { const de = document.documentElement; const t = document.querySelector('#content')?.innerText || ''; const clipped = [...document.querySelectorAll('#content .table-wrap, #content .tbl-wrap, #content table')].filter((e) => { const par = e.parentElement; return e.tagName === 'TABLE' && par.scrollWidth > par.clientWidth + 2; }).length; return { over: de.scrollWidth - de.clientWidth, junk: (t.match(/\b(undefined|NaN|null|\[object Object\])\b/) || [''])[0], clipped }; }); if (r.over > 1) bad.push(`${path || '/'} overflows ${r.over}px`); if (r.junk) bad.push(`${path || '/'} shows ${r.junk}`); await p.screenshot({ path: `${K.OUT}/layout/${name}-${(path || 'home').replace(/\W+/g, '_')}.png` }); if (r.clipped && w >= 1366) bad.push(`${path || '/'} table scrolls sideways`); }
      const real = log.console.filter((x) => !/ERR_NETWORK_CHANGED/.test(x)); K.ok(!real.length, 'console: ' + real[0]); K.ok(!bad.length, bad.join('; '));
    });
  }
  await S.t('AD-LAY-05', 'Regression', 'Phone: page title below the top ticker; ticker stays on scroll', 'Ticker sits under the header and never covers the title', async () => { await p.setViewportSize({ width: 390, height: 844 }); const bad = []; for (const path of PAGES) { await K.go(p, '/admin' + path); await K.w(1800); const r = await p.evaluate(() => { const t = document.querySelector('#ticker')?.getBoundingClientRect(), h = document.querySelector('#content h1')?.getBoundingClientRect(); return t && h ? [t.top, t.bottom, h.top] : null; }); if (r && (r[0] > 61 || r[2] < r[1])) bad.push(`${path || '/'} ${r.map(Math.round)}`); } K.ok(!bad.length, bad.slice(0, 4).join('; ')); });
  await S.done(); process.exit(0);
})();
