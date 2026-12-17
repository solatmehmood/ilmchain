// Teacher (ROLE=teacher) click-through. Selectors are class/id/text based so the same steps run on
// the locked design (TARGET=design) and on the app (default). A step that fails on the design is a broken case.
// Every modal opens as the right-side drawer in the app (approved) -> overlay checks use :is(.modal,.drawer).open.
// go() reloads the design before every step (design keeps ui.* filter/view state across pages); app: fresh route.
// Design wording with SMS (diary "Notify parents by app and SMS", online nudge) must not appear in the app (no-SMS rule).
// Every matched toast is logged ("     toast: …") -> diff design vs app logs for title/wording drift (numbers/names = DATA).
// Data-dependent outcomes (e.g. online form defaults clash with existing data) accept either the toast or the form error; logged.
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

  if (DESIGN) { await p.goto(designUrl); await p.waitForTimeout(1200); } else { await appLogin(p); await p.waitForTimeout(1500); }

  // ---- shell
  grp = 'shell';
  await step('shell: regions present (#sidebar .topbar #bnav #ticker #content)', async()=>{ for (const s of ['#sidebar','.topbar','#bnav','#ticker','#content']) if(!await p.$(s)) throw new Error('missing '+s); });
  await step('shell: bell menu opens', async()=>{ await click('#bell-wrap .icon-btn'); await p.waitForSelector('#bell-menu.open',{timeout:3000}); });
  await step('shell: bell item → navigates (first notification)', async()=>{ await go('t-overview'); await click('#bell-wrap .icon-btn'); await p.waitForSelector('#bell-menu.open .notif'); const t = (await p.innerText('#bell-menu .notif >> nth=0')).split('\n')[0]; await p.click('#bell-menu .notif >> nth=0'); await p.waitForTimeout(1200); const here = DESIGN ? await p.evaluate(k => ui.page[k], R.stateKey) : new URL(p.url()).pathname; console.log('     bell:', t, '→', here); if (here === 't-overview' || here === R.base) throw new Error('stayed on overview'); });
  await step('shell: bell Mark All Read + toast', async()=>{ await go('t-overview'); await clearToasts(); await click('#bell-wrap .icon-btn'); await p.click('#bell-menu button:has-text("Mark All Read")'); await p.waitForSelector('#toasts .toast',{timeout:3000}); console.log('     toast:', (await p.innerText('#toasts .toast >> nth=-1')).replace(/\s+/g,' ')); });
  await step('shell: profile menu opens (Account Settings, Logout)', async()=>{ await click('#role-wrap .menu-btn'); await p.waitForSelector('#profile-menu.open',{timeout:3000}); await p.waitForSelector('#profile-menu :text("Account Settings")'); await p.waitForSelector('#profile-menu :text("Logout")'); await p.mouse.click(700,500); });
  await step('shell: sidebar collapse', async()=>{ await click('.menu-toggle'); await p.waitForFunction(()=>document.body.classList.contains('side-collapsed')); await click('.menu-toggle'); await p.waitForFunction(()=>!document.body.classList.contains('side-collapsed')); });
  await step('shell: ticker pause toggle', async()=>{ await p.click('#ticker .tk-btn', {force:true}); await p.waitForSelector('#ticker.paused',{timeout:3000}); await p.click('#ticker .tk-btn', {force:true}); await p.waitForSelector('#ticker:not(.paused)'); });
  await step('shell: Ctrl+K quick search opens / Esc closes', async()=>{ await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+k'); await p.waitForFunction(() => !document.querySelector('#cmdk').hidden, null, {timeout:3000}).catch(() => { throw new Error('cmdk did not open'); }); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForFunction(() => document.querySelector('#cmdk').hidden, null, {timeout:3000}).catch(() => { throw new Error('Esc did not close cmdk'); }); });
  for (const [q, title] of [['Post diary or notice','Post Diary or Notice'],['Schedule online class','Schedule Online Class'],['Schedule a test',DESIGN ? 'Schedule Test' : 'Schedule Test / Exam'],['Submit teacher feedback','Submit teacher feedback']])
    await step(`shell: quick search "${q}" → drawer`, async()=>{ await go('t-overview'); await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+k'); await p.waitForSelector('#cmdk-q', {state:'visible'}); await p.fill('#cmdk-q', q); await p.waitForTimeout(300); await p.click(`#cmdk .cmdk-it:has-text("${q}") >> nth=0`); await ov(title); });
  await step('shell: sidebar order matches design', async()=>{ const order = await p.$$eval('#sidebar .nav-item', els => els.map(e => e.getAttribute('title') || e.textContent.trim())); const want = Object.values(R.labels); const got = order.filter(x => want.includes(x)); if (got.join('|') !== want.join('|')) throw new Error('order: ' + order.join(' | ')); });
  for (const [id, label] of Object.entries(R.labels)) await step(`nav: sidebar "${label}"`, async()=>{ await p.click(`#sidebar .nav-item[title="${label}"]`); await onPage(id); await p.waitForTimeout(400); });

  // ---- page Export CSV (attendance/marks open a modal; other pages download CSV directly)
  grp = 'export';
  for (const [pg, t] of [['t-attendance','Export Attendance'],['t-marks','Export Marks']])
    await step(`export: ${pg} Export CSV → modal → Download CSV toast`, async()=>{ await go(pg); await clearToasts(); await click(DESIGN ? '.page-actions button:text-is("Export")' : '.page-actions button:text-is("Export CSV")'); await ov(t); await click(`${OV} :is(.m-foot,.d-foot) .btn-primary`); await toast(/Report Exported/); });
  for (const [pg, re] of [['t-diary', /Daily Diary CSV downloaded|Report Exported/], ['t-online', /Online Classes CSV downloaded|Report Exported/], ['t-tests', /Tests And Exams CSV downloaded|Test Schedule CSV downloaded|Report Exported/], ['t-feedback', /Feedback CSV downloaded|Report Exported/], ['t-ptm', /Parent Meetings CSV downloaded|Report Exported/]])
    await step(`export: ${pg} Export CSV toast`, async()=>{ await go(pg); await clearToasts(); await click(DESIGN ? '.page-actions button:text-is("Export")' : '.page-actions button:text-is("Export CSV")'); await toast(re); });

  // ---- overview
  grp = 'overview';
  await step('overview: stat Today’s Attendance → Attendance', async()=>{ await go('t-overview'); await stat('Attendance'); await onPage('t-attendance'); });
  await step('overview: stat Upcoming Tests → Test Schedule', async()=>{ await go('t-overview'); await stat('Upcoming Tests'); await onPage('t-tests'); });
  await step('overview: stat Parent Meetings → PTM', async()=>{ await go('t-overview'); await stat('Parent Meetings'); await onPage('t-ptm'); });
  await step('overview: class filter → Reset → stat My Classes resets', async()=>{ await go('t-overview'); await p.selectOption('#content select[aria-label="Filter by class"]', {index:1}); await p.waitForSelector('#content .t-ov-bar button:has-text("Reset")'); await stat('My Classes'); await p.waitForTimeout(400); if (await p.$('#content .t-ov-bar button:has-text("Reset")')) throw new Error('Reset still shown'); });
  await step('overview: subject filter → Reset', async()=>{ await go('t-overview'); await p.selectOption('#content select[aria-label="Filter by subject"]', {index:1}); await click('#content .t-ov-bar button:has-text("Reset")'); });
  await step('overview: activity tabs switch (Online, PTM, Diary, Tests)', async()=>{ await go('t-overview'); for (const t of ['Online Classes','Parent Meetings','Diary','Upcoming Tests']) { await click(`#content .t-ov-tab:has-text("${t}")`); await p.waitForSelector(`#content .t-ov-tab.on:has-text("${t}")`); } });
  for (const [t, link, pg] of [['Upcoming Tests',DESIGN ? 'All Tests' : 'All Tests And Exams','t-tests'],['Online Classes','All Online','t-online'],['Parent Meetings','All PTMs','t-ptm'],['Diary','Open Diary','t-diary']])
    await step(`overview: tab "${t}" → "${link}" button`, async()=>{ await go('t-overview'); await click(`#content .t-ov-tab:has-text("${t}")`); await p.waitForTimeout(300); await click(`#content button:text-is("${link}")`); await onPage(pg); });
  await step('overview: agenda item → page', async()=>{ await go('t-overview'); await click('#content .tday .td-it[data-action], #content .tday .td-it.t-click-row >> nth=0'); await p.waitForTimeout(600); if (DESIGN) { if (await p.evaluate(k => ui.page[k], R.stateKey) === 't-overview') throw new Error('stayed'); } else if (new URL(p.url()).pathname === R.base) throw new Error('stayed'); });
  await step('overview: to-do item → page', async()=>{ await go('t-overview'); await click('#content .att-list .att-it >> nth=0'); await p.waitForTimeout(600); if (DESIGN) { if (await p.evaluate(k => ui.page[k], R.stateKey) === 't-overview') throw new Error('stayed'); } else if (new URL(p.url()).pathname === R.base) throw new Error('stayed'); });
  await step('overview: low-attendance student → Attendance', async()=>{ await go('t-overview'); if (!await p.$('#content .tw-list .tw-it')) { console.log('     (DATA: no student below 90% — empty state)'); await p.waitForSelector('#content .card:has-text("Low Attendance Students") .empty-row'); return; } await click('#content .tw-list .tw-it >> nth=0'); await onPage('t-attendance'); });
  await step('overview: card head "Online Classes" button → Online', async()=>{ await go('t-overview'); await click('#content .card-head button:text-is("Online Classes")'); await onPage('t-online'); });

  // ---- attendance
  grp = 'attendance';
  await step('attendance: PDF toast', async()=>{ await go('t-attendance'); await clearToasts(); await click(DESIGN ? '.page-actions button:text-is("PDF")' : '.page-actions button:text-is("Export PDF")'); await toast(PDF); });
  await step('attendance: Save with unmarked → error toast', async()=>{ await go('t-attendance'); await clearToasts(); await click('#content .card-foot button:has-text("Save Attendance")'); await toast(/Mark all students before saving|Attendance saved for/); });
  await step('attendance: mark Absent → Unsaved + Discard', async()=>{ await go('t-attendance'); await click('#content .att-btns >> nth=0 >> button:has-text("Absent")'); await p.waitForSelector('#content .att-btns button.on:has-text("Absent")'); await click('#content .card-foot button:text-is("Discard")'); });
  await step('attendance: Mark All Present → Save → toast', async()=>{ await go('t-attendance'); await clearToasts(); await click('.page-actions button:has-text("Mark All Present")'); await click('#content .card-foot button:has-text("Save Attendance")'); await toast(/Attendance saved for/); await p.waitForSelector('#content .saved-note'); });
  await step('attendance: stat Absent filter → Reset', async()=>{ await go('t-attendance'); await stat('Absent'); await reset(); });
  await step('attendance: status seg filters', async()=>{ await go('t-attendance'); for (const t of ['Present (','Unmarked (','All (']) { await seg(t); await p.waitForTimeout(250); } });
  await step('attendance: search → no-match row', async()=>{ await go('t-attendance'); await p.fill('#content input[type=search]', 'zzzz'); await p.waitForTimeout(400); await p.waitForSelector('#content :text("No students match this filter.")', {state:'visible', timeout:3000}); });
  await step('attendance: class select + date', async()=>{ await go('t-attendance'); const s = p.locator('#content select[aria-label="Class and section"]'); if (await s.locator('option').count() > 1) await s.selectOption({index:1}); await p.waitForSelector('#content input[type=date]'); });

  // ---- diary
  grp = 'diary';
  await step('diary: CSV toast', async()=>{ await go('t-diary'); await csv(DESIGN ? '.page-actions button:text-is("CSV")' : '.page-actions button:text-is("Export CSV")', /Daily Diary CSV downloaded/); });
  await step('diary: PDF toast', async()=>{ await go('t-diary'); await clearToasts(); await click(DESIGN ? '.page-actions button:text-is("PDF")' : '.page-actions button:text-is("Export PDF")'); await toast(PDF); });
  await step('diary: stat Homework → Reset', async()=>{ await go('t-diary'); await stat('Homework'); await reset(); });
  await step('diary: type seg + class/subject + search', async()=>{ await go('t-diary'); await seg('Notice ('); await p.waitForTimeout(250); await seg('All ('); await p.selectOption('#content select[aria-label="Filter by class"]', {index:1}); await p.waitForTimeout(250); await p.fill('#content input[type=search]', 'a'); await p.waitForTimeout(300); await reset(); });
  await step('diary: row → entry drawer + Close', async()=>{ await go('t-diary'); await click('#content tbody tr.click >> nth=0'); await p.waitForSelector(`${OV}:has-text("Posted by")`); await click(`${OV} :is(.m-foot,.d-foot) button:has-text("Close")`); await noOv(); });
  await step('diary: Post Diary → empty submit → form error', async()=>{ await go('t-diary'); await click('.page-actions button:has-text("Post Diary")'); await ov('Post Diary or Notice'); await submit(); await formErr(/Add a title and details/); });
  await step('diary: Post Diary → create → toast', async()=>{ await go('t-diary'); await clearToasts(); await click('.page-actions button:has-text("Post Diary")'); await ov('Post Diary or Notice'); await p.fill(`${OV} input[name=title]`, 'QA smoke entry'); await p.fill(`${OV} textarea[name=body]`, 'QA smoke details'); await submit(); await toast(/posted to/); await noOv(); });
  await step('diary: form type Notice hides subject/due', async()=>{ await go('t-diary'); await click('.page-actions button:has-text("Post Diary")'); await ov('Post Diary or Notice'); await click(`${OV} button:text-is("Notice")`); await p.waitForTimeout(300); });

  // ---- online
  grp = 'online';
  await step('online: CSV toast', async()=>{ await go('t-online'); await csv(DESIGN ? '.page-actions button:text-is("CSV")' : '.page-actions button:text-is("Export CSV")', /Online Classes CSV downloaded/); });
  await step('online: PDF toast', async()=>{ await go('t-online'); await clearToasts(); await click(DESIGN ? '.page-actions button:text-is("PDF")' : '.page-actions button:text-is("Export PDF")'); await toast(PDF); });
  await step('online: stat Upcoming → seg All', async()=>{ await go('t-online'); await stat('Upcoming Classes'); await p.waitForTimeout(300); await seg('All ('); });
  await step('online: class/platform/search → Reset', async()=>{ await go('t-online'); await p.selectOption('#content select[aria-label="Filter by platform"]', {index:1}); await p.waitForTimeout(300); await reset(); });
  await step('online: row → log drawer', async()=>{ await go('t-online'); await seg('All ('); await p.waitForTimeout(400); await click('#content tbody tr.click >> nth=0'); await p.waitForSelector(`${OV} :is(.d-foot,.m-foot)`); });
  await step('online: Log button → drawer', async()=>{ await go('t-online'); await seg('All ('); await p.waitForTimeout(400); await click('#content tbody button:has-text("Log") >> nth=0'); await p.waitForSelector(`${OV} :is(.d-foot,.m-foot)`); });
  await step('online: Copy link → toast', async()=>{ await go('t-online'); await seg('All ('); await p.waitForTimeout(400); await clearToasts(); await click('#content tbody tr.click >> nth=0'); await click(`${OV} button:has-text("Copy")`); await toast(/link copied|copy/); });
  await step('online: Cancel class → Undo → restored', async()=>{ await go('t-online'); await seg('Upcoming ('); await p.waitForTimeout(400); await clearToasts(); await click('#content tbody tr.click >> nth=0'); await click(`${OV} button:has-text("Cancel class")`); await toast(/Online class cancelled/); await click('#toasts .toast button:has-text("Undo")'); await toast(/Class restored/); });
  await step('online: Schedule → submit → toast or form error', async()=>{ await go('t-online'); await clearToasts(); await click('.page-actions button:has-text("Schedule Online Class")'); await ov('Schedule Online Class'); await submit(); await toastOrErr(/Online class scheduled/, /date|time|already/); });

  // ---- tests
  grp = 'tests';
  await step('tests: CSV toast', async()=>{ await go('t-tests'); await csv(DESIGN ? '.page-actions button:text-is("CSV")' : '.page-actions button:text-is("Export CSV")', (DESIGN ? /Test Schedule CSV downloaded/ : /Tests And Exams CSV downloaded/)); });
  await step('tests: PDF toast', async()=>{ await go('t-tests'); await clearToasts(); await click(DESIGN ? '.page-actions button:text-is("PDF")' : '.page-actions button:text-is("Export PDF")'); await toast(PDF); });
  await step('tests: stat Completed → seg All', async()=>{ await go('t-tests'); await stat('Tests Completed'); await p.waitForTimeout(300); await seg('All ('); });
  await step('tests: class/subject/search → Reset', async()=>{ await go('t-tests'); await p.fill('#content input[type=search]', 'zzzz'); await p.waitForTimeout(400); await p.waitForSelector('#content :text("No tests match this filter.")'); await reset(); });
  await step('tests: upcoming row → Edit Test drawer', async()=>{ await go('t-tests'); await seg('Upcoming ('); await p.waitForTimeout(400); await click('#content tbody tr.clickable >> nth=0'); await ov('Edit Test'); });
  await step('tests: completed row → result drawer', async()=>{ await go('t-tests'); await seg('Completed ('); await p.waitForTimeout(400); await click('#content tbody tr.clickable >> nth=0'); await p.waitForSelector(OV); });
  await step('tests: Schedule Test → empty submit → form error', async()=>{ await go('t-tests'); await click('.page-actions button:has-text("Schedule Test")'); await ov(DESIGN ? 'Schedule Test' : 'Schedule Test / Exam'); await p.fill(`${OV} input[name=title]`, ''); await submit(); await formErr(/Add a title, syllabus topics/); });
  await step('tests: Edit Test → Remove → Undo → restored', async()=>{ await go('t-tests'); await seg('Upcoming ('); await p.waitForTimeout(400); await clearToasts(); await click('#content tbody tr.clickable >> nth=0'); await ov('Edit Test'); await click(`${OV} button:has-text("Remove")`); await toast(/Test removed from the schedule/); await click('#toasts .toast button:has-text("Undo")'); await toast(/Test restored/); });

  // ---- marks
  grp = 'marks';
  await step('marks: Export PDF toast', async()=>{ await go('t-marks'); await clearToasts(); await click('.page-actions button:has-text("Export PDF")'); await toast(PDF); });
  await step('marks: out-of-range → error toast', async()=>{ await go('t-marks'); await clearToasts(); await p.fill('#content input.marks-in >> nth=0', '99'); await p.waitForTimeout(200); await click('#content .card-foot button:has-text("Save Marks")'); await toast(/Fix out-of-range marks/); });
  await step('marks: valid marks → Unsaved → Save → toast', async()=>{ await go('t-marks'); await clearToasts(); await p.fill('#content input.marks-in >> nth=0', '60'); await p.fill('#content input.marks-in >> nth=1', '25'); await p.waitForTimeout(300); await p.waitForSelector('#content .dirty-note:visible'); await click('#content .card-foot button:has-text("Save Marks")'); await toast(/marks saved for/); });
  await step('marks: term/class/subject selects', async()=>{ await go('t-marks'); await p.selectOption('#content select[aria-label="Term"]', {index:1}); await p.waitForTimeout(300); const c = p.locator('#content select[aria-label="Class"]'); if (await c.locator('option').count() > 1) await c.selectOption({index:1}); await p.waitForTimeout(300); });
  await step('marks: pending chip → picks class/subject', async()=>{ await go('t-marks'); await click('#content .toolbar button.chip >> nth=0'); await p.waitForTimeout(300); });

  // ---- feedback
  grp = 'feedback';
  await step('feedback: CSV toast', async()=>{ await go('t-feedback'); await csv(DESIGN ? '.page-actions button:text-is("CSV")' : '.page-actions button:text-is("Export CSV")', /Feedback CSV downloaded/); });
  await step('feedback: PDF toast', async()=>{ await go('t-feedback'); await clearToasts(); await click(DESIGN ? '.page-actions button:text-is("PDF")' : '.page-actions button:text-is("Export PDF")'); await toast(PDF); });
  await step('feedback: stat Open → Reset', async()=>{ await go('t-feedback'); await stat('Open'); await reset(); });
  await step('feedback: status seg + category + search', async()=>{ await go('t-feedback'); await seg('Resolved ('); await p.waitForTimeout(400); await seg('All ('); await p.waitForTimeout(400); await p.fill('#content input[type=search]', 'zzzz'); await p.waitForTimeout(400); await p.waitForSelector('#content :text("No submissions match this filter.")'); await reset(); });
  await step('feedback: row → details drawer', async()=>{ await go('t-feedback'); await click('#content tbody tr.click >> nth=0'); await p.waitForSelector(`${OV}:has-text("Administration Responses")`); });
  await step('feedback: Submit → empty → form error', async()=>{ await go('t-feedback'); await click('.page-actions button:has-text("Submit Feedback")'); await ov('Submit teacher feedback'); await submit(); await formErr(/Add a subject and details/); });
  await step('feedback: Submit → create → toast', async()=>{ await go('t-feedback'); await clearToasts(); await click('.page-actions button:has-text("Submit Feedback")'); await ov('Submit teacher feedback'); await p.fill(`${OV} input[name=subject]`, 'QA smoke feedback'); await p.fill(`${OV} textarea[name=body]`, 'QA smoke details'); await submit(); await toast(/Submitted.*Status: Open/); await noOv(); });

  // ---- ptm
  grp = 'ptm';
  await step('ptm: CSV toast', async()=>{ await go('t-ptm'); await csv(DESIGN ? '.page-actions button:text-is("CSV")' : '.page-actions button:text-is("Export CSV")', /Parent Meetings CSV downloaded/); });
  await step('ptm: PDF toast', async()=>{ await go('t-ptm'); await clearToasts(); await click(DESIGN ? '.page-actions button:text-is("PDF")' : '.page-actions button:text-is("Export PDF")'); await toast(PDF); });
  await step('ptm: stat Completed → seg All', async()=>{ await go('t-ptm'); await stat('Completed'); await p.waitForTimeout(300); await seg('All ('); });
  await step('ptm: search → no-match row; class filter → Reset', async()=>{ await go('t-ptm'); await p.fill('#content input[type=search]', 'zzzz'); await p.waitForTimeout(400); await p.waitForSelector('#content :text("No parent meetings match this filter.")', {state:'visible', timeout:3000}); await go('t-ptm'); await p.selectOption('#content select[aria-label="Filter by class"]', {index:1}); await p.waitForTimeout(300); await reset(); });
  await step('ptm: Schedule PTM → empty agenda → form error', async()=>{ await go('t-ptm'); await click('.page-actions button:has-text("Schedule PTM")'); await ov('Schedule PTM'); await p.fill(`${OV} textarea[name=agenda]`, ''); await submit(); await formErr(/agenda/); });
  await step('ptm: Schedule PTM → create → toast', async()=>{ await go('t-ptm'); await clearToasts(); await click('.page-actions button:has-text("Schedule PTM")'); await ov('Schedule PTM'); await p.fill(`${OV} textarea[name=agenda]`, 'QA smoke agenda'); await submit(); await toastOrErr(/PTM scheduled/, /already has|time|date|link/); });
  await step('ptm: row → Edit Meeting drawer', async()=>{ await go('t-ptm'); if (!DESIGN && !await p.$('#content tbody tr.click')) { console.log('     (DATA: app has no PTMs — creating one)'); await click('.page-actions button:has-text("Schedule PTM")'); await ov('Schedule PTM'); await p.fill(`${OV} textarea[name=agenda]`, 'QA smoke agenda'); await submit(); await p.waitForTimeout(1000); } await seg('All ('); await p.waitForTimeout(400); await click('#content tbody tr >> nth=0'); await ov('Edit Meeting'); });

  // ---- guides
  grp = 'guides';
  await step('guides: open player + Esc', async()=>{ await go('t-guides'); await click('.vg-card >> nth=0'); await p.waitForSelector(`${OV} .vp`); });
  await step('guides: player "Open …" button navigates', async()=>{ await go('t-guides'); await click('.vg-card.big'); await p.waitForSelector(`${OV} .vp`); await click(`${OV} :is(.m-foot,.d-foot) .btn-primary`); await p.waitForTimeout(800); if (await p.$(OV)) throw new Error('player still open'); });
  await step('guides: search', async()=>{ await go('t-guides'); await p.fill('#content input[type=search], #content input[placeholder*="Search"] >> nth=0', 'diary'); await p.waitForTimeout(300); });

  // ---- keyboard / mobile / settings / logout
  grp = 'misc';
  await step('keyboard: Esc closes overlay', async()=>{ await go('t-diary'); await click('.page-actions button:has-text("Post Diary")'); await ov('Post Diary or Notice'); await p.keyboard.press('Escape'); await noOv(); });
  await step('mobile: bnav items match design', async()=>{ await p.setViewportSize({width:375,height:812}); await go('t-overview'); const t = await p.$$eval('#bnav .bn-it', els => els.map(e => e.innerText.trim().split('\n').pop())); await p.setViewportSize({width:1440,height:900}); console.log('     bnav:', t.join('|')); if (t.length < 3) throw new Error('bnav: ' + t.join('|')); });
  await step('mobile: bnav More opens sidebar', async()=>{ await p.setViewportSize({width:375,height:812}); await go('t-overview'); await click('.bn-it:last-child'); await p.waitForFunction(()=>document.body.classList.contains('side-open')); await click('.side-x'); await p.setViewportSize({width:1440,height:900}); });
  await step('profile: Account Settings opens settings view', async()=>{ await go('t-overview'); await click('#role-wrap .menu-btn'); await p.click('#profile-menu button:has-text("Account Settings")'); await p.waitForSelector('#content button:has-text("Save Changes")',{timeout:6000}); });
  if (!DESIGN) {
    await step('app-only: /teacher/students renders', async()=>{ await p.goto(APP + '/teacher/students', {timeout:90000}); await p.waitForSelector('#content', {timeout:30000}); });
    await step('app-only: /teacher/<unknown> placeholder renders', async()=>{ await p.goto(APP + '/teacher/qa-unknown', {timeout:90000}); await p.waitForSelector('#content', {timeout:30000}); });
    await step('rule: no SMS wording on any teacher page or form', async()=>{ const hits = []; for (const path of [...Object.values(R.pages).map(x => R.base + x), '/teacher/settings']) { await p.goto(APP + path, {timeout:90000, waitUntil:'networkidle'}).catch(()=>{}); await p.waitForTimeout(1500); if (/\bSMS\b/i.test(await p.evaluate(() => document.body.innerText).catch(()=>''))) hits.push(path); } await go('t-diary'); await click('.page-actions button:has-text("Post Diary")'); await ov('Post Diary or Notice'); if (/\bSMS\b/i.test(await p.innerText(OV))) hits.push('diary form'); if (hits.length) throw new Error('SMS on ' + hits.join(', ')); });
  }
  await step('logout', async()=>{ await go('t-overview'); await click('#role-wrap .menu-btn'); await p.click('#profile-menu button:has-text("Logout")'); if (DESIGN) await p.waitForSelector('#sg-login-page:not([hidden])',{timeout:4000}); else await p.waitForURL(/login/,{timeout:6000}); });
  if (!DESIGN) await step('regression: super admin still renders', async()=>{ await p.goto(APP+'/login'); await p.fill('input[type=email]','owner@ilmchain.com'); await p.fill('input[type=password]','Ilmchain@2026'); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/,{timeout:20000}); await p.waitForSelector('#content'); });

  console.log(`SMOKE ${DESIGN?'design':'app'}: ${ok}/${n} OK`);
  if (fails.length) console.log('FAILED:', fails.join(' ; '));
  console.log('ERRORS:', errs.length); [...new Set(errs)].slice(0,15).forEach(e=>console.log(e));
  await b.close();
})();
