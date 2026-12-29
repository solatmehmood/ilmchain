// Day 1: admit students through the real drawer and Import Students. Parent logins returned by the API are saved.
const fs = require('fs'), path = require('path');
const { L, mail, save, logins, wait, shot, choose } = require('./common.cjs');
const g = L.guard('d1-students'); const PLAN = require('./plan.cjs'); const ROSTER = require('./students.cjs');
(async () => {
  const b = await L.launch(); const svc = L.serviceClient();
  for (const c of PLAN) {
    const u = logins(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    const { page, errs } = await L.uiLogin(ctx, `/${c.slug}/login`, u[c.admin + '_EMAIL'], u[c.admin + '_PW']);
    const dlg = () => page.locator('[role=dialog]').last();
    let parents = 0;
    page.on('response', async r => {
      if (!r.url().includes('/api/admin/students') || r.request().method() !== 'POST') return;
      const j = await r.json().catch(() => null); const gd = (j?.data || j)?.guardian;
      if (gd?.tempPassword) { save(`${c.id}_P${++parents}`, gd.email, gd.tempPassword); }
      if (r.status() >= 300) L.log('FAIL', 'd1-admit', `${c.id} ${r.status()} ${JSON.stringify(j).slice(0, 160)}`);
    });
    const go = async () => { await page.goto(g.app + '/admin/students', { waitUntil: 'networkidle' }); await wait(1000); };
    const have = async () => new Set(((await svc.from('students').select('full_name, schools!inner(slug)').eq('schools.slug', c.slug)).data || []).map(x => x.full_name));
    let done = await have();
    for (const r of ROSTER[c.id].drawer) {
      if (done.has(r.name)) continue;
      await go(); await page.locator('button').filter({ hasText: /^\s*Add Student/i }).first().click(); await wait(800);
      await dlg().locator('input[name=name]').fill(r.name);
      await choose(page, dlg().locator('.ss-wrap:has([name=gender])'), r.gender);
      await choose(page, dlg().locator('.ss-wrap:has([name=cls])'), r.cls);
      await dlg().locator('input[name=guardian]').fill(r.guardian); await dlg().locator('input[name=phone]').fill(r.phone); await dlg().locator('input[name=email]').fill(mail(r.email));
      const res = page.waitForResponse(x => x.url().includes('/api/admin/students') && x.request().method() === 'POST', { timeout: 30000 }).catch(() => null);
      await dlg().locator('input[name=name]').press('Enter'); const x = await res; await wait(1500);
      L.log(x && x.status() < 300 ? 'PASS' : 'FAIL', 'd1-admit', `${c.id} drawer ${r.name} ${r.cls} ${x ? x.status() : 'no request'}`);
      if (!x) await shot(page, `d1-${c.id}-drawer-fail`);
    }
    done = await have(); const rest = ROSTER[c.id].csv.filter(r => !done.has(r.name));
    if (rest.length) {
      const csv = path.join(L.OUT, `import-${c.id}.csv`);
      fs.writeFileSync(csv, ['Name,Class,Guardian,Gender,Phone,Email', ...rest.map(r => [r.name, r.cls, r.guardian, r.gender, r.phone, ''].join(','))].join('\n'));
      await go(); await page.locator('button').filter({ hasText: /Import/i }).first().click(); await wait(800);
      await dlg().locator('input[type=file]').setInputFiles(csv); await wait(1500); await shot(page, `d1-${c.id}-import-preview`);
      await dlg().locator('button').filter({ hasText: /^\s*Import/i }).last().click();
      let n = 0; for (let i = 0; i < 40; i++) { await wait(3000); n = (await have()).size; const all = ROSTER[c.id]; if (all.csv.every(async () => true) && (await have()).has(rest[rest.length - 1].name)) break; }
      await shot(page, `d1-${c.id}-import-after`);
    }
    const now = await have(); const missing = [...ROSTER[c.id].drawer, ...ROSTER[c.id].csv].filter(r => !now.has(r.name)).map(r => r.name);
    await go(); await shot(page, `d1-${c.id}-students`);
    L.log(missing.length ? 'FAIL' : 'PASS', 'd1-admit', `${c.id} admitted ${ROSTER[c.id].drawer.length + ROSTER[c.id].csv.length - missing.length}, missing ${missing.join(', ') || 'none'}; parent logins ${parents}`);
    L.log('INFO', 'd1-students', `${c.id} console errors ${errs.length} ${errs.join(' | ').slice(0, 300)}`); await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
