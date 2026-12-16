// Drawer/modal strict diff. ROLE=superadmin (default) | group | admin | accountant. Optional CASES=name1,name2 to limit.
const { PW, R, KEY, APP, designUrl, designGo, appLogin, WALK } = require('./roles.cjs');
const { chromium } = require(PW);
const walk = WALK(true);
const fs=require('fs'); const {execSync}=require('child_process');
const CASES_SA = [
 ['add-school','sa-overview', d=>d.click('.page-actions .btn-primary'), '/super-admin', a=>a.click('.page-actions .btn-primary:has-text("Add School")'), 'drawer'],
 ['open-school','sa-schools', d=>d.click('#sa-body tr:nth-child(2) .cell-title'), '/super-admin/schools', a=>a.click('#sa-body tr:nth-child(2) .cell-title'), 'drawer'],
 ['school-modules','sa-schools', async d=>{await d.click('#sa-body tr:nth-child(2) .cell-title'); await d.waitForTimeout(500); await d.click('#drawer .dtab:nth-child(2)');}, '/super-admin/schools', async a=>{await a.click('#sa-body tr:nth-child(2) .cell-title'); await a.waitForTimeout(500); await a.click('.drawer.open .dtab:nth-child(2)');}, 'drawer'],
 ['school-campuses','sa-schools', async d=>{await d.click('#sa-body tr:nth-child(2) .cell-title'); await d.waitForTimeout(500); await d.click('#drawer .dtab:nth-child(3)');}, '/super-admin/schools', async a=>{await a.click('#sa-body tr:nth-child(2) .cell-title'); await a.waitForTimeout(500); await a.click('.drawer.open .dtab:nth-child(3)');}, 'drawer'],
 ['edit-school','sa-schools', d=>d.click('#sa-body tr:nth-child(2) [title="Edit school"]'), '/super-admin/schools', a=>a.click('#sa-body tr:nth-child(2) [title="Edit school"]'), 'drawer'],
 ['delete-school','sa-schools', d=>d.click('#sa-body tr:nth-child(2) [title="Delete school"]'), '/super-admin/schools', a=>a.click('#sa-body tr:nth-child(2) [title="Delete school"]'), 'modal'],
 ['purge','sa-deleted', d=>d.click('tbody tr:nth-child(1) .icon-btn.danger'), '/super-admin/deleted', a=>a.click('tbody tr:nth-child(1) .icon-btn.danger'), 'modal'],
 ['add-override','sa-billing', d=>d.click('[data-action="add-override"]'), '/super-admin/billing', a=>a.click('button:has-text("Add Exception")'), 'modal'],
 ['disable-all','sa-features', d=>d.click('[data-action="feat-all"][data-v="0"]'), '/super-admin/features', a=>a.click('#ft-panel button:has-text("Disable All")'), 'modal'],
 ['guide-open','sa-guides', d=>d.click('.vg-card.big'), '/super-admin/guides', a=>a.click('.vg-card.big'), 'modal'],
 ['add-guide','sa-guides', d=>d.click('[data-action="add-guide"]'), '/super-admin/guides', a=>a.click('.page-actions .btn-primary'), 'drawer'],
];
// [name, design page, design action, app path, app action, 'drawer'|'modal']
// App selectors are class/text based (ported markup does not have to keep data-action attributes).
const CASES_GROUP = [
 ['gp-export','gp-overview', d=>d.click('.page-actions [data-action="export"]'), '/executive', a=>a.click('.page-actions button:has-text("Export")'), 'modal'],
 ['gp-new-notice','gp-overview', d=>d.click('.page-actions button:has-text("New Announcement")'), '/executive', a=>a.click('.page-actions button:has-text("New Announcement")'), 'modal'],
 ['gp-camp-export','gp-campus', d=>d.click('.page-actions [data-action="export"]'), '/executive/campuses', a=>a.click('.page-actions button:has-text("Export")'), 'modal'],
 ['gp-camp-new-notice','gp-campus', d=>d.click('.page-actions button:has-text("New Announcement")'), '/executive/campuses', a=>a.click('.page-actions button:has-text("New Announcement")'), 'modal'],
 ['gs-add','gp-staff', d=>d.click('.page-actions [data-action="gs-add"]'), '/executive/staff', a=>a.click('.page-actions button:has-text("Add Staff Member")'), 'drawer'],
 ['gs-edit-admin','gp-staff', d=>d.click('.gs-admin [data-action="gs-edit"] >> nth=0'), '/executive/staff', a=>a.click('#content tr:has(.role-badge.r-admin) button:has-text("Edit") >> nth=0'), 'drawer'],
 ['gs-replace','gp-staff', d=>d.click('.gs-admin [data-action="gs-replace"] >> nth=-1'), '/executive/staff', a=>a.click('#content tr:has(.role-badge.r-admin) button:has-text("Replace") >> nth=-1'), 'modal'],
 ['gs-edit-row','gp-staff', d=>d.click('table [data-action="gs-edit"] >> nth=-1'), '/executive/staff', a=>a.click('table button:has-text("Edit") >> nth=-1'), 'drawer'],
 ['gs-del','gp-staff', d=>d.click('table [data-action="gs-del"] >> nth=-1'), '/executive/staff', a=>a.click('table button:has-text("Delete") >> nth=-1'), 'modal'],
 ['gp-add-expense','gp-finance', d=>d.click('.page-actions button:has-text("Add Expense")'), '/executive/finance', a=>a.click('.page-actions button:has-text("Add Expense")'), 'modal'],
 ['gp-issue','gp-ops', d=>d.click('#content button:has-text("Open Issue") >> nth=0'), '/executive/ops', async a=>{await a.click('#content .segx button:has-text("Issues")');await a.click('#content button:has-text("Open Issue") >> nth=0')}, 'drawer'],
 ['gp-edit-campus','gp-campus', async d=>{await d.evaluate(()=>sgExploreCampus('1-DHA')); await d.waitForTimeout(600); await d.click('#content button:has-text("Edit Campus Info")');}, '/executive/campuses', async a=>{await a.click('#content button:has-text("Explore") >> nth=0'); await a.waitForTimeout(900); await a.click('#content button:has-text("Edit Campus Info")');}, 'modal'],
 ['gp-camp-add-staff','gp-campus', async d=>{await d.evaluate(()=>sgExploreCampus('1-DHA')); await d.waitForTimeout(600); await d.click('#content button:text-is("Add Staff")');}, '/executive/campuses', async a=>{await a.click('#content button:has-text("Explore") >> nth=0'); await a.waitForTimeout(900); await a.click('#content button:text-is("Add Staff")');}, 'drawer'],
 ['gp-notices-new','gp-notices', d=>d.click('.page-actions button:has-text("New Announcement")'), '/executive/notices', a=>a.click('.page-actions button:has-text("New Announcement")'), 'modal'],
 ['gp-guide-open','gp-guides', d=>d.click('.vg-card.big'), '/executive/guides', a=>a.click('.vg-card.big'), 'modal'],
];
// School Admin. Modal-vs-drawer class differences (modal/m-* vs drawer/d-*) are expected (all modals open as drawer, approved).
const pa = (t) => `.page-actions button:has-text("${t}")`;
const CASES_ADMIN = [
 ['ad-admit','ad-overview', d=>d.click('#content [data-action="add-student"]'), '/admin', a=>a.click('#content button:has-text("Admit Student")'), 'drawer'],
 ['ad-edit-profile','ad-setup', d=>d.click('[data-action="edit-profile"]'), '/admin/setup', a=>a.click('#content button:has-text("Edit Profile")'), 'modal'],
 ['ad-edit-session','ad-setup', d=>d.click('[data-action="edit-session"]'), '/admin/setup', a=>a.click('#content button:has-text("Edit Session")'), 'modal'],
 ['ad-add-event','ad-setup', d=>d.click('[data-action="add-event"]'), '/admin/setup', a=>a.click('#content button:has-text("Add Event")'), 'modal'],
 ['ad-add-class','ad-setup', d=>d.click('[data-action="add-class"]'), '/admin/setup', a=>a.click('#content button:has-text("Add Section")'), 'modal'],
 ['ad-edit-class','ad-setup', d=>d.click('#su-cls tbody tr >> nth=0'), '/admin/setup', a=>a.click('#su-cls tbody tr >> nth=0'), 'modal'],
 ['ad-edit-policy','ad-setup', d=>d.click('[data-action="edit-policy"]'), '/admin/setup', a=>a.click('#content button:has-text("Edit Rules")'), 'modal'],
 ['ad-add-staff','ad-setup', d=>d.click('[data-action="add-staff"]'), '/admin/setup', a=>a.click('#content button:has-text("Add Staff")'), 'drawer'],
 ['ad-edit-staff','ad-setup', d=>d.click('#content [title="Edit staff member"] >> nth=0'), '/admin/setup', a=>a.click('#content [title="Edit staff member"] >> nth=0'), 'drawer'],
 ['ad-del-staff','ad-setup', d=>d.click('#content [title="Delete staff member"] >> nth=-1'), '/admin/setup', a=>a.click('#content [title="Delete staff member"] >> nth=-1'), 'modal'],
 ['ad-stu-export','ad-students', d=>d.click(pa('Export')), '/admin/students', a=>a.click(pa('Export')), 'modal'],
 ['ad-stu-add','ad-students', d=>d.click(pa('Add Student')), '/admin/students', a=>a.click(pa('Add Student')), 'drawer'],
 ['ad-stu-profile','ad-students', d=>d.click('#content table >> nth=-1 >> tbody tr >> nth=0'), '/admin/students', a=>a.click('#content table >> nth=-1 >> tbody tr >> nth=0'), 'drawer'],
 ['ad-fam-add','ad-siblings', d=>d.click(pa('Link Siblings')), '/admin/siblings', a=>a.click(pa('Link Siblings')), 'drawer'],
 ['ad-fam-edit','ad-siblings', d=>d.click('#content button:has-text("Manage") >> nth=0'), '/admin/siblings', a=>a.click('#content button:has-text("Manage") >> nth=0'), 'drawer'],
 ['ad-oc-open','ad-online', d=>d.click('#content button:has-text("Monitor") >> nth=0'), '/admin/online', a=>a.click('#content button:has-text("Monitor") >> nth=0'), 'drawer'],
 ['ad-ts-add','ad-tests', d=>d.click(pa('Schedule Test')), '/admin/test-schedule', a=>a.click(pa('Schedule Test')), 'drawer'],
 ['ad-ts-open','ad-tests', d=>d.click('#content [data-action="ts-open"] >> nth=0'), '/admin/test-schedule', async a=>{ if (await a.$('#content .ts-chip')) await a.click('#content .ts-chip >> nth=0'); else { await a.click('#content button:has-text("List") >> nth=0'); await a.waitForTimeout(400); await a.click('#content tbody tr >> nth=0'); } }, 'drawer'],
 ['ad-ptm-add','ad-ptm', d=>d.click(pa('Schedule PTM')), '/admin/ptm', a=>a.click(pa('Schedule PTM')), 'drawer'],
 ['ad-ptm-edit','ad-ptm', d=>d.click('#content button:has-text("Open") >> nth=0'), '/admin/ptm', async a=>{ if (!await a.$('#content button:has-text("Open")')) { await a.click('.page-actions button:has-text("Schedule PTM")'); await a.waitForTimeout(700); await a.fill('.drawer.open textarea', 'QA agenda'); await a.fill('.drawer.open input[placeholder^="e.g. Room"]', 'Room 101').catch(()=>{}); await a.click('.drawer.open .d-foot .btn-primary'); await a.waitForTimeout(1200); await a.keyboard.press('Escape'); await a.waitForTimeout(500); } await a.click('#content button:has-text("Open") >> nth=0'); }, 'drawer'],
 ['ad-exp-add','ad-expenses', d=>d.click(pa('Record Expense')), '/admin/expenses', a=>a.click(pa('Record Expense')), 'drawer'],
 ['ad-exp-detail','ad-expenses', d=>d.click('#content tbody tr >> nth=0'), '/admin/expenses', a=>a.click('#content tbody tr >> nth=0'), 'drawer'],
 ['ad-cmp-issue','ad-complaints', d=>d.click('#content button:has-text("View / Reply") >> nth=0'), '/admin/complaints', a=>a.click('#content button:has-text("View / Reply") >> nth=0'), 'drawer'],
 ['ad-guide-open','ad-guides', d=>d.click('#content [data-action="guide-open"] >> nth=0'), '/admin/guides', a=>a.click('#content .vg-card >> nth=0'), 'modal'],
 // edit-fee: only shown when no active Accountant (design button's onclick stopPropagation blocks its own delegated click -> call A['edit-fee'] directly) -> set the Accountant (2nd staff row) Inactive first, in both
 ['ad-edit-fee','ad-setup', async d=>{ await d.click('#content [title="Edit staff member"] >> nth=1'); await d.waitForTimeout(500); await d.locator('#drawer :is(label,div):has(> span.lbl:text-is("Status")) select').first().selectOption({index:1}); await d.click('#drawer .d-foot .btn-primary'); await d.waitForTimeout(800); await d.evaluate(() => A['edit-fee'](document.querySelector('#content [data-action="edit-fee"]'))); }, '/admin/setup',
   async a=>{ await a.click('#content [title="Edit staff member"] >> nth=1'); await a.waitForTimeout(600); await a.locator('.drawer.open :is(label,div):has(> span.lbl:text-is("Status")) select').first().selectOption({index:1}); await a.click('.drawer.open .d-foot .btn-primary'); await a.waitForTimeout(1000); await a.keyboard.press('Escape'); await a.waitForTimeout(400); await a.click('#content button:has-text("Edit fee") >> nth=0'); }, 'modal'],
 // done-test result view: design current week has a completed test; app's completed test is in the previous week
 ['ad-ts-done','ad-tests', d=>d.click('#content .ts-chip.done >> nth=0'), '/admin/test-schedule', async a=>{ if (!await a.$('#content .ts-chip.done')) { await a.click('#content [data-action="ts-week"] >> nth=0').catch(()=>a.click('#content :is([title="Previous week"],[aria-label="Previous week"])')); await a.waitForTimeout(600); } await a.click('#content .ts-chip.done >> nth=0'); }, 'drawer'],

];
// Accountant. All modals open as drawer (approved); modal/m-* vs drawer/d-* class lines are expected.
const CASES_ACCOUNTANT = [
 ['ac-pay','ac-overview', d=>d.click(pa('Record Payment')), '/accountant', a=>a.click(pa('Record Payment')), 'drawer'],
 ['ac-bulk','ac-overview', d=>d.click(pa('Bulk Challans')), '/accountant', a=>a.click(pa('Bulk Challans')), 'modal'],
 ['ac-receipt','ac-collections', d=>d.click('#content tbody tr >> nth=0'), '/accountant/collections', a=>a.click('#content tbody tr >> nth=0'), 'modal'],
 ['ac-voucher','ac-challans', d=>d.click('#content tbody .btn-link.mono >> nth=0'), '/accountant/challans', a=>a.click('#content tbody .btn-link.mono >> nth=0'), 'modal'],
 ['ac-customize','ac-challans', async d=>{await d.click('#content tbody .btn-link.mono >> nth=0'); await d.waitForTimeout(500); await d.click('#modal button:has-text("Customize Voucher")');}, '/accountant/challans', async a=>{await a.click('#content tbody .btn-link.mono >> nth=0'); await a.waitForTimeout(700); await a.click('.drawer.open button:has-text("Customize Voucher")');}, 'modal'],
 ['ac-edit-fee','ac-challans', async d=>{await d.click('#content button:has-text("Fee Structure")'); await d.waitForTimeout(400); await d.click('#content button:has-text("Edit") >> nth=0');}, '/accountant/challans', async a=>{await a.click('#content button:has-text("Fee Structure")'); await a.waitForTimeout(500); await a.click('#content button:has-text("Edit") >> nth=0');}, 'modal'],
 ['ac-policy','ac-challans', async d=>{await d.click('#content button:has-text("Fee Structure")'); await d.waitForTimeout(400); await d.click('#content button:has-text("Edit Rules")');}, '/accountant/challans', async a=>{await a.click('#content button:has-text("Fee Structure")'); await a.waitForTimeout(500); await a.click('#content button:has-text("Edit Rules")');}, 'modal'],
 ['ac-activity','ac-challans', d=>d.click('#content button:has-text("Add Activity Charge")'), '/accountant/challans', a=>a.click('#content button:has-text("Add Activity Charge")'), 'modal'],
 ['ac-print-class','ac-classes', async d=>{await d.click('#content tr.click:has-text("Class One-A")'); await d.waitForTimeout(500); await d.click('#content button:has-text("Print vouchers")');}, '/accountant/class-fees', async a=>{await a.click('#content tr.click:has-text("Class One-A")'); await a.waitForTimeout(700); await a.click('#content button:has-text("Print vouchers")');}, 'modal'],
 ['ac-guide-open','ac-guides', d=>d.click('.vg-card.big'), '/accountant/guides', a=>a.click('.vg-card.big'), 'modal'],
];
// Teacher (QA 2026-12-11). All modals open as drawer (approved); modal/m-* vs drawer/d-* class lines are expected.
const segT = t => `#content :is(.segx,.seg) button:has-text("${t}") >> nth=0`;
const both = (pre, act) => async x => { for (const s of pre) { await x.click(s); await x.waitForTimeout(500); } await x.click(act); };
// app has no PTMs (DATA): create one through the app's own Schedule PTM drawer first (status Completed -> date today)
const mkPtm = async (a, status) => { if (await a.$(`#content tbody tr.click:has-text("${status}")`)) return; await a.click(pa('Schedule PTM')); await a.waitForTimeout(700);
  if (status === 'Completed') { await a.selectOption('.drawer.open select[name=status]', 'Completed').catch(()=>{}); await a.fill('.drawer.open input[name=date]', '2026-12-08').catch(()=>{}); }
  await a.fill('.drawer.open textarea[name=agenda]', 'QA agenda'); await a.click('.drawer.open .d-foot .btn-primary >> nth=-1'); await a.waitForTimeout(1200); await a.keyboard.press('Escape'); await a.waitForTimeout(400); };
const CASES_TEACHER = [
 ['t-add-diary','t-diary', d=>d.click(pa('Post Diary')), '/teacher/diary', a=>a.click(pa('Post Diary')), 'drawer'],
 // branch-dependent drawers: rows picked by state so both sides render the same branch (Homework entry; Ended/Scheduled class; Upcoming PTM; feedback with replies)
 ['t-diary-view','t-diary', d=>d.click('#content tbody tr.click:has-text("Homework") >> nth=0'), '/teacher/diary', a=>a.click('#content tbody tr.click:has-text("Homework") >> nth=0'), 'drawer'],
 ['t-diary-view-notice','t-diary', d=>d.click('#content tbody tr.click:has-text("Notice") >> nth=0'), '/teacher/diary', async a=>{ if (!await a.$('#content tbody tr.click:has-text("Notice")')) { await a.click(pa('Post Diary')); await a.waitForTimeout(700); await a.click('.drawer.open button:text-is("Notice")'); await a.fill('.drawer.open input[name=title]', 'QA notice'); await a.fill('.drawer.open textarea[name=body]', 'QA notice body'); await a.click('.drawer.open .d-foot .btn-primary >> nth=-1'); await a.waitForTimeout(1200); } await a.click('#content tbody tr.click:has-text("Notice") >> nth=0'); }, 'drawer'],
 ['t-oc-open-live','t-online', both([segT('All (')], '#content tbody tr.click:has(.oc-st.live) >> nth=0'), '/teacher/online', both([segT('All (')], '#content tbody tr.click:has(.oc-st.live) >> nth=0'), 'drawer'],
 ['t-add-online','t-online', d=>d.click(pa('Schedule Online Class')), '/teacher/online', a=>a.click(pa('Schedule Online Class')), 'drawer'],
 ['t-oc-open','t-online', both([segT('All (')], '#content tbody tr.click:has(.oc-st.ended) >> nth=0'), '/teacher/online', both([segT('All (')], '#content tbody tr.click:has(.oc-st.ended) >> nth=0'), 'drawer'],
 ['t-oc-open-sched','t-online', both([segT('All (')], '#content tbody tr.click:has(.oc-st.scheduled) >> nth=0'), '/teacher/online', both([segT('All (')], '#content tbody tr.click:has(.oc-st.scheduled) >> nth=0'), 'drawer'],
 ['t-add-test','t-tests', d=>d.click(pa('Schedule Test')), '/teacher/tests', a=>a.click(pa('Schedule Test')), 'drawer'],
 ['t-tt-edit','t-tests', both([segT('Upcoming (')], '#content tbody tr.clickable >> nth=0'), '/teacher/tests', both([segT('Upcoming (')], '#content tbody tr.clickable >> nth=0'), 'drawer'],
 ['t-tt-done','t-tests', both([segT('Completed (')], '#content tbody tr.clickable >> nth=0'), '/teacher/tests', both([segT('Completed (')], '#content tbody tr.clickable >> nth=0'), 'drawer'],
 ['t-add-feedback','t-feedback', d=>d.click(pa('Submit Feedback')), '/teacher/feedback', a=>a.click(pa('Submit Feedback')), 'drawer'],
 ['t-fb-view','t-feedback', d=>d.click('#content tbody tr.click:has-text("repl") >> nth=0'), '/teacher/feedback', a=>a.click('#content tbody tr.click:has-text("repl") >> nth=0'), 'drawer'],
 ['t-add-ptm','t-ptm', d=>d.click(pa('Schedule PTM')), '/teacher/ptm', a=>a.click(pa('Schedule PTM')), 'drawer'],
 ['t-ptm-edit','t-ptm', both([segT('Upcoming (')], '#content tbody tr >> nth=0'), '/teacher/ptm', async a=>{ await mkPtm(a, 'Upcoming'); await both([segT('Upcoming (')], '#content tbody tr >> nth=0')(a); }, 'drawer'],
 ['t-ptm-edit-done','t-ptm', both([segT('Completed (')], '#content tbody tr >> nth=0'), '/teacher/ptm', async a=>{ await mkPtm(a, 'Completed'); await both([segT('Completed (')], '#content tbody tr >> nth=0')(a); }, 'drawer'],
 ['t-export-att','t-attendance', d=>d.click(pa('Export')), '/teacher/attendance', a=>a.click(pa('Export')), 'modal'],
 ['t-export-marks','t-marks', d=>d.click(pa('Export')), '/teacher/exams', a=>a.click(pa('Export')), 'modal'],
 ['t-guide-open','t-guides', d=>d.click('.vg-card.big'), '/teacher/guides', a=>a.click('.vg-card.big'), 'modal'],
];
const rowT = t => `#content tbody tr.click:has-text("${t}") >> nth=0`;
const CASES_PARENT = [
 // modals (design) open as drawer in the app; kind 'modal' -> app side ':is(.modal,.drawer).open'. Rows picked by state/text so both sides render the same branch.
 ['p-export-fees','p-fees', d=>d.click(pa('Export')), '/parent/fees', a=>a.click(pa('Export')), 'modal'],
 ['p-voucher-due','p-fees', d=>d.click(rowT('Dec 2026')), '/parent/fees', a=>a.click(rowT('Dec 2026')), 'modal'],
 ['p-voucher-paid','p-fees', d=>d.click(rowT('Nov 2026')), '/parent/fees', a=>a.click(rowT('Nov 2026')), 'modal'],
 ['p-diary-hw','p-diary', d=>d.click(rowT('Homework')), '/parent/diary', a=>a.click(rowT('Homework')), 'drawer'],
 ['p-diary-notice','p-diary', d=>d.click(rowT('Notice')), '/parent/diary', a=>a.click(rowT('Notice')), 'drawer'],
 ['p-oc-live','p-online', d=>d.click('#content tbody tr.click:has(.oc-st.live) >> nth=0'), '/parent/online', a=>a.click('#content tbody tr.click:has(.oc-st.live) >> nth=0'), 'drawer'],
 ['p-oc-ended','p-online', d=>d.click('#content tbody tr.click:has(.oc-st.ended) >> nth=0'), '/parent/online', a=>a.click('#content tbody tr.click:has(.oc-st.ended) >> nth=0'), 'drawer'],
 ['p-oc-sched','p-online', d=>d.click('#content tbody tr.click:has(.oc-st.scheduled) >> nth=0'), '/parent/online', a=>a.click('#content tbody tr.click:has(.oc-st.scheduled) >> nth=0'), 'drawer'],
 ['p-ts-upcoming','p-tests', d=>d.click('#content tbody tr.click >> nth=0'), '/parent/tests', a=>a.click('#content tbody tr.click >> nth=0'), 'drawer'],
 ['p-ts-result','p-tests', both(['#content [data-action="p-ts-tab"][data-v="results"]'], '#content tbody tr.click >> nth=0'), '/parent/tests', both(['#content button:has-text("Completed")'], '#content tbody tr.click >> nth=0'), 'drawer'],
 ['p-add-cf','p-complaints', d=>d.click(pa('Send Message')), '/parent/complaints', a=>a.click(pa('Send Message')), 'drawer'],
 ['p-cf-view','p-complaints', d=>d.click('#content tbody tr.click >> nth=0'), '/parent/complaints', a=>a.click('#content tbody tr.click >> nth=0'), 'drawer'],
 ['p-ptm-upcoming','p-ptm', d=>d.click('#content tbody tr.click >> nth=0'), '/parent/ptm', a=>a.click('#content tbody tr.click >> nth=0'), 'drawer'],
 ['p-ptm-past','p-ptm', both(['#content [data-action="p-ptm-st"][data-v="past"]'], '#content tbody tr.click >> nth=0'), '/parent/ptm', both(['#content .segx button:has-text("Past")'], '#content tbody tr.click >> nth=0'), 'drawer'],
 ['p-guide-open','p-guides', d=>d.click('.vg-card.big'), '/parent/guides', a=>a.click('.vg-card.big'), 'modal'],
 ['p-guide-open2','p-guides', d=>d.click('.vg-card >> nth=-1'), '/parent/guides', a=>a.click('.vg-card >> nth=-1'), 'modal'],
];
const CASES = ({ superadmin: CASES_SA, group: CASES_GROUP, admin: CASES_ADMIN, accountant: CASES_ACCOUNTANT, teacher: CASES_TEACHER, parent: CASES_PARENT })[KEY].filter(c => !process.env.CASES || process.env.CASES.split(',').includes(c[0]));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await b.newContext({ viewport:{width:1440,height:900} });
  const a = await ctx.newPage();
  await appLogin(a);
  for (const [name, dpg, dAct, apath, aAct, kind] of CASES) {
    const d = await ctx.newPage();
    await d.goto(designUrl); await d.waitForTimeout(500);
    await designGo(d, dpg); await d.waitForTimeout(500);
    try { await a.goto(APP+apath, { timeout: 90000 }); } catch(e) { console.log(name.padEnd(16),'APP LOAD FAIL',e.message.split('\n')[0]); await d.close(); continue; }
    await a.waitForTimeout(1800);
    try { await dAct(d); } catch(e){ console.log(name,'DESIGN ACTION FAIL (fix the case)',e.message.split('\n')[0]); await d.close(); continue; }
    if (process.env.DESIGN_ONLY) { await d.waitForTimeout(900); const A0 = await d.evaluate(eval(walk), kind==='drawer'?'#drawer':'#modal'); fs.writeFileSync(`ov-${name}-design.txt`, A0.join('\n')); console.log(`${name.padEnd(16)} design ${A0.length} lines${A0.length<3?' (EMPTY? check case)':''}`); await d.close(); continue; }
    try { await aAct(a); } catch(e){ console.log(name.padEnd(16),'APP ACTION FAIL',e.message.split('\n')[0]); await d.close(); continue; }
    await d.waitForTimeout(900); await a.waitForTimeout(900);
    const A1 = await d.evaluate(eval(walk), kind==='drawer'?'#drawer':'#modal');
    const B1 = await a.evaluate(eval(walk), kind==='drawer'?'.drawer.open':':is(.modal,.drawer).open');
    fs.writeFileSync(`ov-${name}-design.txt`, A1.join('\n')); fs.writeFileSync(`ov-${name}-app.txt`, B1.join('\n'));
    let out=''; try{ execSync(`diff ov-${name}-design.txt ov-${name}-app.txt`);}catch(e){out=e.stdout.toString();}
    const n = out.split('\n').filter(l=>/^[<>]/.test(l)).length;
    console.log(`${name.padEnd(16)} design ${A1.length} app ${B1.length} diff ${n}`); fs.writeFileSync(`ov-${name}.diff`, out);
    // MOBILE=1: also save 375x812 screenshots of the open overlay (design + app) -> ov-<name>-{design,app}-m.png
    if (process.env.MOBILE) { for (const pg of [d, a]) await pg.setViewportSize({ width: 375, height: 812 }); await d.waitForTimeout(700); await a.waitForTimeout(700); await d.screenshot({ path: `ov-${name}-design-m.png` }); await a.screenshot({ path: `ov-${name}-app-m.png` }); const ovf = await a.evaluate(() => document.documentElement.scrollWidth > innerWidth); if (ovf) console.log(`${name.padEnd(16)} MOBILE horizontal overflow in app`); await a.setViewportSize({ width: 1440, height: 900 }); }
    await d.close(); await a.keyboard.press('Escape');
  }
  await b.close();
})();
