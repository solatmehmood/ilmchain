// Executive Principal (ROLE=group) click-through. Selectors are class/id/text based so the same steps run on
// the locked design (TARGET=design) and on the app (default). A step that fails on the design is a broken case.
const { PW, R, APP, designUrl, designGo, appLogin, appUrl } = require('./roles.cjs');
const { chromium } = require(PW);
const DESIGN = process.env.TARGET === 'design';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await b.newContext({ viewport:{width:1440,height:900}, acceptDownloads: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(6000);
  const errs=[]; p.on('pageerror', e => errs.push('PAGEERR '+e.message)); p.on('console', m => { if(m.type()==='error') errs.push('CONSOLE '+m.text().slice(0,200)); });
  p.on('dialog', d => d.dismiss().catch(()=>{}));
  p.on('response', r => { if (r.status() >= 400) errs.push(`HTTP ${r.status()} ${r.request().method()} ${r.url()} (page ${p.url()})`); });
  let ok = 0, n = 0;
  const step = async (name, fn) => { n++; try { await fn(); ok++; console.log('OK  ', name); } catch(e){ console.log('FAIL', name, '—', e.message.split('\n')[0]); } finally { await p.keyboard.press('Escape').catch(()=>{}); await p.waitForTimeout(250); } };
  const go = async id => { if (DESIGN) { await p.evaluate(() => { closeModal?.(); closeDrawer?.(); ui.gpCampusOpen = false; ui.gpCampusSub = null; ui.gsQ = ''; ui.gsCampus = 'all'; ui.gsRole = 'all'; }).catch(()=>{}); await designGo(p, id); await p.waitForTimeout(900); } else { await p.goto(appUrl(id), { timeout: 90000 }); await p.waitForTimeout(1600); } };
  const onPage = async id => { if (DESIGN) await p.waitForFunction(([k,id]) => ui.page[k] === id, [R.stateKey, id], {timeout:4000}); else await p.waitForURL(u => new URL(u).pathname === R.base + R.pages[id], {timeout:45000}); };
  const toast = async re => { await p.waitForFunction(src => [...document.querySelectorAll('#toasts .toast')].some(t => new RegExp(src,'i').test(t.innerText.replace(/\s+/g,' '))), re.source, {timeout:4000}); };
  const clearToasts = () => p.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
  const modal = t => p.waitForSelector(`:is(.modal,.drawer).open:has-text("${t}")`, {timeout:4000});
  const drawer = t => p.waitForSelector(`.drawer.open:has-text("${t}")`, {timeout:4000});
  const explore = async () => { await go('gp-campus'); await p.click('#content button:has-text("Explore") >> nth=0'); await p.waitForSelector('#content :text("All Campuses")', {timeout:4000}); await p.waitForTimeout(500); };

  if (DESIGN) { await p.goto(designUrl); await p.waitForTimeout(1200); } else { await appLogin(p); await p.waitForTimeout(1500); }

  // ---- shell
  await step('shell: regions present (#sidebar .topbar #bnav #ticker #content)', async()=>{ for (const s of ['#sidebar','.topbar','#bnav','#ticker','#content']) if(!await p.$(s)) throw new Error('missing '+s); });
  await step('shell: bell menu opens', async()=>{ await p.click('#bell-wrap .icon-btn'); await p.waitForSelector('#bell-menu.open',{timeout:3000}); });
  await step('shell: bell notif Read lowers badge', async()=>{ await p.click('#bell-wrap .icon-btn'); const a = +(await p.textContent('#bell-wrap .dotc')); await p.click('#bell-menu .notif button >> nth=0'); await p.waitForFunction(a => +(document.querySelector('#bell-wrap .dotc')?.textContent||0) < a, a, {timeout:3000}); });
  await step('shell: bell Mark All Read + toast', async()=>{ await clearToasts(); await p.click('#bell-wrap .icon-btn'); await p.click('#bell-menu button:has-text("Mark All Read")'); await p.waitForSelector('#toasts .toast',{timeout:3000}); });
  await step('shell: profile menu opens (Account Settings, Logout)', async()=>{ await p.click('#role-wrap .menu-btn'); await p.waitForSelector('#profile-menu.open',{timeout:3000}); await p.waitForSelector('#profile-menu :text("Account Settings")'); await p.waitForSelector('#profile-menu :text("Logout")'); await p.mouse.click(700,500); });
  await step('shell: sidebar collapse', async()=>{ await p.click('.menu-toggle'); await p.waitForFunction(()=>document.body.classList.contains('side-collapsed')); await p.click('.menu-toggle'); await p.waitForFunction(()=>!document.body.classList.contains('side-collapsed')); });
  await step('shell: ticker pause toggle', async()=>{ await p.click('#ticker .tk-btn', {force:true}); await p.waitForSelector('#ticker.paused',{timeout:3000}); await p.click('#ticker .tk-btn', {force:true}); await p.waitForSelector('#ticker:not(.paused)'); });
  await step('shell: Ctrl+K quick search', async()=>{ await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Control+k'); await p.waitForFunction(() => !document.querySelector('#cmdk').hidden, null, {timeout:3000}).catch(() => { throw new Error('cmdk did not open'); }); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForFunction(() => document.querySelector('#cmdk').hidden, null, {timeout:3000}).catch(() => { throw new Error('Esc did not close cmdk'); }); });
  for (const [id, label] of Object.entries(R.labels)) await step(`nav: sidebar "${label}"`, async()=>{ await p.click(`#sidebar .nav-item:has-text("${label}")`); await onPage(id); await p.waitForTimeout(500); });

  // ---- gp-overview
  await step('overview: session select switches + toast', async()=>{ await go('gp-overview'); await clearToasts(); if (DESIGN) { const s = p.locator('#content select').first(); await s.selectOption(await s.evaluate(e => e.options[e.options.length-1].value)); } else { await p.click('button[aria-label="Switch academic session"]'); await p.click('.menu.open .menu-item >> nth=-1'); } await toast(/Academic session switched/); });
  await step('overview: Export modal + Download CSV toast', async()=>{ await go('gp-overview'); await clearToasts(); await p.click('.page-actions button:has-text("Export")'); await modal('Export Campus Data'); await p.click(':is(.modal,.drawer).open button:has-text("Download CSV")'); await toast(/Report exported/); });
  // App-only (user, 2026-12-11): New Announcement removed from Overview + Campuses — it lives on Announcements only.
  await step('overview: no New Announcement button (app-only removal)', async()=>{ await go('gp-overview'); if (await p.$('.page-actions button:has-text("New Announcement")')) throw new Error('New Announcement still on overview'); });
  await step('notices: New Announcement — empty title error', async()=>{ await go('gp-notices'); await clearToasts(); await p.click('.page-actions button:has-text("New Announcement")'); await modal('Broadcast New Announcement'); await p.click(':is(.modal,.drawer).open button:has-text("Publish Announcement")'); await toast(/Announcement title is required/); await p.keyboard.press('Escape'); });
  for (const [title, id] of [['Open Campus Selector','gp-campus'],['Open Staff Directory','gp-staff'],['Open Fees','gp-finance'],['Open Attendance','gp-ops']])
    await step(`overview: stat "${title}" → ${id}`, async()=>{ await go('gp-overview'); await p.click(`#content .sg-stat-click[title^="${title}"] >> nth=0`); await onPage(id); });
  await step('overview: Inspect → campus explore view', async()=>{ await go('gp-overview'); await p.click('#content button:has-text("Inspect") >> nth=0'); await onPage('gp-campus'); await p.waitForSelector('#content :text("All Campuses")'); });
  await step('overview: campus admin row → staff filtered', async()=>{ await go('gp-overview'); await p.click('#content .org-body button >> nth=0'); await onPage('gp-staff'); });

  // ---- gp-campus
  await step('campus: Export modal; no New Announcement button', async()=>{ await go('gp-campus'); await p.click('.page-actions button:has-text("Export")'); await modal('Export Campus Data'); await p.keyboard.press('Escape'); if (await p.$('.page-actions button:has-text("New Announcement")')) throw new Error('New Announcement still on campuses'); });
  await step('campus: performance filter + Reset', async()=>{ await go('gp-campus'); if (DESIGN) await p.click('#content .sg-stat-click[title*="attention"]'); else await p.selectOption('#content select[aria-label="Filter campus performance"]','attention'); await p.waitForSelector('#content button:has-text("Reset")',{timeout:3000}); await p.click('#content button:has-text("Reset")'); });
  await step('campus: search + selects filter', async()=>{ await go('gp-campus'); await p.fill('#content input[type=search], #content input[placeholder*="Search"]','Clifton'); await p.waitForTimeout(600); const sel = p.locator('#content select'); if (await sel.count() < 2) throw new Error('expected perf + status selects'); });
  await step('campus: Explore → explore view + campus switch select', async()=>{ await explore(); const s = p.locator('#content select').first(); const v = await s.evaluate(e => e.options[1].value); await s.selectOption(v); await p.waitForTimeout(500); });
  await step('campus: explore term select', async()=>{ await explore(); const s = p.locator('#content select').nth(1); const v = await s.evaluate(e => e.options[e.options.length-1].value); await s.selectOption(v); await p.waitForTimeout(400); });
  await step('campus: Edit Campus Info — required error', async()=>{ await explore(); await clearToasts(); await p.click('#content button:has-text("Edit Campus Info")'); await modal('Edit Campus Information'); await p.fill('#sg-ec-name',''); await p.click(':is(.modal,.drawer).open button:has-text("Save Campus Info")'); await toast(/Campus name and code are required/); });
  await step('campus: Edit Campus Info — save', async()=>{ await explore(); await clearToasts(); await p.click('#content button:has-text("Edit Campus Info")'); await p.fill('#sg-ec-area','Smoke Area'); await p.click(':is(.modal,.drawer).open button:has-text("Save Campus Info")'); await toast(/Campus information updated/); });
  await step('campus: explore Add Staff drawer', async()=>{ await explore(); await p.click('#content button:text-is("Add Staff")'); await drawer('Add Staff Member'); });
  for (const sub of ['Students And Classes','Campus Staff','Fee Revenue','Expenses','Attendance And Online','Results And Open Issues'])
    await step(`campus: explore tile "${sub}" → sub-view + back`, async()=>{ await explore(); await p.click(`#content .sg-stat-click:has-text("${sub}"), #content [onclick*="sgOpenCampusSub"]:has-text("${sub}"), #content button:has-text("${sub}") >> nth=0`); await p.waitForSelector('#content button:has-text("Back To")',{timeout:3000}); await p.click('#content button:has-text("Back To")'); await p.waitForSelector('#content button:has-text("Edit Campus Info")',{timeout:3000}); });
  await step('campus: Manage Staff sub-view role change select', async()=>{ await explore(); await p.click('#content button[title^="Open Campus Staff CRUD"]'); await p.waitForSelector('#content button:has-text("Back To")'); if (await p.locator('#content table select').count() < 1) throw new Error('no quick role selects'); });
  await step('campus: Results sub-view complaint filter chips', async()=>{ await explore(); await p.click('#content :text("Results And Open Issues")'); await p.waitForSelector('#content button:has-text("Back To")'); await p.click('#content button:text-is("Resolved")'); await p.waitForTimeout(300); });
  await step('campus: ← All Campuses returns to list', async()=>{ await explore(); await p.click('#content button:has-text("All Campuses") >> nth=0'); await p.waitForSelector('#content button:has-text("Explore")',{timeout:3000}); });

  // ---- gp-staff
  await step('staff: role segment Teachers', async()=>{ await go('gp-staff'); await p.click('#content .segx button:has-text("Teachers")'); await p.waitForTimeout(400); });
  await step('staff: search + campus select', async()=>{ await go('gp-staff'); await p.fill('.gs-search input','Nadia'); await p.waitForTimeout(400); const s = p.locator('.gs-sel select'); const v = await s.evaluate(e => e.options[1].value); await s.selectOption(v); await p.waitForTimeout(400); });
  await step('staff: Export toast', async()=>{ await go('gp-staff'); await clearToasts(); await p.click('.page-actions button:has-text("Export")'); await toast(/Report exported/); });
  await step('staff: Add Staff — validation error', async()=>{ await go('gp-staff'); await p.click('.page-actions button:has-text("Add Staff Member")'); await drawer('Add Staff Member'); await p.click('.drawer.open button[type=submit]'); await p.waitForSelector('.drawer.open .form-error.show',{timeout:3000}); });
  await step('staff: Add Staff — create + toast', async()=>{ await go('gp-staff'); await clearToasts(); await p.click('.page-actions button:has-text("Add Staff Member")'); await p.fill('#gs-form input[name=name]','Smoke Teacher'); await p.fill('#gs-form input[name=email]','smoke.teacher@beacons.edu'); await p.click('.drawer.open button[type=submit]'); await toast(/Staff member added/); });
  await step('staff: Edit drawer — save', async()=>{ await go('gp-staff'); await clearToasts(); await p.click('#content table button:has-text("Edit") >> nth=-1'); await drawer('Edit Staff Member'); await p.click('.drawer.open button[type=submit]'); await toast(/Staff member updated/); });
  await step('staff: demo admin Replace → info toast', async()=>{ await go('gp-staff'); await clearToasts(); await p.click((DESIGN ? '.gs-admin' : '#content tr:has(.role-badge.r-admin)') + ' button:has-text("Replace") >> nth=0'); await toast(/demo Campus Admin login/); });
  await step('staff: Replace Campus Admin modal (non-demo campus)', async()=>{ await go('gp-staff'); await p.click((DESIGN ? '.gs-admin' : '#content tr:has(.role-badge.r-admin)') + ' button:has-text("Replace") >> nth=-1'); await modal('Replace Campus Admin'); await p.click(':is(.modal,.drawer).open button[type=submit]'); await p.waitForTimeout(400); });
  await step('staff: demo Delete → info toast', async()=>{ await go('gp-staff'); await clearToasts(); await p.click('#content tr:has-text("Nadia Karim") button:has-text("Delete") >> nth=0'); await toast(/demo sign-in account|Replace .* first/); });
  await step('staff: delete non-demo Campus Admin → "Replace X first" warn toast', async()=>{ await go('gp-staff'); await clearToasts(); await p.click('#content tr:has(.role-badge.r-admin) button:has-text("Delete") >> nth=-1'); await toast(/Replace .* first/); if (!await p.$('#toasts .toast.warn')) throw new Error('toast is not kind warn'); });
  await step('staff: Delete modal → delete → Undo restores', async()=>{ await go('gp-staff'); await clearToasts(); await p.click('#content table button:has-text("Delete") >> nth=-1'); await modal('Delete Staff Member'); await p.click(':is(.modal,.drawer).open button[type=submit]'); await toast(/deleted/); await p.click('#toasts .t-act:has-text("Undo")'); await toast(/Staff member restored/); });

  // ---- gp-finance
  await step('finance: Add Expense — invalid amount error', async()=>{ await go('gp-finance'); await clearToasts(); await p.click('.page-actions button:has-text("Add Expense")'); await modal('Add Expense'); await p.click(':is(.modal,.drawer).open button:has-text("Save Expense")'); await toast(/Enter a valid expense amount/); });
  await step('finance: Add Expense — CapEx categories + save', async()=>{ await go('gp-finance'); await clearToasts(); await p.click('.page-actions button:has-text("Add Expense")'); const before = await p.locator('#sg-exp-cat option').first().textContent(); await p.selectOption('#sg-exp-type','CapEx'); const after = await p.locator('#sg-exp-cat option').first().textContent(); if (before === after) throw new Error('categories not synced'); await p.fill('#sg-exp-amt','15000'); await p.click(':is(.modal,.drawer).open button:has-text("Save Expense")'); await toast(/Expense recorded/); });
  await step('finance: filters (month, campus, type) + Reset', async()=>{ await go('gp-finance'); if (!DESIGN) { await p.click('#content .segx button:text-is("Expenses")'); await p.waitForTimeout(300); } const s = p.locator('#content select'); if (await s.count() < 2) throw new Error('filters missing'); await s.nth(1).selectOption({index:1}); await p.waitForTimeout(400); await p.click('#content button:has-text("Reset")'); });
  await step('finance: Back To Overview', async()=>{ await go('gp-finance'); await p.click('#content button:has-text("Back To Overview")'); await onPage('gp-overview'); });
  await step('finance: Inspect Campus → explore', async()=>{ await go('gp-finance'); await p.click('#content button:has-text("Inspect Campus") >> nth=0'); await onPage('gp-campus'); });

  // ---- gp-ops
  const opsIssues = async () => { if (!DESIGN) { await p.click('#content .segx button:has-text("Issues")'); await p.waitForTimeout(300); } };
  await step('ops: issue tabs (Students / Staff / To Executive)', async()=>{ await go('gp-ops'); await opsIssues(); for (const t of ['Students','Staff','To Executive','All Issues']) { await p.click(`#content ${DESIGN ? '' : '.card-head '}button:has-text("${t}") >> nth=0`); await p.waitForTimeout(250); } });
  await step('ops: search + campus/status selects', async()=>{ await go('gp-ops'); await opsIssues(); await p.fill('#content input[placeholder*="Search"]','CF'); await p.waitForTimeout(300); if (await p.locator(DESIGN ? '#content select' : '#content .ss-wrap').count() < 2) throw new Error('selects missing'); });
  await step('ops: Open Issue drawer — empty reply error', async()=>{ await go('gp-ops'); await opsIssues(); await clearToasts(); await p.click('#content button:has-text("Open Issue") >> nth=0'); await drawer('Issue Details'); await p.click('.drawer.open button:has-text("Send Response")'); await toast(/Enter a response before sending/); });
  await step('ops: Open Issue drawer — send response', async()=>{ await go('gp-ops'); await opsIssues(); await clearToasts(); await p.click('#content button:has-text("Open Issue") >> nth=0'); await p.fill('#sg-ir-text','Smoke reply'); await p.selectOption('#sg-ir-status','Resolved'); await p.click('.drawer.open button:has-text("Send Response")'); await toast(/Response sent/); });
  await step('ops: row click opens drawer; Esc closes', async()=>{ await go('gp-ops'); await opsIssues(); await p.click(`#content tbody tr${DESIGN ? '' : '.clickable'} >> nth=0`); await drawer('Issue Details'); await p.keyboard.press('Escape'); await p.waitForSelector('.drawer.open',{state:'detached',timeout:3000}).catch(async()=>{ if (await p.$('.drawer.open')) throw new Error('drawer still open'); }); });

  // ---- gp-notices
  await step('notices: scope filter', async()=>{ await go('gp-notices'); await p.locator('#content select').first().selectOption({index:1}); await p.waitForTimeout(300); });
  await step('notices: New Announcement publish adds row', async()=>{ await go('gp-notices'); await clearToasts(); await p.click('.page-actions button:has-text("New Announcement")'); await p.fill('#sg-nt-title','Smoke row notice'); await p.click(':is(.modal,.drawer).open button:has-text("Publish Announcement")'); await toast(/Announcement published/); await p.waitForSelector('#content :text("Smoke row notice")',{timeout:3000}); });

  // ---- gp-guides
  await step('guides: topic chip + search', async()=>{ await go('gp-guides'); await p.click('.vg-chips .chip-f >> nth=1'); await p.waitForTimeout(300); await p.fill('#content input[type=search]','campus'); await p.waitForTimeout(400); });
  await step('guides: open player, play, jump, Open <page>', async()=>{ await go('gp-guides'); await p.click('.vg-card.big'); await p.waitForSelector(':is(.modal,.drawer).open .vp'); await p.click(':is(.modal,.drawer).open .vp-big'); await p.waitForTimeout(400); await p.click(':is(.modal,.drawer).open .vp-chap >> nth=1').catch(()=>{}); await p.click(':is(.modal,.drawer).open button:has-text("Open Overview")'); await onPage('gp-overview'); });

  // ---- Complaints And Feedback (app-only, user-approved; no design ref) — app only
  if (!DESIGN) await step('complaints (app-only): sidebar item after Attendance And Issues → /executive/complaints renders', async()=>{ await p.goto(APP + R.base + R.pages['gp-overview']); await p.waitForTimeout(1500);
    const order = await p.$$eval('#sidebar .nav-item', els => els.map(e => e.getAttribute('title') || e.textContent.trim()));
    const i = order.indexOf('Attendance And Issues'); if (order[i+1] !== 'Complaints And Feedback') throw new Error('order: ' + order.join(' | '));
    await p.click('#sidebar .nav-item[title="Complaints And Feedback"]'); await p.waitForURL(/\/executive\/complaints/, {timeout:8000}); await p.waitForSelector('#content h1', {timeout:8000});
    if (/sms/i.test(await p.textContent('#content'))) throw new Error('SMS wording on complaints page'); });
  if (!DESIGN) await step('complaints (app-only): every button clickable without page error', async()=>{ await p.goto(APP + '/executive/complaints'); await p.waitForTimeout(1500); const n = await p.locator('#content button').count(); for (let i = 0; i < Math.min(n, 25); i++) { const btn = p.locator('#content button').nth(i); if (await btn.isVisible()) { await btn.click({timeout:3000}).catch(()=>{}); await p.waitForTimeout(250); await p.keyboard.press('Escape'); } } });

  // ---- keyboard / mobile / logout
  await step('keyboard: Esc closes modal', async()=>{ await go('gp-notices'); await p.click('.page-actions button:has-text("New Announcement")'); await modal('Broadcast'); await p.keyboard.press('Escape'); await p.waitForTimeout(400); if (await p.$(':is(.modal,.drawer).open')) throw new Error('modal still open'); });
  await step('mobile: bnav More opens sidebar', async()=>{ await p.setViewportSize({width:375,height:812}); await go('gp-overview'); await p.click('.bn-it:last-child'); await p.waitForFunction(()=>document.body.classList.contains('side-open')); await p.click('.side-x'); await p.setViewportSize({width:1440,height:900}); });
  await step('profile: Account Settings opens settings view', async()=>{ await go('gp-overview'); await p.click('#role-wrap .menu-btn'); await p.click('#profile-menu button:has-text("Account Settings")'); await p.waitForSelector('#content button:has-text("Save Changes")',{timeout:60000}); });
  await step('logout', async()=>{ await go('gp-overview'); await p.click('#role-wrap .menu-btn'); await p.click('#profile-menu button:has-text("Logout")'); if (DESIGN) await p.waitForSelector('#sg-login-page:not([hidden])',{timeout:4000}); else await p.waitForURL(/login/,{timeout:6000}); });
  if (!DESIGN) await step('regression: super admin still renders', async()=>{ await p.goto(APP+'/login'); await p.fill('input[type=email]','owner@ilmchain.com'); await p.fill('input[type=password]','Ilmchain@2026'); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/,{timeout:20000}); await p.waitForSelector('#content'); });

  console.log(`SMOKE ${DESIGN?'design':'app'}: ${ok}/${n} OK`);
  console.log('ERRORS:', errs.length); [...new Set(errs)].slice(0,15).forEach(e=>console.log(e));
  await b.close();
})();
