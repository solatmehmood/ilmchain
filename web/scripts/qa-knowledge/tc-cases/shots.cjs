// Screenshot every Teacher page for eyes-on review, with console errors, failed requests, sideways scroll and bad text.
const K = require('./lib.cjs'); const fs = require('fs'), path = require('path');
const PAGES = ['', 'students', 'attendance', 'timetable', 'syllabus', 'diary', 'online', 'tests', 'exams', 'ptm', 'feedback', 'promotion', 'guides', 'settings'];
(async () => {
  const widths = (process.argv[2] || '1440,390').split(',').map(Number), who = process.argv[3] || 't1';
  for (const width of widths) {
    const s = await K.as(who, { width, height: width < 800 ? 844 : 900 });
    for (const pg of PAGES) {
      s.log.console.length = 0; s.log.net.length = 0;
      await K.go(s.p, '/teacher' + (pg ? '/' + pg : ''));
      await K.w(1200);
      const r = await s.p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, bad: (document.querySelector('#content')?.innerText || '').match(/\bundefined\b|\bNaN\b|\[object|\bnull\b/g) }));
      await s.p.screenshot({ path: path.join(K.OUT, 'shots', `${who}-${pg || 'overview'}-${width}.png`), fullPage: true });
      console.log(who, width, pg || 'overview', r.over > 1 ? 'OVERFLOW ' + r.over : '', r.bad ? 'BADTEXT ' + r.bad : '', s.log.console[0] || '', s.log.net[0] || '');
    }
    await s.ctx.close();
  }
  process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 500)); process.exit(1); });
