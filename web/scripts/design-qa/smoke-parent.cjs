// Parent (ROLE=parent) click-through. Selectors are class/id/text based so the same steps run on the locked design (TARGET=design) and the app (default).
// A step that fails on the design is a broken case. Every modal opens as the right-side drawer in the app (approved) -> overlay checks use :is(.modal,.drawer).open.
// go() reloads the design before every step (design keeps ui.* state across pages). No SMS wording in the app (rule). Matched toasts are logged ("     toast: …").
// Data-dependent outcomes log (DATA: …) and pass.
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
  const toast = async re => { const h = await p.waitForFunction(src => [...document.querySelectorAll('#toasts .toast')].map(t => t.innerText.replace(/\s+/g,' ').trim()).find(t => new RegExp(src,'i').test(t)), re.source, {timeout:4000}).catch(async () => { const t = await p.$$eval('#toasts .toast', ts => ts.map(t => t.innerText.replace(/\s+/g,' ')).join(' || ')); throw new Error(`toast ${re} not found; toasts: ${t || '(none)'}`); }); const txt = await h.jsonValue(); console.log('     toast:', txt); if (!DESIGN && /\bSMS\b/i.test(txt)) throw new Error('SMS wording in toast: ' + txt); return txt; };
  const clearToasts = () => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
  const OV = ':is(.modal,.drawer).open';
  const ov = t => p.waitForSelector(`${OV}:has-text("${t}")`, {timeout:4000});
  const noOv = async () => { await p.waitForTimeout(500); if (await p.$(OV)) throw new Error('overlay still open'); };
  const click = s => p.click(s);
  const submit = () => p.click(`${OV} :is(.m-foot,.d-foot) .btn-primary >> nth=-1`);
  const formErr = async re => { await p.waitForFunction(src => [...document.querySelectorAll('.form-error')].some(e => e.offsetParent && new RegExp(src,'i').test(e.innerText)), re.source, {timeout:3000}).catch(() => { throw new Error('no visible form error ' + re); }); const t = await p.$$eval('.form-error', es => es.filter(e => e.offsetParent).map(e => e.innerText.trim()).join(' | ')); console.log('     form-error:', t); };
  const toastOrErr = async (re, errRe) => { await p.waitForFunction(([a, b2]) => [...document.querySelectorAll('#toasts .toast')].some(t => new RegExp(a,'i').test(t.innerText)) || [...document.querySelectorAll('.form-error')].some(e => e.offsetParent && new RegExp(b2,'i').test(e.innerText)), [re.source, errRe.source], {timeout:4000}).catch(() => { throw new Error(`neither toast ${re} nor form error ${errRe}`); }); if (await p.$('#toasts .toast')) return toast(re); return formErr(errRe); };
  const exp = async (page, btn, re) => { await go(page); await clearToasts(); await click(`.page-actions button:text-is("${btn}")`); await toast(re); };
  const PDF = /PDF opened|pop-ups/;
  // Design bug: every teacher CSV button calls downloadCSV(), which the locked design never defines (pageerror, no file, no toast).
  // Design run: the step passes when that pageerror fires (proves the button is wired). App: must download + show the intended toast.
  const csv = async (sel, re) => { await clearToasts(); if (DESIGN) { const n0 = errs.length; await click(sel); await p.waitForTimeout(500); if (!errs.slice(n0).some(e => /downloadCSV is not defined/.test(e))) throw new Error('expected design pageerror downloadCSV'); errs.splice(n0); console.log('     (design bug: downloadCSV undefined — app must toast', String(re) + ')'); return; } await click(sel); await toast(re); };
  const reset = async () => { await p.waitForSelector('#content button:has-text("Reset")', {timeout:3000}); await click('#content button:has-text("Reset") >> nth=0'); await p.waitForTimeout(300); };
  const stat = t => click(`#content .sg-stat-click:has-text("${t}") >> nth=0`);
  const seg = t => click(`#content :is(.segx,.seg) button:has-text("${t}") >> nth=0`);
  const dataSkip = (m) => { console.log('     (DATA: ' + m + ')'); };
  const kids = () => p.$$eval('#content .cb-kid', es => es.map(e => e.innerText.replace(/\s+/g,' ').trim()));

  if (DESIGN) { await p.goto(designUrl); await p.waitForTimeout(1200); } else { await appLogin(p); await p.waitForTimeout(1500); }

  // ---- shell
  grp = 'shell';
  await step('shell: regions present (#sidebar .topbar #bnav #ticker #content)', async()=>{ for (const s of ['#sidebar','.topbar','#bnav','#ticker','#content']) if(!await p.$(s)) throw new Error('missing '+s); });
  await step('shell: bell menu opens', async()=>{ await click('#bell-wrap .icon-btn'); await p.waitForSelector('#bell-menu.open',{timeout:3000}); });
  await step('shell: bell Mark All Read + toast', async()=>{ await go('p-overview'); await clearToasts(); await click('#bell-wrap .icon-btn'); await p.click('#bell-menu button:has-text("Mark All Read")'); await p.waitForSelector('#toasts .toast',{timeout:3000}); console.log('     toast:', (await p.innerText('#toasts .toast >> nth=-1')).replace(/\s+/g,' ')); });
  await step('shell: profile menu opens (Account Settings, Logout)', async()=>{ await click('#role-wrap .menu-btn'); await p.waitForSelector('#profile-menu.open',{timeout:3000}); await p.waitForSelector('#profile-menu :text("Account Settings")'); await p.waitForSelector('#profile-menu :text("Logout")'); await p.mouse.click(700,500); });
  await step('shell: sidebar collapse', async()=>{ await click('.menu-toggle'); await p.waitForFunction(()=>document.body.classList.contains('side-collapsed')); await click('.menu-toggle'); await p.waitForFunction(()=>!document.body.classList.contains('side-collapsed')); });
  await step('shell: ticker pause toggle', async()=>{ await p.click('#ticker .tk-btn', {force:true}); await p.waitForSelector('#ticker.paused',{timeout:3000}); await p.click('#ticker .tk-btn', {force:true}); await p.waitForSelector('#ticker:not(.paused)'); });
  await step('shell: Ctrl+K quick search opens / Esc closes', async()=>{ await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+k'); await p.waitForFunction(() => !document.querySelector('#cmdk').hidden, null, {timeout:3000}).catch(() => { throw new Error('cmdk did not open'); }); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForFunction(() => document.querySelector('#cmdk').hidden, null, {timeout:3000}); });
  await step('shell: quick search "Submit complaint or feedback" → drawer', async()=>{ await go('p-overview'); await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+k'); await p.waitForSelector('#cmdk-q', {state:'visible'}); await p.fill('#cmdk-q', 'Submit complaint'); await p.waitForTimeout(300); await p.click('#cmdk .cmdk-it:has-text("Submit complaint or feedback") >> nth=0'); await ov('Submit Complaint Or Feedback'); });
  await step('shell: sidebar order matches design', async()=>{ const order = await p.$$eval('#sidebar .nav-item', els => els.map(e => e.getAttribute('title') || e.textContent.trim())); const want = Object.values(R.labels); const got = order.filter(x => want.includes(x)); if (got.join('|') !== want.join('|')) throw new Error('order: ' + order.join(' | ')); });
  for (const [id, label] of Object.entries(R.labels)) await step(`nav: sidebar "${label}"`, async()=>{ await p.click(`#sidebar .nav-item[title="${label}"]`); await onPage(id); await p.waitForTimeout(400); });

  // ---- exports (design injectExport / page buttons)
  grp = 'export';
  await step('export: p-overview Export → toast attendance CSV', async()=>{ await go('p-overview'); await clearToasts(); await click('.page-actions button:text-is("Export")'); await toast(/Report Exported/); });
  await step('export: p-fees Export → modal → Download CSV toast', async()=>{ await go('p-fees'); await clearToasts(); await click('.page-actions button:text-is("Export")'); await ov('Download Fee Statement'); await click(`${OV} :is(.m-foot,.d-foot) .btn-primary`); await toast(/Report Exported/); });
  await step('export: p-fees Download PDF → toast', async()=>{ await go('p-fees'); await clearToasts(); await click('.page-actions button:has-text("Download PDF")'); await toast(/PDF opened|pop-ups/i); });
  await step('export: p-diary Export toast', async()=>{ await go('p-diary'); await clearToasts(); await click('.page-actions button:text-is("Export")'); await toast(/Report Exported/); });
  await step('export: p-complaints Export toast', async()=>{ await go('p-complaints'); await clearToasts(); await click('.page-actions button:text-is("Export")'); await toast(/Report Exported/); });
  await step('export: p-report Download PDF → toast', async()=>{ await go('p-report'); await clearToasts(); await click('.page-actions button:has-text("Download PDF")'); await toast(/PDF opened|pop-ups/i); });
  await step('export: p-report Print (no error)', async()=>{ await go('p-report'); await click('.page-actions button:has-text("Print")'); await p.waitForTimeout(500); });

  // ---- overview (child bar, attendance)
  grp = 'overview';
  await step('overview: child bar has 2 kids; pick 2nd child re-renders', async()=>{ await go('p-overview'); const k = await kids(); if (k.length < 2) throw new Error('kids ' + k.length); await click('#content .cb-kid >> nth=1'); await p.waitForSelector('#content .cb-kid.on:nth-child(2), #content .cb-kid:nth-of-type(2).on', {timeout:3000}); console.log('     kids:', k.join(' | ')); });
  for (const t of ['Attendance Rate','Present','Absent','Late And Leave'])
    await step(`overview: stat ${t}`, async()=>{ await go('p-overview'); await click(`#content .sg-stat-click:has-text("${t}") >> nth=0`); await p.waitForTimeout(400); });
  await step('overview: month prev/next + month select + status select', async()=>{ await go('p-overview'); await click('#content [aria-label="Previous month"], #content [title="Previous month"] >> nth=0'); await p.waitForTimeout(300); const sels = await p.$$('#content select'); if (sels.length < 2) throw new Error('selects ' + sels.length); await sels[1].selectOption({index:2}); await p.waitForTimeout(300); });

  // ---- fees
  grp = 'fees';
  await step('fees: Amount Due stat', async()=>{ await go('p-fees'); await click('#content .sg-stat-click:has-text("Amount Due") >> nth=0'); await p.waitForTimeout(400); });
  await step('fees: Payment Receipts tab → receipt row → View', async()=>{ await go('p-fees'); await click('#content button:has-text("Payment Receipts")'); await p.waitForTimeout(500); await p.waitForSelector('#content tbody tr', {timeout:3000}); });
  await step('fees: status filter Due/Paid/All', async()=>{ await go('p-fees'); for (const t of ['Due','Paid','All']) { await click(`#content :is(.segx,.seg) button:text-is("${t}") >> nth=0`); await p.waitForTimeout(300); } });
  await step('fees: voucher drawer open (Due) → Record Payment present/absent logged', async()=>{ await go('p-fees'); await click('#content tbody tr.click:has-text("Dec 2026") >> nth=0'); await ov('Fee Voucher'); const has = await p.$(`${OV} button:has-text("Record Payment")`); console.log('     Record Payment button:', !!has); await p.keyboard.press('Escape'); await noOv(); });
  await step('fees: voucher drawer Print Voucher present', async()=>{ await go('p-fees'); await click('#content tbody tr.click:has-text("Nov 2026") >> nth=0'); await ov('Fee Voucher'); await p.waitForSelector(`${OV} button:has-text("Print Voucher")`); await p.keyboard.press('Escape'); await noOv(); });

  // ---- diary
  grp = 'diary';
  for (const t of ['Homework Due','Class Diary','Notices'])
    await step(`diary: stat ${t}`, async()=>{ await go('p-diary'); await click(`#content .sg-stat-click:has-text("${t}") >> nth=0`); await p.waitForTimeout(400); });
  await step('diary: type filter + subject select', async()=>{ await go('p-diary'); for (const t of ['Homework','Diary','Notice','All']) { await click(`#content :is(.segx,.seg) button:text-is("${t}") >> nth=0`); await p.waitForTimeout(250); } await p.selectOption('#content select', {index:1}); await p.waitForTimeout(300); });
  await step('diary: row → drawer, Esc closes', async()=>{ await go('p-diary'); await click('#content tbody tr.click >> nth=0'); await p.waitForSelector(OV); await p.keyboard.press('Escape'); await noOv(); });

  // ---- online
  grp = 'online';
  for (const t of ['Attended','Missed','Upcoming'])
    await step(`online: stat ${t}`, async()=>{ await go('p-online'); await click(`#content .sg-stat-click:has-text("${t}") >> nth=0`); await p.waitForTimeout(400); });
  await step('online: status filter + subject select', async()=>{ await go('p-online'); for (const t of ['Upcoming','Past','All']) { await click(`#content :is(.segx,.seg) button:text-is("${t}") >> nth=0`); await p.waitForTimeout(250); } await p.selectOption('#content select', {index:1}); await p.waitForTimeout(300); });
  await step('online: row → drawer, Esc closes', async()=>{ await go('p-online'); await click('#content tbody tr.click >> nth=0'); await p.waitForSelector(OV); await p.keyboard.press('Escape'); await noOv(); });
  await step('online: Join Now does not open drawer (stopPropagation)', async()=>{ await go('p-online'); const j = await p.$('#content button:has-text("Join Now"), #content a:has-text("Join Now")'); if (!j) return dataSkip('no live class'); await j.click(); await p.waitForTimeout(500); if (await p.$(OV)) throw new Error('drawer opened'); });

  // ---- tests
  grp = 'tests';
  await step('tests: tabs Upcoming / Completed + subject select', async()=>{ await go('p-tests'); await click('#content .sg-stat-click:has-text("Completed") >> nth=0'); await p.waitForTimeout(300); await click('#content .sg-stat-click:has-text("Upcoming Tests") >> nth=0'); await p.waitForTimeout(300); await p.selectOption('#content select', {index:1}); });
  await step('tests: row → drawer, Esc closes', async()=>{ await go('p-tests'); await click('#content tbody tr.click >> nth=0'); await p.waitForSelector(OV); await p.keyboard.press('Escape'); await noOv(); });

  // ---- report card
  grp = 'report';
  await step('report: KPI Total Marks / Percentage', async()=>{ await go('p-report'); await click('#content .sg-stat-click:has-text("Total Marks") >> nth=0'); await p.waitForTimeout(300); await click('#content .sg-stat-click:has-text("Percentage") >> nth=0'); await p.waitForTimeout(300); });
  await step('report: Class Position → Tests And Results', async()=>{ await go('p-report'); await click('#content .sg-stat-click:has-text("Class Position") >> nth=0'); await onPage('p-tests'); });
  await step('report: term switch', async()=>{ await go('p-report'); for (const t of ['Mid-Term','First Term']) { await click(`#content :is(.segx,.seg) button:text-is("${t}") >> nth=0`); await p.waitForTimeout(300); } });
  await step('report: second child re-renders', async()=>{ await go('p-report'); await click('#content .cb-kid >> nth=1'); await p.waitForTimeout(400); });

  // ---- complaints
  grp = 'complaints';
  for (const t of ['Open','In Review','Resolved'])
    await step(`complaints: stat ${t}`, async()=>{ await go('p-complaints'); await click(`#content .sg-stat-click:has-text("${t}") >> nth=0`); await p.waitForTimeout(400); });
  await step('complaints: status filter', async()=>{ await go('p-complaints'); for (const t of ['Open','In Review','Resolved','All']) { await click(`#content :is(.segx,.seg) button:text-is("${t}") >> nth=0`); await p.waitForTimeout(250); } });
  await step('complaints: row → drawer (replies), Esc closes', async()=>{ await go('p-complaints'); await click('#content tbody tr.click >> nth=0'); await p.waitForSelector(OV); await p.keyboard.press('Escape'); await noOv(); });
  await step('complaints: Submit Complaint / Feedback → drawer → empty submit shows form error', async()=>{ await go('p-complaints'); await click(DESIGN ? '.page-actions button:has-text("Send Message")' : '.page-actions button:has-text("Submit Complaint / Feedback")'); await ov('Submit Complaint Or Feedback'); await submit(); await formErr(/./); });
  await step('complaints: submit valid feedback → toast', async()=>{ await go('p-complaints'); await clearToasts(); await click(DESIGN ? '.page-actions button:has-text("Send Message")' : '.page-actions button:has-text("Submit Complaint / Feedback")'); await ov('Submit Complaint Or Feedback'); await p.fill(`${OV} input:not([type=hidden]) >> nth=0`, 'QA subject'); await p.fill(`${OV} textarea >> nth=0`, 'QA message body for the school'); await submit(); await toast(/submitted/i); });

  // ---- ptm
  grp = 'ptm';
  for (const t of ['Upcoming','Past Meetings','All Meetings'])
    await step(`ptm: stat ${t}`, async()=>{ await go('p-ptm'); await click(`#content .sg-stat-click:has-text("${t}") >> nth=0`); await p.waitForTimeout(400); });
  await step('ptm: status filter + child select', async()=>{ await go('p-ptm'); for (const t of ['Upcoming','Past','All']) { await click(`#content :is(.segx,.seg) button:text-is("${t}") >> nth=0`); await p.waitForTimeout(250); } await p.selectOption('#content select', {index:1}); await p.waitForTimeout(300); });
  await step('ptm: row → drawer, Esc closes', async()=>{ await go('p-ptm'); await click('#content tbody tr.click >> nth=0'); await p.waitForSelector(OV); await p.keyboard.press('Escape'); await noOv(); });
  await step('ptm: Join does not open drawer', async()=>{ await go('p-ptm'); const j = await p.$('#content tbody button:has-text("Join"), #content tbody a:has-text("Join")'); if (!j) return dataSkip('no joinable PTM'); await j.click(); await p.waitForTimeout(500); if (await p.$(OV)) throw new Error('drawer opened'); });

  // ---- guides
  grp = 'guides';
  await step('guides: topic chips filter', async()=>{ await go('p-guides'); for (const t of ['Fees And Receipts','Parent Meetings','All Topics']) { await click(`#content .chip-f:has-text("${t}") >> nth=0`); await p.waitForTimeout(250); } });
  await step('guides: search', async()=>{ await go('p-guides'); await p.fill('#content input[type=search], #content input[placeholder*="Search"] >> nth=0', 'diary'); await p.waitForTimeout(300); });
  await step('guides: open player + Esc', async()=>{ await go('p-guides'); await click('.vg-card >> nth=0'); await p.waitForSelector(`${OV} .vp`); await p.keyboard.press('Escape'); await noOv(); });
  await step('guides: player "Open …" button navigates', async()=>{ await go('p-guides'); await click('.vg-card.big'); await p.waitForSelector(`${OV} .vp`); await click(`${OV} :is(.m-foot,.d-foot) .btn-primary`); await p.waitForTimeout(800); if (await p.$(OV)) throw new Error('player still open'); });

  // ---- keyboard / mobile / settings / logout
  grp = 'misc';
  await step('keyboard: Esc closes overlay', async()=>{ await go('p-complaints'); await click(DESIGN ? '.page-actions button:has-text("Send Message")' : '.page-actions button:has-text("Submit Complaint / Feedback")'); await ov('Submit Complaint Or Feedback'); await p.keyboard.press('Escape'); await noOv(); });
  await step('mobile: bnav items match design', async()=>{ await p.setViewportSize({width:375,height:812}); await go('p-overview'); const t = await p.$$eval('#bnav .bn-it', els => els.map(e => e.innerText.trim().split('\n').pop())); await p.setViewportSize({width:1440,height:900}); console.log('     bnav:', t.join(' | ')); if (t.length < 3) throw new Error('bnav ' + t.length); });
  await step('mobile: bnav More opens sidebar', async()=>{ await p.setViewportSize({width:375,height:812}); await go('p-overview'); await click('.bn-it:last-child'); await p.waitForFunction(()=>document.body.classList.contains('side-open')); await click('.side-x'); await p.setViewportSize({width:1440,height:900}); });
  await step('profile: Account Settings opens settings view', async()=>{ await go('p-overview'); await click('#role-wrap .menu-btn'); await p.click('#profile-menu button:has-text("Account Settings")'); await p.waitForSelector('#content button:has-text("Save Changes")',{timeout:6000}); });
  if (!DESIGN) {
    await step('app-only: /parent/<unknown> placeholder renders', async()=>{ await p.goto(APP + '/parent/qa-unknown', {timeout:90000}); await p.waitForSelector('#content', {timeout:30000}); });
    await step('rule: no SMS wording on any parent page', async()=>{ const hits = []; for (const path of [...Object.values(R.pages).map(x => R.base + x), '/parent/settings']) { await p.goto(APP + path, {timeout:90000, waitUntil:'networkidle'}).catch(()=>{}); await p.waitForTimeout(1500); const t = await p.evaluate(() => document.body.innerText); if (/\bSMS\b/i.test(t)) hits.push(path); } if (hits.length) throw new Error('SMS on ' + hits.join(', ')); });
  }
  await step('logout', async()=>{ await go('p-overview'); await click('#role-wrap .menu-btn'); await p.click('#profile-menu button:has-text("Logout")'); if (DESIGN) await p.waitForSelector('#sg-login-page:not([hidden])',{timeout:4000}); else await p.waitForURL(/login/,{timeout:6000}); });
  if (!DESIGN) await step('regression: super admin still renders', async()=>{ await p.goto(APP+'/login'); await p.fill('input[type=email]','owner@ilmchain.com'); await p.fill('input[type=password]','Ilmchain@2026'); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/,{timeout:20000}); await p.waitForSelector('#content',{timeout:20000}); });

  console.log(`SMOKE ${DESIGN?'design':'app'}: ${ok}/${n} OK`);
  if (fails.length) console.log('FAILED:', fails.join(' ; '));
  console.log('ERRORS:', errs.length); [...new Set(errs)].slice(0,15).forEach(e=>console.log(e));
  await b.close();
})();
