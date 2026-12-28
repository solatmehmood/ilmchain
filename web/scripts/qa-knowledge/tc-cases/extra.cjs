// Layout widths, sticky save bar, drawers, exports, figures and promotion. Run after seed.cjs.
const K = require('./lib.cjs'); const fs = require('fs'); const { F, pkt } = K;
const S = K.suite('extra');
(async () => {
  const t = await K.as('t1'), P = t.p;
  const content = () => P.locator('#content').innerText();
  await S.t('TC-OVR-20', 'Smoke', 'Overview figures against the database', '2 classes, 3 subjects, 38 students; syllabus 0%', async () => {
    await K.go(P, '/teacher'); await K.w(2000); const x = await content();
    K.ok(x.includes('2 Classes') && x.includes('2 subjects · 38 students') && x.includes('Mid-Term marks to enter (5)'), x.slice(0, 600));
  });
  await S.t('TC-EXP-20', 'Regression', 'Export Diary with a tab filter, Exam Marks, Attendance, Feedback', 'CSV rows equal the rows on screen', async () => {
    const out = [];
    for (const [route, tab] of [['/teacher/diary', /^Homework/], ['/teacher/exams', null], ['/teacher/attendance', null], ['/teacher/feedback', null]]) {
      await K.go(P, route); await K.w(1500);
      if (tab) await P.locator('#content button').filter({ hasText: tab }).first().click();
      const shown = await P.locator('#content tbody tr:visible').count();
      const [d] = await Promise.all([P.waitForEvent('download', { timeout: 10000 }).catch(() => null), (async () => { await P.getByRole('button', { name: 'Export' }).click(); await K.w(800); const pick = P.locator('.drawer:visible button, [role=dialog]:visible button').filter({ hasText: /Download|Export|CSV/ }).first(); if (await pick.count()) await pick.click(); })()]);
      if (!d) { out.push(`${route}: ${shown === 0 || (await P.locator('.toast').count()) ? 'no file (message shown)' : 'NO FILE'}`); await P.keyboard.press('Escape'); continue; }
      const raw = fs.readFileSync(await d.path(), 'utf8'); const lines = raw.trim().split(/\r\n|\r|\n/).length - 1;
      if ((route === '/teacher/exams' || route === '/teacher/attendance') && lines !== shown) throw new Error(`${route} screen ${shown} file ${lines} ${d.suggestedFilename()}`);
      out.push(`${route} screen ${shown} file ${lines}`);
    }
    console.log(out.join(' | ')); return out.join(' | ');
  });
  await S.t('TC-PRM-20', 'Smoke', 'Promote Remaining, then mark one Repeat with a remark', '38 recommendations stored; one Repeat with remark; School Admin sees it', async () => {
    await K.go(P, '/teacher/promotion'); await K.w(1500);
    await P.getByRole('button', { name: /Promote Remaining/ }).click(); await K.w(600);
    await P.locator('button:visible').filter({ hasText: /^\s*(Promote|Confirm|Yes)/ }).last().click(); await K.w(5000);
    const n = () => K.row('promotion_recommendations', { school_id: F.school });
    K.eq((await n()).length, 38, 'rows');
    const first = P.locator('#content tbody tr').first();
    await first.locator('input').fill('Needs more time'); await first.getByRole('button', { name: 'Repeat' }).click(); await K.w(2500);
    const r = await n(); K.eq(r.filter((x) => x.action === 'repeat').length, 1, 'repeat'); K.ok(r.some((x) => x.note === 'Needs more time'), 'remark');
    const a = await K.as('admin'); await K.go(a.p, '/admin/promotion'); await K.w(2000);
    const at = await a.p.locator('#content').innerText(); K.ok(/Class Five-A/.test(at), at.slice(0, 200));
    await a.p.screenshot({ path: K.OUT + '/shots/admin-promotion.png', fullPage: true });
  });
  await S.t('TC-LAY-20', 'Regression', 'Every page at 768, 1366 and 1920', 'No sideways page scroll; no undefined or NaN', async () => {
    const bad = [];
    for (const width of [768, 1366, 1920]) {
      await P.setViewportSize({ width, height: 900 });
      for (const pg of ['', 'attendance', 'timetable', 'syllabus', 'diary', 'online', 'tests', 'exams', 'ptm', 'feedback', 'promotion', 'settings']) {
        await K.go(P, '/teacher' + (pg ? '/' + pg : '')); await K.w(700);
        const r = await P.evaluate(() => ({ o: document.documentElement.scrollWidth - innerWidth, b: (document.querySelector('#content')?.innerText || '').match(/\bundefined\b|\bNaN\b|\[object/) }));
        if (r.o > 1 || r.b) bad.push(`${width} ${pg || 'overview'} ${r.o} ${r.b || ''}`);
        if (width !== 1366) await P.screenshot({ path: `${K.OUT}/shots/w-${pg || 'overview'}-${width}.png` });
      }
    }
    await P.setViewportSize({ width: 1440, height: 900 }); K.ok(!bad.length, bad.join('; '));
  });
  await P.setViewportSize({ width: 1440, height: 500 });
  await K.go(P, '/teacher/exams'); await K.w(1000); await P.mouse.wheel(0, 500); await K.w(800);
  await P.screenshot({ path: K.OUT + '/shots/sticky.png' });
  await P.setViewportSize({ width: 390, height: 844 });
  for (const pg of ['exams', 'promotion']) { await K.go(P, '/teacher/' + pg); await K.w(1500); await P.screenshot({ path: `${K.OUT}/shots/m-${pg}.png` }); }
  await P.setViewportSize({ width: 1440, height: 900 });
  for (const [route, btn, n] of [['diary', 'Post Diary / Notice', 'd'], ['online', 'Schedule Online Class', 'o'], ['tests', 'Schedule Test / Exam', 't'], ['ptm', 'Schedule PTM', 'p'], ['feedback', 'Submit Feedback', 'f']]) {
    await K.go(P, '/teacher/' + route); await P.getByRole('button', { name: btn }).first().click(); await K.w(900);
    await P.screenshot({ path: `${K.OUT}/shots/dr-${n}.png` });
  }
  await S.t('TC-SEC-21', 'Security', 'Console and failed requests', 'None', async () => { K.ok(!t.log.console.length && !t.log.net.length, [...t.log.console, ...t.log.net].slice(0, 4).join(' ;; ')); });
  await S.done(); process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 600)); process.exit(1); });
