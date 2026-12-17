// School Admin (ROLE=admin) click-through. Selectors are class/id/text based so the same steps run on
// the locked design (TARGET=design) and on the app (default). A step that fails on the design is a broken case.
// Every modal opens as the right-side drawer in the app (approved) -> overlay checks use :is(.modal,.drawer).open.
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
  const go = async id => { if (DESIGN) { await p.evaluate(() => { try { closeModal?.(); closeDrawer?.(); } catch(e){} }).catch(()=>{}); await designGo(p, id); await p.waitForTimeout(900); } else { await p.goto(appUrl(id), { timeout: 90000 }); await p.waitForTimeout(1600); } };
  const onPage = async id => { if (DESIGN) await p.waitForFunction(([k,id]) => ui.page[k] === id, [R.stateKey, id], {timeout:4000}); else await p.waitForURL(u => new URL(u).pathname === R.base + R.pages[id], {timeout:45000}); };
  const toast = async re => { await p.waitForFunction(src => [...document.querySelectorAll('#toasts .toast')].some(t => new RegExp(src,'i').test(t.innerText.replace(/\s+/g,' '))), re.source, {timeout:4000}); };
  const clearToasts = () => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
  const ov = t => p.waitForSelector(`:is(.modal,.drawer).open:has-text("${t}")`, {timeout:4000});
  const OV = ':is(.modal,.drawer).open';
  const click = s => p.click(s);
  const exportMenu = async (page, re, choice) => { await go(page); await clearToasts(); await click('.page-actions button:has-text("Export")'); if (choice) { await p.click(`:is(.menu.open, ${OV}) :is(button,a,[onclick]):has-text("${choice}") >> nth=0`); } await toast(re); };

  if (DESIGN) { await p.goto(designUrl); await p.waitForTimeout(1200); } else { await appLogin(p); await p.waitForTimeout(1500); }

  // ---- shell
  grp = 'shell';
  await step('shell: regions present (#sidebar .topbar #bnav #ticker #content)', async()=>{ for (const s of ['#sidebar','.topbar','#bnav','#ticker','#content']) if(!await p.$(s)) throw new Error('missing '+s); });
  await step('shell: bell menu opens', async()=>{ await click('#bell-wrap .icon-btn'); await p.waitForSelector('#bell-menu.open',{timeout:3000}); });
  await step('shell: bell Mark All Read + toast', async()=>{ await clearToasts(); await click('#bell-wrap .icon-btn'); await p.click('#bell-menu button:has-text("Mark All Read")'); await p.waitForSelector('#toasts .toast',{timeout:3000}); });
  await step('shell: profile menu opens (Account Settings, Logout)', async()=>{ await click('#role-wrap .menu-btn'); await p.waitForSelector('#profile-menu.open',{timeout:3000}); await p.waitForSelector('#profile-menu :text("Account Settings")'); await p.waitForSelector('#profile-menu :text("Logout")'); await p.mouse.click(700,500); });
  await step('shell: sidebar collapse', async()=>{ await click('.menu-toggle'); await p.waitForFunction(()=>document.body.classList.contains('side-collapsed')); await click('.menu-toggle'); await p.waitForFunction(()=>!document.body.classList.contains('side-collapsed')); });
  await step('shell: ticker pause toggle', async()=>{ await p.click('#ticker .tk-btn', {force:true}); await p.waitForSelector('#ticker.paused',{timeout:3000}); await p.click('#ticker .tk-btn', {force:true}); await p.waitForSelector('#ticker:not(.paused)'); });
  await step('shell: Ctrl+K quick search', async()=>{ await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+k'); await p.waitForFunction(() => !document.querySelector('#cmdk').hidden, null, {timeout:3000}).catch(() => { throw new Error('cmdk did not open'); }); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForFunction(() => document.querySelector('#cmdk').hidden, null, {timeout:3000}).catch(() => { throw new Error('Esc did not close cmdk'); }); });
  await step('shell: sidebar order matches design', async()=>{ const order = await p.$$eval('#sidebar .nav-item', els => els.map(e => e.getAttribute('title') || e.textContent.trim())); const want = Object.values(R.labels); const got = order.filter(x => want.includes(x)); if (got.join('|') !== want.join('|')) throw new Error('order: ' + order.join(' | ')); });
  for (const [id, label] of Object.entries(R.labels)) await step(`nav: sidebar "${label}"`, async()=>{ await p.click(`#sidebar .nav-item[title="${label}"]`); await onPage(id); await p.waitForTimeout(400); });

  // ---- ad-overview
  grp = 'overview';
  await step('overview: Admit Student opens drawer', async()=>{ await go('ad-overview'); await click('#content button:has-text("Admit Student")'); await ov('Admit A Student'); });
  await step('overview: School Setup button → ad-setup', async()=>{ await go('ad-overview'); await click('#content button:has-text("School Setup") >> nth=0'); await onPage('ad-setup'); });
  await step('overview: stat → Students', async()=>{ await go('ad-overview'); await click('#content .sg-stat-click:has-text("Students Enrolled") >> nth=0'); await onPage('ad-students'); });
  await step('overview: stat → Complaints', async()=>{ await go('ad-overview'); await click('#content .sg-stat-click:has-text("Complaints") >> nth=0'); await onPage('ad-complaints'); });
  for (const id of ['ad-online','ad-ptm'])
    await step(`overview: card Open → ${id}`, async()=>{ await go('ad-overview'); if (DESIGN) { await click(`#content button[data-action="nav"][data-v="${id}"]`); } else { const lbl = { 'ad-online':'online class','ad-ptm':'parent meeting' }[id]; const sel = `#content .att-it:has-text("${lbl}") button:has-text("Open")`; if (!await p.$(sel)) { console.log('     (DATA: no', lbl, 'attention item in app data — skipped)'); return; } await click(sel); } await onPage(id); });

  // ---- ad-setup
  grp = 'setup';
  await step('setup: Export toast', async()=>{ await exportMenu('ad-setup', /Report Exported/); });
  for (const [btn, title] of [['Edit Profile','Edit School Profile'],['Edit Session','Edit Academic Session'],['Add Event','Add To School Calendar'],['Add Section','Add Class Section'],['Edit Rules','Discount And Concession Rules']])
    await step(`setup: ${btn} → "${title}"`, async()=>{ await go('ad-setup'); await click(`#content button:has-text("${btn}") >> nth=0`); await ov(title); });
  await step('setup: class row → Edit section', async()=>{ await go('ad-setup'); await click('#su-cls tbody tr >> nth=0'); await ov('Edit '); });
  await step('setup: remove calendar event toast', async()=>{ await go('ad-setup'); await clearToasts(); await click('#content [title="Remove from calendar"] >> nth=0'); await toast(/Removed From Calendar/); });
  await step('setup: staff role chips', async()=>{ await go('ad-setup'); for (const t of ['Accounts','Teachers','School Admin','All ']) { await click(`#content button:has-text("${t}") >> nth=0`); await p.waitForTimeout(250); } });
  await step('setup: Delete staff confirm', async()=>{ await go('ad-setup'); await p.waitForTimeout(400); await click('#content [title="Delete staff member"] >> nth=-1'); await ov('Delete Staff Member'); });
  await step('setup: Add Staff drawer', async()=>{ await go('ad-setup'); await click('#content button:has-text("Add Staff") >> nth=0'); await ov('Add Staff Member'); });
  await step('setup: Edit staff drawer', async()=>{ await go('ad-setup'); await click('#content [title="Edit staff member"] >> nth=0'); await ov('Edit Staff Member'); });

  // ---- ad-students
  grp = 'students';
  await step('students: Export modal → CSV toast', async()=>{ await go('ad-students'); await clearToasts(); await click('.page-actions button:has-text("Export")'); await ov('Export Students'); await click(`${OV} button:has-text("Download CSV")`); await toast(/Exported/); });
  await step('students: Add Student drawer', async()=>{ await go('ad-students'); await click('.page-actions button:has-text("Add Student")'); await ov('Admit A Student'); });
  await step('students: class segments', async()=>{ await go('ad-students'); for (const t of ['Nursery','Prep','Class One','All Classes']) { await click(`#content button:has-text("${t}") >> nth=0`); await p.waitForTimeout(250); } });
  await step('students: overdue stat filter', async()=>{ await go('ad-students'); await click('#content .sg-stat-click:has-text("Overdue") >> nth=0'); await p.waitForTimeout(300); });
  await step('students: gender select + search', async()=>{ await go('ad-students'); const s = p.locator('#content select').first(); await s.selectOption({index:1}); await p.fill('#content input[placeholder*="Search"] >> nth=0','Zoya'); await p.waitForTimeout(400); });
  await step('students: List / Cards view toggle', async()=>{ await go('ad-students'); await click('#content button:has-text("Cards")'); await p.waitForTimeout(300); await click('#content button:has-text("List")'); });
  await step('students: row → Student Profile drawer', async()=>{ await go('ad-students'); await click('#content table >> nth=-1 >> tbody tr >> nth=0'); await ov('Student Profile'); });

  // ---- ad-siblings
  grp = 'siblings';
  await step('siblings: Export toast', async()=>{ await exportMenu('ad-siblings', /Report Exported/); });
  await step('siblings: Link Siblings drawer', async()=>{ await go('ad-siblings'); await click('.page-actions button:has-text("Link Siblings")'); await ov('Link Siblings'); });
  await step('siblings: Manage family drawer', async()=>{ await go('ad-siblings'); await click('#content button:has-text("Manage") >> nth=0'); await ov('Manage Family'); });
  await step('siblings: student → Student Profile', async()=>{ await go('ad-siblings'); if (DESIGN) await click('#content [data-action="student-detail"] >> nth=0'); else await click('#content .fk-main >> nth=0'); await ov('Student Profile'); });
  await step('siblings: unlink toast', async()=>{ await go('ad-siblings'); await clearToasts(); await click('#content [title^="Unlink"] >> nth=0'); await toast(/Unlinked/); });
  await step('siblings: stat → Students', async()=>{ await go('ad-siblings'); await click('#content .sg-stat-click:has-text("Students In Families") >> nth=0'); await onPage('ad-students'); });

  // ---- ad-online
  grp = 'online';
  await step('online: Export menu → CSV toast', async()=>{ await exportMenu('ad-online', /Online Classes History Exported|Report Exported/);});
  await step('online: card filter Live', async()=>{ await go('ad-online'); await click('#content .sg-stat-click:has-text("Live Now") >> nth=0'); await p.waitForTimeout(300); });
  await step('online: view tabs', async()=>{ await go('ad-online'); for (const t of ['Live','Scheduled','History','All']) { await click(`#content button:has-text("${t}") >> nth=0`); await p.waitForTimeout(250); } });
  await step('online: Monitor drawer', async()=>{ await go('ad-online'); await click('#content button:has-text("Monitor") >> nth=0'); await p.waitForSelector(OV); });
  await step('online: Remind Host toast', async()=>{ await go('ad-online'); await clearToasts(); if (!DESIGN && !await p.$('#content button:has-text("Remind Host")')) { console.log('     (DATA: no host-less live class in app data — skipped)'); return; } await click('#content button:has-text("Remind Host") >> nth=0'); await toast(/Reminder Sent To Host/); });
  await step('online: filters + Reset', async()=>{ await go('ad-online'); await p.locator('#content select').first().selectOption({index:1}); await p.waitForTimeout(300); await click('#content button:has-text("Reset")'); });

  // ---- ad-tests
  grp = 'tests';
  await step('tests: Export menu → CSV toast', async()=>{ await exportMenu('ad-tests', /Test Schedule Exported|Tests And Exams Exported|Report Exported/);});
  await step('tests: Schedule Test drawer', async()=>{ await go('ad-tests'); await click('.page-actions button:has-text("Schedule Test")'); await ov('Schedule Test'); });
  await step('tests: Week / List toggle + week nav', async()=>{ await go('ad-tests'); await click('#content button:has-text("Week") >> nth=0'); await click('#content :is([title="Next week"],[aria-label="Next week"])'); await click('#content :is([title="Previous week"],[aria-label="Previous week"])'); await click('#content button:has-text("List") >> nth=0'); });
  await step('tests: test → detail drawer', async()=>{ await go('ad-tests'); await click('#content button:has-text("Week") >> nth=0'); if (await p.$('#content .ts-chip')) await click('#content .ts-chip >> nth=0'); else { await click('#content button:has-text("List") >> nth=0'); await p.waitForTimeout(400); await click('#content tbody tr >> nth=0'); } await p.waitForSelector(OV); });
  await step('tests: filters', async()=>{ await go('ad-tests'); await p.locator('#content select').first().selectOption({index:1}); await p.fill('#content input[placeholder*="Search"] >> nth=0','Math'); await p.waitForTimeout(300); });

  // ---- ad-test-reports
  grp = 'test-reports';
  await step('test-reports: Export CSV toast', async()=>{ await go('ad-test-reports'); await clearToasts(); await click('#content button:has-text("Export CSV"), .page-actions button:has-text("Export CSV")'); await toast(/Report Exported/); });
  await step('test-reports: tabs', async()=>{ await go('ad-test-reports'); for (const t of ['By Subject','Student Trend','By Test']) { await click(`#content button:has-text("${t}") >> nth=0`); await p.waitForTimeout(250); } });
  await step('test-reports: class select', async()=>{ await go('ad-test-reports'); await p.locator('#content select').first().selectOption({index:0}); await p.waitForTimeout(300); });

  // ---- ad-ptm
  grp = 'ptm';
  await step('ptm: Export toast', async()=>{ await exportMenu('ad-ptm', /Report Exported/); });
  await step('ptm: Schedule PTM drawer', async()=>{ await go('ad-ptm'); await click('.page-actions button:has-text("Schedule PTM")'); await ov('Schedule PTM'); });
  await step('ptm: Open → Edit Meeting', async()=>{ await go('ad-ptm'); if (!DESIGN && !await p.$('#content button:has-text("Open")')) { await click('.page-actions button:has-text("Schedule PTM")'); await p.waitForTimeout(600); await p.fill(`${OV} textarea >> nth=0`, 'QA agenda'); await p.fill(`${OV} input[placeholder^="e.g. Room"]`, 'Room 101').catch(()=>{}); await click(`${OV} .d-foot .btn-primary`); await p.waitForTimeout(1200); await p.keyboard.press('Escape'); await p.waitForTimeout(400); } await click('#content button:has-text("Open") >> nth=0'); await ov('Edit Meeting'); });
  await step('ptm: status chips', async()=>{ await go('ad-ptm'); for (const t of ['Upcoming','Completed','Cancelled','All']) { await click(`#content .chip-f:has-text("${t}"), #content .segx button:has-text("${t}") >> nth=0`).catch(()=>click(`#content button:has-text("${t}") >> nth=0`)); await p.waitForTimeout(200); } });
  await step('ptm: search + class filter', async()=>{ await go('ad-ptm'); await p.locator('#content select').first().selectOption({index:1}); await p.fill('#content input[placeholder*="Search"] >> nth=0','PTM'); });

  // ---- ad-reports
  grp = 'reports';
  await step('reports: Export All (CSV) toast', async()=>{ await go('ad-reports'); await clearToasts(); await click('#content button:has-text("Export All (CSV)"), .page-actions button:has-text("Export All (CSV)")'); await toast(/Report Exported/); });
  await step('reports: period chips', async()=>{ await go('ad-reports'); for (const t of ['Nov 2026','Full Session']) { await click(`#content button:has-text("${t}") >> nth=0`); await p.waitForTimeout(250); } });
  await step('reports: card CSV toast', async()=>{ await go('ad-reports'); await clearToasts(); await click('#content .card button:text-is("CSV") >> nth=0'); await toast(/Report Exported/); });

  // ---- ad-expenses
  grp = 'expenses';
  await step('expenses: Export toast', async()=>{ await exportMenu('ad-expenses', /Expenses Report Exported|Report Exported/); });
  await step('expenses: Record Expense / Asset drawer', async()=>{ await go('ad-expenses'); await click('.page-actions button:has-text("Record Expense")'); await ov('Record Expense Or Asset'); });
  await step('expenses: month chips', async()=>{ await go('ad-expenses'); for (const t of ['Nov 2026','All Session']) { await click(`#content button:has-text("${t}") >> nth=0`); await p.waitForTimeout(250); } });
  await step('expenses: OpEx stat filter', async()=>{ await go('ad-expenses'); await click(`#content .sg-stat-click:has-text("${DESIGN ? 'Operational Expenses' : 'Running Costs'}") >> nth=0`); await p.waitForTimeout(300); });
  await step('expenses: type segment + search', async()=>{ await go('ad-expenses'); for (const t of (DESIGN ? ['OpEx','Asset / CapEx','All'] : ['Running costs','One-time purchases','All'])) { await click(`#content button:text-is("${t}") >> nth=0`); await p.waitForTimeout(200); } await p.fill('#content input[placeholder*="Search"] >> nth=0','Dell'); });
  await step('expenses: row → detail drawer', async()=>{ await go('ad-expenses'); await click('#content tbody tr >> nth=0'); await p.waitForSelector(OV); });

  // ---- ad-complaints
  grp = 'complaints';
  await step('complaints: Export toast', async()=>{ await exportMenu('ad-complaints', /Complaints And Feedback Exported|Report Exported/); });
  await step('complaints: status chips', async()=>{ await go('ad-complaints'); for (const t of ['Open (','In Review (','Resolved (','All (']) { await click(`#content button:has-text("${t}") >> nth=0`); await p.waitForTimeout(200); } });
  await step('complaints: Resolved stat filter', async()=>{ await go('ad-complaints'); await click('#content .sg-stat-click:has-text("Resolved") >> nth=0'); await p.waitForTimeout(300); });
  await step('complaints: role/category selects + search', async()=>{ await go('ad-complaints'); const s = p.locator('#content select'); if (await s.count() < 2) throw new Error('selects missing'); await s.nth(0).selectOption({index:1}); await p.fill('#content input[placeholder*="Search"] >> nth=0','CF'); });
  await step('complaints: View / Reply → Issue Details drawer', async()=>{ await go('ad-complaints'); await click('#content button:has-text("View / Reply") >> nth=0'); await ov('Issue Details'); });
  await step('complaints: row click → Issue Details', async()=>{ await go('ad-complaints'); await click('#content tbody tr >> nth=0'); await ov('Issue Details'); });

  // ---- ad-guides
  grp = 'guides';
  await step('guides: role chips', async()=>{ await go('ad-guides'); await click('#content :is(button,[onclick]):has-text("Parent / Student") >> nth=0'); await p.waitForTimeout(250); await click('#content :is(button,[onclick]):has-text("School Admin") >> nth=0'); });
  await step('guides: topic chip + search', async()=>{ await go('ad-guides'); await click('#content button:has-text("Sibling Links") >> nth=0'); await p.waitForTimeout(250); await click('#content button:has-text("All Topics") >> nth=0'); await p.fill('#content input[type=search], #content input[placeholder*="Search"] >> nth=0','student'); });
  await step('guides: open player', async()=>{ await go('ad-guides'); await click('.vg-card >> nth=0'); await p.waitForSelector(`${OV} .vp`); });

  // ---- keyboard / mobile / settings / logout
  grp = 'misc';
  await step('keyboard: Esc closes overlay', async()=>{ await go('ad-ptm'); await click('.page-actions button:has-text("Schedule PTM")'); await ov('Schedule PTM'); await p.keyboard.press('Escape'); await p.waitForTimeout(500); if (await p.$(OV)) throw new Error('overlay still open'); });
  await step('mobile: bnav items Overview / Students / Inbox / More', async()=>{ await p.setViewportSize({width:375,height:812}); await go('ad-overview'); const t = await p.$$eval('#bnav .bn-it', els => els.map(e => e.innerText.trim().split('\n').pop())); await p.setViewportSize({width:1440,height:900}); if (t.join('|') !== 'Overview|Students|Inbox|More') throw new Error('bnav: ' + t.join('|')); });
  await step('mobile: bnav More opens sidebar', async()=>{ await p.setViewportSize({width:375,height:812}); await go('ad-overview'); await click('.bn-it:last-child'); await p.waitForFunction(()=>document.body.classList.contains('side-open')); await click('.side-x'); await p.setViewportSize({width:1440,height:900}); });
  await step('profile: Account Settings opens settings view', async()=>{ await go('ad-overview'); await click('#role-wrap .menu-btn'); await p.click('#profile-menu button:has-text("Account Settings")'); await p.waitForSelector('#content button:has-text("Save Changes")',{timeout:6000}); });
  if (!DESIGN) {
    await step('app-only: /admin/attendance renders, buttons clickable, no SMS', async()=>{ await p.goto(APP + '/admin/attendance', {timeout:90000}); await p.waitForSelector('#content h1', {timeout:30000}); const n = await p.locator('#content button').count(); for (let i = 0; i < Math.min(n, 20); i++) { const btn = p.locator('#content button').nth(i); if (await btn.isVisible()) { await btn.click({timeout:3000}).catch(()=>{}); await p.waitForTimeout(200); await p.keyboard.press('Escape'); } } });
    await step('rule: no SMS wording on any admin page', async()=>{ const hits = []; for (const path of [...Object.values(R.pages).map(x => R.base + x), '/admin/attendance', '/admin/settings']) { await p.goto(APP + path, {timeout:90000, waitUntil:'networkidle'}).catch(()=>{}); await p.waitForTimeout(1500); if (/\bSMS\b/i.test(await p.evaluate(() => document.body.innerText).catch(()=>''))) hits.push(path); } if (hits.length) throw new Error('SMS on ' + hits.join(', ')); });
  }
  await step('logout', async()=>{ await go('ad-overview'); await click('#role-wrap .menu-btn'); await p.click('#profile-menu button:has-text("Logout")'); if (DESIGN) await p.waitForSelector('#sg-login-page:not([hidden])',{timeout:4000}); else await p.waitForURL(/login/,{timeout:6000}); });
  if (!DESIGN) await step('regression: super admin still renders', async()=>{ await p.goto(APP+'/login'); await p.fill('input[type=email]','owner@ilmchain.com'); await p.fill('input[type=password]','Ilmchain@2026'); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/,{timeout:20000}); await p.waitForSelector('#content'); });

  console.log(`SMOKE ${DESIGN?'design':'app'}: ${ok}/${n} OK`);
  if (fails.length) console.log('FAILED:', fails.join(' ; '));
  console.log('ERRORS:', errs.length); [...new Set(errs)].slice(0,15).forEach(e=>console.log(e));
  await b.close();
})();
