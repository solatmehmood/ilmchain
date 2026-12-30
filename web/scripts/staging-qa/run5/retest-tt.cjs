// Staging retest of the one-transaction timetable save: a refused save changes nothing, a real one is a single request.
// Fills the free periods of Crescent Class One-A (a Day 1 data gap), then changes one lesson of one day and puts it back.
const { L, logins, wait, choose } = require('./common.cjs'); const g = L.guard('retest-tt'); const { randomUUID } = require('crypto');
(async () => {
  const u = logins(); const b = await L.launch(); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'retest D1-03', m);
  const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page: p } = await L.uiLogin(ctx, '/crescent-model/login', u.A_ADMIN1_EMAIL, u.A_ADMIN1_PW);
  const snap = async () => { const j = (await L.api(ctx, 'GET', '/api/schedule')).json; return JSON.stringify([j.periods, j.periodTimes, [...j.slots].sort((a, b) => a.id.localeCompare(b.id))]); };
  const posts = []; let spoil = false;
  await p.route('**/api/admin/timetable**', async r => { const q = r.request(); posts.push(q.method()); const body = q.method() === 'POST' ? q.postDataJSON() : null;
    if (spoil) body.slots.push({ day: 1, periodId: body.times[0].rows.find(x => !x.skip).periodId, classSubjectId: randomUUID() });
    await r.continue(spoil ? { postData: JSON.stringify(body) } : {}); });
  const d = p.locator('.drawer.open');
  const editor = async () => { await p.goto(g.app + '/admin/timetable', { waitUntil: 'networkidle' }); await wait(5000); await p.locator('#content button', { hasText: /^Class One-A$/ }).first().click(); await wait(800); await p.locator('#content button', { hasText: /Add Timetable|Edit Timetable/ }).first().click(); await wait(1000); };
  const fillFree = async () => { const boxes = d.locator('input[value=""], .ss-wrap input').filter({ visible: true }); let n = 0;
    for (let i = 0; i < await boxes.count(); i++) { const box = boxes.nth(i); if ((await box.inputValue()) && !/choose subject/i.test(await box.inputValue())) continue; if (!/choose subject/i.test((await box.getAttribute('placeholder')) || await box.inputValue())) continue;
      await box.click(); await wait(350); await p.locator('.ss-list:visible .ss-opt-lbl').filter({ hasNotText: /choose|no lesson/i }).nth(n++ % 2).click(); await wait(350); } return n; };
  const save = async () => { const res = p.waitForResponse(r => r.url().includes('/api/admin/timetable') && r.request().method() === 'POST', { timeout: 30000 }); const t = Date.now(); await d.getByRole('button', { name: /Save/ }).last().click(); const r = await res; const ms = Date.now() - t; await wait(3000); return { status: r.status(), ms }; };
  await editor(); const filled = await fillFree(); let before = await snap(); spoil = true; let r = await save(); spoil = false;
  const msg = (await d.innerText()).match(/[^\n]*Nothing was changed[^\n]*/)?.[0];
  out(r.status === 409 && !!msg && (await snap()) === before, `refused save: ${r.status}, database unchanged, "${msg}", free periods chosen ${filled}`);
  posts.length = 0; r = await save(); out(r.status === 200 && posts.join() === 'POST', `week save: ${r.status}, requests [${posts}], ${r.ms} ms`);
  await editor(); await d.getByRole('button', { name: 'One Day' }).click(); await wait(600);
  const last = d.locator('input[aria-label^="Subject at"]').last(); const was = await last.inputValue();
  for (const [label, pick] of [['change', o => o.filter({ hasText: /no lesson/i })], ['put back', o => o.filter({ hasText: was.split(' · ')[0] })]]) {
    if (label === 'put back') { await editor(); await d.getByRole('button', { name: 'One Day' }).click(); await wait(600); }
    await d.locator('input[aria-label^="Subject at"]').last().click(); await wait(400); await pick(p.locator('.ss-list:visible .ss-opt-lbl')).first().click(); await wait(300);
    posts.length = 0; r = await save(); out(r.status === 200 && posts.join() === 'POST', `one-day ${label}: ${r.status}, requests [${posts}], ${r.ms} ms`);
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
