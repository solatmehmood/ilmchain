// Report card print heading and the late fine on the class sheet row.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d5-headfine'); const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
(async () => {
  const u = logins(); const b = await L.launch();
  const open = async (key, slug) => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); await c.addInitScript(() => { window.print = () => {}; }); return (await L.uiLogin(c, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW'])).page; };
  const p = await open('A1_P1', 'crescent-model'); await p.goto(g.app + '/parent/report-card', { waitUntil: 'networkidle' }); await wait(4000); await p.locator('#content button', { hasText: /^\s*Final Term\s*$/ }).first().click(); await wait(2000);
  const hidden = await p.locator('#content .pc-print-head').isHidden(); await p.locator('#content button', { hasText: /^\s*Print\s*$/ }).first().click(); await p.emulateMedia({ media: 'print' }); await wait(800);
  const t = (await p.locator('.sg-print-host').innerText()).replace(/\s+/g, ' '); await shot(p, 'd5-report-print');
  out(hidden && /Crescent Model School/.test(t) && /Ahmad Khan · Class One-A · Roll/.test(t), 'd5-print-head', `hidden on screen ${hidden}; print: ${t.slice(0, 160)}`);
  const k = await open('C_ACCT1', 'riverside-academy'); await k.goto(g.app + '/accountant/challans', { waitUntil: 'networkidle' }); await wait(5000); await k.getByText('Class Two-A', { exact: true }).first().click(); await wait(3000);
  const rows = (await k.locator('#ac-body tr').allInnerTexts()).map(x => x.replace(/\s+/g, ' ')); await shot(k, 'd5-fine-row');
  const late = rows.filter(x => /late fine/.test(x)), od = rows.filter(x => /Overdue|Partial/.test(x)); out(late.some(x => /Talha Dar.*\+ PKR 500 late fine/.test(x)) && !rows.some(x => /Paid/.test(x) && /late fine/.test(x)), 'd5-fine-row', `${rows.length} rows, ${od.length} overdue or partial, ${late.length} with fine: ${late[0] || ''}`);
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
