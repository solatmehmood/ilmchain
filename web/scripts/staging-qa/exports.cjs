// Clicks every CSV / PDF / Export button on each page (read-only), saves downloads, blocks all non-GET API calls.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('exports');
const DIR = path.join(L.OUT, 'exports'); fs.mkdirSync(DIR, { recursive: true });
const USERS = [['alhira', 'alhira-owner', ['/executive', '/executive/campuses', '/executive/staff']], ['alhira', 'alhira-admin1', ['/admin/students', '/admin/reports', '/admin/expenses', '/admin/complaints', '/admin/online', '/admin/exams', '/admin/test-schedule', '/admin/test-reports', '/admin/ptm', '/admin/setup', '/admin/siblings']],
  ['alhira', 'alhira-acct1', ['/accountant', '/accountant/challans', '/accountant/class-fees', '/accountant/collections', '/accountant/defaulters', '/accountant/payroll']], ['alhira', 'alhira-teacher1', ['/teacher/attendance', '/teacher/diary', '/teacher/exams', '/teacher/tests', '/teacher/online', '/teacher/ptm', '/teacher/feedback']],
  ['alhira', 'alhira-fam1', ['/parent', '/parent/fees', '/parent/diary', '/parent/complaints', '/parent/report-card']], [null, null, ['/super-admin/schools', '/super-admin/revenue', '/super-admin/deleted']]];
const RE = /^\s*(export( csv| pdf| all csv| all pdf| report \(csv\))?|csv|pdf|download pdf|print)\s*$/i;

(async () => {
  const b = await L.launch(); const out = [];
  for (const [slug, tag, pages] of USERS) {
    const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const u = tag ? U.get(tag) : { email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD };
    if (process.argv[2] && !process.argv.slice(2).includes(tag || 'superadmin')) continue;
    let in_ = false; for (let i = 0; i < 3 && !in_; i++) { try { await L.uiLogin(ctx, slug ? `/${slug}/login` : '/login', u.email, u.pw); in_ = true; } catch (e) { console.log('LOGIN RETRY', tag, e.message.split('\n')[0]); await new Promise(z => setTimeout(z, 15000)); } }
    if (!in_) continue;
    await ctx.addInitScript(() => { window.print = () => { window.__printed = (document.body.innerText || '').length; }; window.open = (o => function (...a) { const w = o.apply(window, a); if (w) w.print = () => {}; return w; })(window.open); });
    for (const p of pages) {
      const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message.slice(0, 100)));
      await page.route('**/api/**', r => r.request().method() === 'GET' ? r.continue() : r.abort());
      try {
        await page.goto(g.app + p, { waitUntil: 'networkidle', timeout: 90000 }); await page.waitForTimeout(2500);
        const sel = 'main button:visible'; const n = await page.locator(sel).count(); let found = 0;
        for (let i = 0; i < n; i++) {
          const btn = page.locator(sel).nth(i); const name = ((await btn.innerText().catch(() => '')) || '').trim(); if (!RE.test(name)) continue; if (++found > 4) break;
          const base = `${tag || 'superadmin'}${p.replace(/\//g, '_')}-${found}`; const dl = []; const pops = []; const onD = d => dl.push(d), onP = w => pops.push(w); page.on('download', onD); ctx.on('page', onP);
          await page.evaluate(() => { window.__printed = 0; }); await btn.click({ timeout: 8000 }).catch(e => errs.push('click ' + e.message.split('\n')[0]));
          await page.waitForTimeout(3500);
          // An "Export" menu offers CSV / PDF choices.
          if (!dl.length && !pops.length && /^export$/i.test(name)) { const item = page.getByText(/^\s*(export (as )?)?csv\s*$/i).last(); if (await item.isVisible().catch(() => false)) { await item.click().catch(() => {}); await page.waitForTimeout(3500); } }
          const files = [];
          for (const [k, d] of dl.entries()) { const f = path.join(DIR, `${base}-${k}-${d.suggestedFilename()}`); await d.saveAs(f); files.push([path.basename(f), fs.statSync(f).size]); }
          const printed = await page.evaluate(() => window.__printed); let pop = 0;
          for (const w of pops) { await w.waitForLoadState().catch(() => {}); const t = await w.locator('body').innerText().catch(() => ''); pop += t.length; fs.writeFileSync(path.join(DIR, `${base}-print.txt`), t); await w.close().catch(() => {}); }
          const note = files.length || printed || pop ? '' : (await page.evaluate(() => [...document.querySelectorAll('[class*=toast], [class*=menu], [role=menu], [class*=drawer]')].map(e => e.innerText.trim()).filter(Boolean).join(' / ').replace(/\s+/g, ' ').slice(0, 160)).catch(() => ''));
          const ok = files.some(x => x[1] > 0) || printed > 0 || pop > 0;
          out.push({ tag, p, name, files, printed, pop, ok }); console.log(ok ? 'ok ' : 'NONE', tag, p, JSON.stringify(name), files.map(x => `${x[0].slice(base.length + 3)}:${x[1]}`).join(' '), printed ? `print=${printed}` : '', pop ? `popup=${pop}` : '', note ? `note=${note}` : '');
          page.off('download', onD); ctx.off('page', onP); await page.keyboard.press('Escape').catch(() => {});
        }
        if (!found) console.log('NOBUTTON', tag, p);
      } catch (e) { console.log('ERR', tag, p, e.message.split('\n')[0]); }
      if (errs.length) console.log('  errors', p, errs.slice(0, 3).join(' | '));
      await page.close();
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(DIR, `results${process.argv[2] ? '-rerun' : ''}.json`), JSON.stringify(out, null, 1)); console.log(`buttons ${out.length}, produced output ${out.filter(x => x.ok).length}`); await b.close();
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
