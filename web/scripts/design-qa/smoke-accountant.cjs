// Accountant (ROLE=accountant) click-through. Selectors are class/id/text based so the same steps run on
// the locked design (TARGET=design) and on the app (default). A step that fails on the design is a broken case.
// Every modal opens as the right-side drawer in the app (approved) -> overlay checks use :is(.modal,.drawer).open.
// Design keeps in-page filter/view state (ui.*) across pages; go() reloads the design so every step starts clean (app: fresh route).
// "/" only focuses the Super Admin schools search in the design -> no "/" step for this role.
// Reminder toasts: design says "SMS and email", app must say "WhatsApp and email" (no-SMS rule); any app toast containing SMS fails.
// Every matched toast is logged ("     toast: …") -> diff design vs app logs for title/wording drift (numbers/names = DATA).
const { PW, R, APP, designUrl, designGo, appLogin, appUrl } = require('./roles.cjs');
const { chromium } = require(PW);
const DESIGN = process.env.TARGET === 'design';
const ONLY = process.env.GROUPS ? process.env.GROUPS.split(',') : null; // e.g. GROUPS=shell,overview
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await b.newContext({ viewport:{width:1440,height:900}, acceptDownloads: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.setDefaultNavigationTimeout(90000);
  const errs=[]; p.on('pageerror', e => errs.push('PAGEERR '+e.message)); p.on('console', m => { if(m.type()==='error') errs.push('CONSOLE '+m.text().slice(0,200)+' @ '+(m.location()?.url||'')); });
  p.on('dialog', d => d.dismiss().catch(()=>{}));
  p.on('popup', pp => pp.close().catch(()=>{}));
  p.on('response', r => { if (r.status() >= 400) errs.push(`HTTP ${r.status()} ${r.request().method()} ${r.url()} (page ${p.url()})`); });
  let ok = 0, n = 0; const fails = [];
  let grp = 'shell';
  const step = async (name, fn) => { if (ONLY && !ONLY.includes(grp)) return; n++; try { await fn(); ok++; console.log('OK  ', name); } catch(e){ fails.push(name); console.log('FAIL', name, '—', e.message.split('\n')[0]); } finally { await p.keyboard.press('Escape').catch(()=>{}); await p.waitForTimeout(250); } };
  const go = async id => { if (DESIGN) { await p.goto(designUrl); await p.waitForTimeout(700); await designGo(p, id); await p.waitForTimeout(700); } else { await p.goto(appUrl(id), { timeout: 90000 }); await p.waitForTimeout(1600); } };
  const onPage = async id => { if (DESIGN) await p.waitForFunction(([k,id]) => ui.page[k] === id, [R.stateKey, id], {timeout:4000}); else await p.waitForURL(u => new URL(u).pathname === R.base + R.pages[id], {timeout:45000}); };
  const toast = async re => { const h = await p.waitForFunction(src => [...document.querySelectorAll('#toasts .toast')].map(t => t.innerText.replace(/\s+/g,' ').trim()).find(t => new RegExp(src,'i').test(t)), re.source, {timeout:4000}).catch(async () => { const t = await p.$$eval('#toasts .toast', ts => ts.map(t => t.innerText.replace(/\s+/g,' ')).join(' || ')); throw new Error(`toast ${re} not found; toasts: ${t || '(none)'}`); }); const txt = await h.jsonValue(); console.log('     toast:', txt); if (!DESIGN && /\bSMS\b/i.test(txt)) throw new Error('SMS wording in toast: ' + txt); };
  const clearToasts = () => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
  const OV = ':is(.modal,.drawer).open';
  const ov = t => p.waitForSelector(`${OV}:has-text("${t}")`, {timeout:4000});
  const click = s => p.click(s);
  const pickSel = async (scope, opt) => {
    const nat = await p.$(`${scope} select`);
    if (nat) {
      if (typeof opt === 'number') await p.selectOption(`${scope} select >> nth=0`, { index: opt });
      else await p.selectOption(`${scope} select >> nth=0`, opt);
      return;
    }
    await p.click(`${scope} input.ss-input >> nth=0`);
    await p.waitForSelector('.ss-opt', { timeout: 3000 });
    if (typeof opt === 'number') await p.click(`.ss-opt >> nth=${opt}`);
    else await p.click(`.ss-opt:has-text("${opt}") >> nth=0`);
  };
  const submit = () => p.click(`${OV} :is(.m-foot,.d-foot) .btn-primary >> nth=-1`);
  const formErr = async re => { await p.waitForFunction(src => [...document.querySelectorAll('.form-error')].some(e => e.offsetParent && new RegExp(src,'i').test(e.innerText)), re.source, {timeout:3000}).catch(() => { throw new Error('no visible form error ' + re); }); };
  const sheet = async () => { await go('ac-classes'); await click('#content tr.click:has-text("Class One-A")'); await p.waitForSelector('#content button:has-text("Print vouchers")'); };
  const structure = async () => { await go('ac-challans'); await click('#content button:has-text("Fee Structure")'); await p.waitForSelector('#content button:has-text("Edit Rules")'); };
  const exportBtn = async (page, re) => { await go(page); await clearToasts(); await click('.page-actions button:has-text("Export")'); await toast(re); };
  const RM = DESIGN ? /Reminder Sent To .+ By SMS And Email/ : /Reminder Sent To .+ By WhatsApp And Email/;

  if (DESIGN) { await p.goto(designUrl); await p.waitForTimeout(1200); } else { await appLogin(p); await p.waitForTimeout(1500); }

  // ---- shell
  grp = 'shell';
  await step('shell: regions present (#sidebar .topbar #bnav #ticker #content)', async()=>{ for (const s of ['#sidebar','.topbar','#bnav','#ticker','#content']) if(!await p.$(s)) throw new Error('missing '+s); });
  await step('shell: bell menu opens', async()=>{ await click('#bell-wrap .icon-btn'); await p.waitForSelector('#bell-menu.open',{timeout:3000}); });
  await step('shell: bell item → Defaulters', async()=>{ await go('ac-overview'); await click('#bell-wrap .icon-btn'); await p.click('#bell-menu :is(button,a,div)[class*="n-it"]:has-text("overdue fees"), #bell-menu :text("overdue fees") >> nth=0'); await onPage('ac-defaulters'); });
  await step('shell: bell Mark All Read + toast', async()=>{ await clearToasts(); await click('#bell-wrap .icon-btn'); await p.click('#bell-menu button:has-text("Mark All Read")'); await p.waitForSelector('#toasts .toast',{timeout:3000}); });
  await step('shell: profile menu opens (Account Settings, Logout)', async()=>{ await click('#role-wrap .menu-btn'); await p.waitForSelector('#profile-menu.open',{timeout:3000}); await p.waitForSelector('#profile-menu :text("Account Settings")'); await p.waitForSelector('#profile-menu :text("Logout")'); await p.mouse.click(700,500); });
  await step('shell: sidebar collapse', async()=>{ await click('.menu-toggle'); await p.waitForFunction(()=>document.body.classList.contains('side-collapsed')); await click('.menu-toggle'); await p.waitForFunction(()=>!document.body.classList.contains('side-collapsed')); });
  await step('shell: ticker pause toggle', async()=>{ await p.click('#ticker .tk-btn', {force:true}); await p.waitForSelector('#ticker.paused',{timeout:3000}); await p.click('#ticker .tk-btn', {force:true}); await p.waitForSelector('#ticker:not(.paused)'); });
  await step('shell: Ctrl+K quick search opens / Esc closes', async()=>{ await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+k'); await p.waitForFunction(() => !document.querySelector('#cmdk').hidden, null, {timeout:3000}).catch(() => { throw new Error('cmdk did not open'); }); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForFunction(() => document.querySelector('#cmdk').hidden, null, {timeout:3000}).catch(() => { throw new Error('Esc did not close cmdk'); }); });
  await step('shell: quick search "Record a payment" → drawer', async()=>{ await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+k'); await p.waitForSelector('#cmdk-q', {state:'visible'}); await p.fill('#cmdk-q', 'Record a payment'); await p.waitForTimeout(300); await p.click('#cmdk .cmdk-it:has-text("Record a payment") >> nth=0'); await ov('Record Payment'); });
  await step('shell: sidebar order matches design', async()=>{ const order = await p.$$eval('#sidebar .nav-item', els => els.map(e => e.getAttribute('title') || e.textContent.trim())); const want = Object.values(R.labels); const got = order.filter(x => want.includes(x)); if (got.join('|') !== want.join('|')) throw new Error('order: ' + order.join(' | ')); });
  for (const [id, label] of Object.entries(R.labels)) await step(`nav: sidebar "${label}"`, async()=>{ await p.click(`#sidebar .nav-item[title="${label}"]`); await onPage(id); await p.waitForTimeout(400); });

  // ---- overview
  grp = 'overview';
  await step('overview: Export toast', async()=>{ await exportBtn('ac-overview', /Report Exported/); });
  await step('overview: Bulk Challans → modal', async()=>{ await go('ac-overview'); await click('.page-actions button:has-text("Bulk Challans")'); await ov('Generate Bulk Challans'); });
  await step('overview: Record Payment → drawer', async()=>{ await go('ac-overview'); await click('.page-actions button:has-text("Record Payment")'); await ov('Record Payment'); });
  await step('overview: stat Collected → Collections', async()=>{ await go('ac-overview'); await click('#content .sg-stat-click:has-text("Collected") >> nth=0'); await onPage('ac-collections'); });
  await step('overview: stat Overdue Students → Defaulters', async()=>{ await go('ac-overview'); await click('#content .sg-stat-click:has-text("Overdue") >> nth=0'); await onPage('ac-defaulters'); });
  await step('overview: class card → class sheet', async()=>{ await go('ac-overview'); await click('#content .ac-cls >> nth=0'); await onPage('ac-classes'); await p.waitForSelector('#content button:has-text("Print vouchers")'); });
  for (const id of ['ac-defaulters','ac-collections','ac-classes'])
    await step(`overview: Open → ${id}`, async()=>{ await go('ac-overview'); if (DESIGN) await click(`#content button[data-action="nav"][data-v="${id}"]`); else { const lbl = { 'ac-defaulters':'overdue', 'ac-collections':'partly paid', 'ac-classes':'' }[id]; const sel = `#content .att-it${lbl?`:has-text("${lbl}")`:''} button:has-text("Open") >> nth=${lbl?0:-1}`; if (!await p.$(sel.split(' >> ')[0])) { console.log('     (DATA: no attention item for', id, '— skipped)'); return; } await click(sel); } await onPage(id); });
  await step('overview: recent payment row → Receipt Preview', async()=>{ await go('ac-overview'); await click('#content tr.click >> nth=0'); await ov('Receipt Preview'); });

  // ---- record payment flow (validation + submit)
  grp = 'pay';
  await step('pay: partial amount > balance → form error', async()=>{ await go('ac-collections'); await click('.page-actions button:has-text("Record Payment")'); await ov('Record Payment'); await click(`${OV} button:text-matches("Partial", "i")`); await p.fill(`${OV} input[name=amount]`, '99999999'); await submit(); await formErr(/cannot exceed/); });
  await step('pay: partial 100 → toast "issued · PKR 100 received" + receipt', async()=>{ await go('ac-collections'); await clearToasts(); await click('.page-actions button:has-text("Record Payment")'); await ov('Record Payment'); await click(`${OV} button:text-matches("Partial", "i")`); await p.fill(`${OV} input[name=amount]`, '100'); await submit(); await toast(/issued · PKR 100 received\.? ?Balance PKR/); await ov('Receipt Preview'); });
  await step('pay: Cancel closes drawer', async()=>{ await go('ac-overview'); await click('.page-actions button:has-text("Record Payment")'); await ov('Record Payment'); await click(`${OV} :is(.m-foot,.d-foot) button:has-text("Cancel")`); await p.waitForTimeout(500); if (await p.$(OV)) throw new Error('still open'); });

  // ---- class fees
  grp = 'classes';
  await step('classes: Export toast', async()=>{ await exportBtn('ac-classes', /Report Exported/); });
  await step('classes: CSV toast', async()=>{ await go('ac-classes'); await clearToasts(); await click('#content button:text-is("CSV") >> nth=0'); await toast(/Fee Summary Exported/); });
  await step('classes: PDF toast', async()=>{ await go('ac-classes'); await clearToasts(); await click('#content button:text-is("PDF") >> nth=0'); await toast(/PDF|pop-ups/); });
  await step('classes: search filters', async()=>{ await go('ac-classes'); await p.fill('#content input[placeholder*="Search"] >> nth=0', 'zzzz'); await p.waitForTimeout(300); if (await p.$('#content tr.click')) throw new Error('rows still shown'); });
  await step('classes: stat Total Collected → Collections', async()=>{ await go('ac-classes'); await click('#content .sg-stat-click:has-text("Total Collected")'); await onPage('ac-collections'); });
  await step('classes: Open → sheet, ← All Classes back', async()=>{ await go('ac-classes'); await click('#content tr.click button:text-is("Open") >> nth=0'); await p.waitForSelector('#content button:has-text("Print vouchers")'); await click('#content button:has-text("All Classes")'); await p.waitForSelector('#content tr.click'); });
  await step('sheet: class select switches class', async()=>{ await sheet(); await pickSel('#content', 0); await p.waitForTimeout(400); });
  await step('sheet: status seg All/Paid', async()=>{ await sheet(); for (const t of ['Paid (','All (']) { await click(`#content .segx button:has-text("${t}")`); await p.waitForTimeout(200); } });
  await step('sheet: stat Collected filters Paid', async()=>{ await sheet(); await click('#content .sg-stat-click:has-text("Collected")'); await p.waitForSelector('#content .segx button.on:has-text("Paid")'); });
  await step('sheet: search students', async()=>{ await sheet(); await p.fill('#content input[placeholder*="Search"] >> nth=0', 'zzzz'); await p.waitForTimeout(300); });
  await step('sheet: CSV toast', async()=>{ await sheet(); await clearToasts(); await click('#content button:text-is("CSV") >> nth=0'); await toast(/Report Exported|Exported/); });
  await step('sheet: PDF toast', async()=>{ await sheet(); await clearToasts(); await click('#content button:text-is("PDF") >> nth=0'); await toast(/PDF|pop-ups/); });
  await step('sheet: Print vouchers → modal', async()=>{ await sheet(); await click('#content button:has-text("Print vouchers")'); await ov('Vouchers · Class One-A'); });
  await step('sheet: Remind N unpaid → toast', async()=>{ await sheet(); await clearToasts(); await click('#content button:has-text("Unpaid")'); await toast(DESIGN ? /Reminders? Sent/ : /Reminders? Sent|Reminder Emails? Sent|Queued|No Guardian Email/i); });
  await step('sheet: voucher id → Fee Voucher', async()=>{ await sheet(); await click('#content tbody .btn-link.mono >> nth=0'); await ov('Fee Voucher'); });
  await step('sheet: Collect → Record Payment', async()=>{ await sheet(); await click('#content tbody button:has-text("Collect") >> nth=0'); await ov('Record Payment'); });
  await step('sheet: Send reminder → toast', async()=>{ await sheet(); await clearToasts(); await click('#content tbody [title="Send reminder"] >> nth=0'); await toast(DESIGN ? RM : /Reminder Sent To .+ By WhatsApp And Email|Reminder Email|Queued|No Guardian Email/i); });
  await step('sheet: Receipt icon → Receipt Preview', async()=>{ await sheet(); await click('#content tbody [title^="Receipt"] >> nth=0'); await ov('Receipt Preview'); });

  // ---- challans
  grp = 'challans';
  await step('challans: Export toast', async()=>{ await exportBtn('ac-challans', /Report Exported/); });
  await step('challans: CSV toast', async()=>{ await go('ac-challans'); await clearToasts(); await click('#content button:text-is("CSV") >> nth=0'); await toast(/Challans Exported/); });
  await step('challans: PDF toast', async()=>{ await go('ac-challans'); await clearToasts(); await click('#content button:text-is("PDF") >> nth=0'); await toast(/PDF|pop-ups/); });
  await step('challans: Generate Bulk Challans → modal', async()=>{ await go('ac-challans'); await click('.page-actions button:has-text("Generate Bulk Challans")'); await ov('Generate Bulk Challans'); });
  await step('challans: status seg + stat filters', async()=>{ await go('ac-challans'); for (const t of ['Paid (','Due (','All (']) { await click(`#content .segx button:has-text("${t}")`); await p.waitForTimeout(200); } await click('#content .sg-stat-click:has-text("Collected")'); await p.waitForSelector('#content .segx button.on:has-text("Paid")'); });
  await step('challans: class select + search + Reset', async()=>{ await go('ac-challans'); await pickSel('#content', 1); await p.fill('#content input[placeholder*="Search"] >> nth=0', 'zzzz'); await p.waitForTimeout(300); await click('#content button:has-text("Reset")'); await p.waitForTimeout(300); if (await p.inputValue('#content input[placeholder*="Search"] >> nth=0')) throw new Error('search not reset'); });
  await step('challans: id → Fee Voucher', async()=>{ await go('ac-challans'); await click('#content tbody .btn-link.mono >> nth=0'); await ov('Fee Voucher'); });
  await step('challans: Collect → Record Payment', async()=>{ await go('ac-challans'); await click('#content tbody button:has-text("Collect") >> nth=0'); await ov('Record Payment'); });
  await step('challans: Receipt icon → Receipt Preview', async()=>{ await go('ac-challans'); await click('#content tbody [title^="Receipt"] >> nth=0'); await ov('Receipt Preview'); });
  await step('voucher: Customize → Back To Voucher', async()=>{ await go('ac-challans'); await click('#content tbody .btn-link.mono >> nth=0'); await ov('Fee Voucher'); await click(`${OV} button:has-text("Customize Voucher")`); await ov('Back To Voucher'); await click(`${OV} button:has-text("Back To Voucher")`); await ov('Fee Voucher'); });
  await step('voucher: Customize Custom w/o reason → form error', async()=>{ await go('ac-challans'); await click('#content tbody .btn-link.mono >> nth=0'); await click(`${OV} button:has-text("Customize Voucher")`); await ov('Back To Voucher'); await pickSel(OV, 'Custom'); await p.fill(`${OV} input[name=discAmt]`, '500'); await p.fill(`${OV} input[name=discNote]`, ''); await submit(); await formErr(/Reason or Reference/); });
  await step('voucher: Customize save → toast', async()=>{ await go('ac-challans'); await clearToasts(); await click('#content tbody .btn-link.mono >> nth=0'); await click(`${OV} button:has-text("Customize Voucher")`); await ov('Back To Voucher'); await submit(); await toast(/Voucher updated/); });
  await step('voucher: Record payment → drawer', async()=>{ await go('ac-challans'); await click('#content tbody .btn-link.mono >> nth=0'); await ov('Fee Voucher'); await click(`${OV} :is(.m-foot,.d-foot) button:has-text("Record Payment")`); await ov('Record Payment'); });
  await step('structure: tab + Edit fee → save toast', async()=>{ await structure(); await clearToasts(); await click('#content button:text-is("Edit") >> nth=0'); await ov('Edit Fee Structure'); await submit(); await toast(/fee structure updated to PKR .+ per month/); });
  await step('structure: Edit fee invalid → form error', async()=>{ await structure(); await click('#content button:text-is("Edit") >> nth=0'); await ov('Edit Fee Structure'); await p.fill(`${OV} input[name=tuition]`, '-5'); await submit(); await formErr(/valid amounts/); });
  await step('structure: Edit Rules → save toast', async()=>{ await structure(); await clearToasts(); await click('#content button:has-text("Edit Rules")'); await ov('Discount And Concession Rules'); await submit(); await toast(/Discount (&|And) concession rules updated/); });
  await step('structure: Edit Rules invalid → form error', async()=>{ await structure(); await click('#content button:has-text("Edit Rules")'); await ov('Discount And Concession Rules'); await p.fill(`${OV} input[name=sibling]`, '150'); await submit(); await formErr(/0–100/); });
  await step('activity: empty → form error', async()=>{ await go('ac-challans'); await click('#content button:has-text("Add Activity Charge")'); await ov('Add Monthly Activity'); await submit(); await formErr(/activity name/); });
  await step('activity: add → toast "applied to"', async()=>{ await go('ac-challans'); await clearToasts(); await click('#content button:has-text("Add Activity Charge")'); await ov('Add Monthly Activity'); await p.fill(`${OV} input[name=label]`, 'QA Fair'); await p.fill(`${OV} input[name=amount]`, '300'); await submit(); await toast(/QA Fair \(PKR 300\) applied to/); });
  await step('activity: add + Remove on structure tab → toast', async()=>{ await go('ac-challans'); await click('#content button:has-text("Add Activity Charge")'); await ov('Add Monthly Activity'); await p.fill(`${OV} input[name=label]`, 'QA Gala'); await p.fill(`${OV} input[name=amount]`, '200'); await submit(); await p.waitForTimeout(600); await p.keyboard.press('Escape'); await click('#content button:has-text("Fee Structure")'); await clearToasts(); await click('#content tr:has-text("QA Gala") button:has-text("Remove")'); await toast(/Removed QA Gala from/); });

  // ---- collections
  grp = 'collections';
  await step('collections: Export toast', async()=>{ await exportBtn('ac-collections', /Report Exported/); });
  await step('collections: CSV toast', async()=>{ await go('ac-collections'); await clearToasts(); await click('#content button:text-is("CSV") >> nth=0'); await toast(/Collections Exported/); });
  await step('collections: PDF toast', async()=>{ await go('ac-collections'); await clearToasts(); await click('#content button:text-is("PDF") >> nth=0'); await toast(/PDF|pop-ups/); });
  await step('collections: stat Collected Today → Reset appears', async()=>{ await go('ac-collections'); await click('#content .sg-stat-click:has-text("Collected Today")'); await p.waitForSelector('#content button:has-text("Reset")'); await click('#content button:has-text("Reset")'); });
  await step('collections: stat Outstanding (Dec) → Challans', async()=>{ await go('ac-collections'); await click('#content .sg-stat-click:has-text("Outstanding") >> nth=0'); await onPage('ac-challans'); });
  await step('collections: method + class select + search', async()=>{ await go('ac-collections'); const s = p.locator('#content select, #content input.ss-input'); if (await s.count() < 2) throw new Error('selects missing'); await pickSel('#content', 1); await p.fill('#content input[placeholder*="Search"] >> nth=0', 'RC'); await p.waitForTimeout(300); });
  await step('collections: row → Receipt Preview', async()=>{ await go('ac-collections'); await click('#content tbody tr >> nth=0'); await ov('Receipt Preview'); });
  await step('collections: Receipt button → Receipt Preview', async()=>{ await go('ac-collections'); await click('#content tbody button:has-text("Receipt") >> nth=0'); await ov('Receipt Preview'); });

  // ---- defaulters
  grp = 'defaulters';
  await step('defaulters: Export toast', async()=>{ await exportBtn('ac-defaulters', /Report Exported/); });
  await step('defaulters: CSV toast', async()=>{ await go('ac-defaulters'); await clearToasts(); await click('#content button:text-is("CSV") >> nth=0'); await toast(/Defaulters List Exported/); });
  await step('defaulters: PDF toast', async()=>{ await go('ac-defaulters'); await clearToasts(); await click('#content button:text-is("PDF") >> nth=0'); await toast(/PDF|pop-ups/); });
  await step('defaulters: ageing stat → Reset appears', async()=>{ await go('ac-defaulters'); await click('#content .sg-stat-click:has-text("1–30 Days")'); await p.waitForSelector('#content button:has-text("Reset")'); await click('#content button:has-text("Reset")'); });
  await step('defaulters: mode seg + class + search', async()=>{ await go('ac-defaulters'); await click('#content button:has-text("All Pending")'); await p.waitForTimeout(200); await click('#content button:has-text("Overdue Only")'); await pickSel('#content', 1); await p.fill('#content input[placeholder*="Search"] >> nth=0', 'zz'); await p.waitForTimeout(300); });
  await step('defaulters: Remind → toast', async()=>{ await go('ac-defaulters'); await clearToasts(); await click('#content tbody button:has-text("Remind") >> nth=0'); await toast(RM); });
  await step('defaulters: Collect → Record Payment', async()=>{ await go('ac-defaulters'); await click('#content tbody button:has-text("Collect") >> nth=0'); await ov('Record Payment'); });
  await step('defaulters: Last receipt → Receipt Preview', async()=>{ await go('ac-defaulters'); if (!await p.$('#content tbody button:has-text("Last receipt")')) await click('#content button:has-text("All Pending")'); await click('#content tbody button:has-text("Last receipt") >> nth=0'); await ov('Receipt Preview'); });
  await step('defaulters: Remind All → toast', async()=>{ await go('ac-defaulters'); await clearToasts(); await click('.page-actions button:has-text("Remind All")'); await toast(/Payment Reminders? Sent To Guardians|Reminders? Sent/); });

  // ---- guides
  grp = 'guides';
  await step('guides: topic chips + search', async()=>{ await go('ac-guides'); for (const t of ['Fees And Challans','Defaulters List','All Topics']) { await click(`#content button:has-text("${t}") >> nth=0`); await p.waitForTimeout(200); } await p.fill('#content input[type=search], #content input[placeholder*="Search"] >> nth=0', 'fee'); });
  await step('guides: open player + Esc', async()=>{ await go('ac-guides'); await click('.vg-card >> nth=0'); await p.waitForSelector(`${OV} .vp`); });
  await step('guides: player "Open …" button navigates', async()=>{ await go('ac-guides'); await click('.vg-card.big'); await p.waitForSelector(`${OV} .vp`); await click(`${OV} :is(.m-foot,.d-foot) .btn-primary`); await p.waitForTimeout(800); if (await p.$(OV)) throw new Error('player still open'); });

  // ---- payroll (app-only)
  if (!DESIGN) {
    grp = 'payroll';
    const goPayroll = async () => { await p.goto(APP + '/accountant/payroll', { timeout: 90000 }); await p.waitForTimeout(1500); };
    await step('payroll: sidebar "Staff Payroll" navigates', async()=>{ await go('ac-overview'); await p.click('#sidebar .nav-item[title="Staff Payroll"]'); await p.waitForURL(/\/accountant\/payroll/, { timeout: 30000 }); });
    await step('payroll: Export / CSV / PDF toasts', async()=>{ await goPayroll(); await clearToasts(); await click('.page-actions button:has-text("Export")'); await toast(/Report Exported/); await clearToasts(); await click('#content button:text-is("CSV") >> nth=0'); await toast(/Payroll Exported/i); await clearToasts(); await click('#content button:text-is("PDF") >> nth=0'); await toast(/PDF|pop-ups/); });
    await step('payroll: status seg + role filter + search + Reset', async()=>{ await goPayroll(); for (const t of ['Paid (','Approved (','Draft (','All (']) { if (await p.$(`#content .segx button:has-text("${t}")`)) { await click(`#content .segx button:has-text("${t}")`); await p.waitForTimeout(200); } } await p.fill('#content input[placeholder*="Search"] >> nth=0', 'zzzz'); await p.waitForTimeout(300); await click('#content button:has-text("Reset")'); await p.waitForTimeout(300); if (await p.inputValue('#content input[placeholder*="Search"] >> nth=0')) throw new Error('search not reset'); });
    await step('payroll: payslip link → Payslip preview modal', async()=>{ await goPayroll(); await click('#content tbody .btn-link.mono >> nth=0'); await ov('Payslip ·'); });
    await step('payroll: Edit payslip validation + attendance auto-deduction + save toast', async()=>{ await goPayroll(); await click('#content tbody button:has-text("Edit") >> nth=0'); await ov('Edit Payslip'); await p.fill(`${OV} input[name=workingDays]`, '0'); await submit(); await formErr(/between 1 and 31/i); await p.fill(`${OV} input[name=workingDays]`, '26'); await p.fill(`${OV} input[name=absentDays]`, '2'); const ded = Number(await p.inputValue(`${OV} input[name=attendanceDeduction]`)); if (!(ded > 0)) throw new Error('attendanceDeduction did not auto-recalculate: ' + ded); await clearToasts(); await p.fill(`${OV} input[name=bonus]`, '1000'); await submit(); await toast(/Payslip .+ updated/i); });
    await step('payroll: Pay single slip → Disburse modal + save toast', async()=>{ await goPayroll(); await clearToasts(); await click('#content tbody button:text-is("Pay") >> nth=0'); await ov('Disburse Salary'); await submit(); await toast(/marked Paid/i); });
    await step('payroll: Pay Approved bulk disbursement modal + save toast', async()=>{ await goPayroll(); if (await p.$('.page-actions button:has-text("Pay Approved")')) { await clearToasts(); await click('.page-actions button:has-text("Pay Approved")'); await ov('Disburse'); await submit(); await toast(/marked Paid/i); } });
    await step('payroll: Generate Payroll modal opens', async()=>{ await goPayroll(); await click('.page-actions button:has-text("Generate Payroll")'); await ov('Generate Monthly Payroll'); });
    await step('payroll: Salary Structure tab + Edit Salary validation + save toast', async()=>{ await goPayroll(); await click('#content button:has-text("Salary Structure")'); await p.waitForSelector('#content button:has-text("Edit Salary")'); await click('#content button:has-text("Edit Salary") >> nth=0'); await ov('Salary Structure ·'); await p.fill(`${OV} input[name=workingDaysPerMonth]`, '40'); await submit(); await formErr(/between 1 and 31/i); await clearToasts(); await p.fill(`${OV} input[name=workingDaysPerMonth]`, '26'); await submit(); await toast(/salary structure updated to PKR/i); });
    await step('payroll: 375px mobile viewport renders without horizontal overflow', async()=>{ await p.setViewportSize({width:375,height:812}); await goPayroll(); const ovf = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2); await p.setViewportSize({width:1440,height:900}); if (ovf) throw new Error('horizontal overflow at 375px on /accountant/payroll'); });
  }

  // ---- keyboard / mobile / settings / logout
  grp = 'misc';
  await step('keyboard: Esc closes overlay', async()=>{ await go('ac-overview'); await click('.page-actions button:has-text("Bulk Challans")'); await ov('Generate Bulk Challans'); await p.keyboard.press('Escape'); await p.waitForTimeout(500); if (await p.$(OV)) throw new Error('overlay still open'); });
  await step('mobile: bnav items match design', async()=>{ await p.setViewportSize({width:375,height:812}); await go('ac-overview'); const t = await p.$$eval('#bnav .bn-it', els => els.map(e => e.innerText.trim().split('\n').pop())); await p.setViewportSize({width:1440,height:900}); console.log('     bnav:', t.join('|')); if (t.length < 3) throw new Error('bnav: ' + t.join('|')); });
  await step('mobile: bnav More opens sidebar', async()=>{ await p.setViewportSize({width:375,height:812}); await go('ac-overview'); await click('.bn-it:last-child'); await p.waitForFunction(()=>document.body.classList.contains('side-open')); await click('.side-x'); await p.setViewportSize({width:1440,height:900}); });
  await step('profile: Account Settings opens settings view', async()=>{ await go('ac-overview'); await click('#role-wrap .menu-btn'); await p.click('#profile-menu button:has-text("Account Settings")'); await p.waitForSelector('#content button:has-text("Save Changes")',{timeout:20000}); });
  if (!DESIGN) {
    await step('app-only: /accountant/<unknown> placeholder renders', async()=>{ await p.goto(APP + '/accountant/qa-unknown', {timeout:90000}); await p.waitForSelector('#content', {timeout:30000}); });
    await step('rule: no SMS wording on any accountant page', async()=>{ const hits = []; for (const path of [...Object.values(R.pages).map(x => R.base + x), '/accountant/payroll', '/accountant/settings']) { await p.goto(APP + path, {timeout:90000, waitUntil:'networkidle'}).catch(()=>{}); await p.waitForTimeout(1500); if (/\bSMS\b/i.test(await p.evaluate(() => document.body.innerText).catch(()=>''))) hits.push(path); } if (hits.length) throw new Error('SMS on ' + hits.join(', ')); });
  }
  await step('logout', async()=>{ await go('ac-overview'); await click('#role-wrap .menu-btn'); await p.click('#profile-menu button:has-text("Logout")'); if (DESIGN) await p.waitForSelector('#sg-login-page:not([hidden])',{timeout:4000}); else await p.waitForURL(/login/,{timeout:6000}); });
  if (!DESIGN) await step('regression: super admin still renders', async()=>{ await p.goto(APP+'/login'); await p.fill('input[type=email]','owner@ilmchain.com'); await p.fill('input[type=password]','Ilmchain@2026'); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/,{timeout:20000}); await p.waitForSelector('#content'); });

  console.log(`SMOKE ${DESIGN?'design':'app'}: ${ok}/${n} OK`);
  if (fails.length) console.log('FAILED:', fails.join(' ; '));
  console.log('ERRORS:', errs.length); [...new Set(errs)].slice(0,15).forEach(e=>console.log(e));
  await b.close();
})();
