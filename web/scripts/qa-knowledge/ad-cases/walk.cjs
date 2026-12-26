// First pass over every School Admin page: controls, console errors, failed requests, overflow, broken values, screenshots.
const K = require('./lib.cjs'); const fs = require('fs');
const PAGES = ['/admin', '/admin/setup', '/admin/setup?tab=classes', '/admin/setup?tab=subjects', '/admin/setup?tab=discounts', '/admin/staff', '/admin/students', '/admin/siblings', '/admin/promotion', '/admin/alumni', '/admin/attendance', '/admin/timetable', '/admin/syllabus', '/admin/online', '/admin/test-schedule', '/admin/exams', '/admin/ptm', '/admin/expenses', '/admin/complaints', '/admin/reports', '/admin/settings', '/admin/guides'];
(async () => {
  const { p, log } = await K.session(K.users().admin); const out = {};
  for (const r of PAGES) {
    log.console.length = 0; log.net.length = 0; const t0 = Date.now();
    await K.go(p, r);
    const info = await p.evaluate(() => {
      const c = document.querySelector('#content'); const txt = c?.innerText || '';
      const q = (s) => [...(c?.querySelectorAll(s) || [])].filter((e) => e.offsetParent);
      return { title: c?.querySelector('h1')?.innerText, buttons: [...new Set(q('button').map((e) => (e.innerText.trim() || e.getAttribute('aria-label') || e.title || '?').replace(/\s+/g, ' ')))], inputs: q('input,select,textarea').map((e) => e.getAttribute('aria-label') || e.placeholder || e.type), bad: (txt.match(/undefined|NaN|\[object|null\b|Invalid Date/g) || []).join(','), overflow: document.documentElement.scrollWidth - innerWidth, stats: q('.stats>*').map((e) => e.innerText.replace(/\s+/g, ' ')), rows: q('tbody tr').length };
    });
    out[r] = { ...info, ms: Date.now() - t0, url: p.url().replace(K.APP, ''), console: [...log.console], net: [...log.net] };
    await p.screenshot({ path: `${K.OUT}/shots/${r.replace(/[\/?=]/g, '_')}.png`, fullPage: true });
    console.log(r, out[r].title, `${out[r].ms}ms rows=${info.rows} overflow=${info.overflow}`, info.bad ? 'BAD:' + info.bad : '', log.console.length ? 'console ' + log.console[0] : '', log.net.length ? 'net ' + [...new Set(log.net)].join(' ; ') : '');
  }
  fs.writeFileSync(K.OUT + '/walk.json', JSON.stringify(out, null, 1)); process.exit(0);
})();
