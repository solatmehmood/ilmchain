// Shared role config for the design-QA scripts.
// Select a role with env ROLE=<key> or argv --role=<key>. Default: superadmin (original behaviour).
const path = require('path');
const PW = process.env.PLAYWRIGHT_CORE || (process.env.HOME + '/.nvm/versions/node/v26.15.0/lib/node_modules/@playwright/cli/node_modules/playwright-core');
const DESIGN_DIR = path.resolve(__dirname, '../../../design-preview');
const APP = process.env.APP_URL || 'http://127.0.0.1:3010';

const ROLES = {
  superadmin: {
    design: 'super-admin-locked.html',
    stateKey: 'superadmin',
    loginPath: '/login', email: 'owner@ilmchain.com', password: 'Ilmchain@2026', landing: /super-admin/,
    base: '/super-admin',
    // design page id -> app route suffix (appended to base)
    pages: { 'sa-overview': '', 'sa-revenue': '/revenue', 'sa-schools': '/schools', 'sa-plans': '/plans', 'sa-features': '/features', 'sa-billing': '/billing', 'sa-deleted': '/deleted', 'sa-guides': '/guides' },
    // design page id -> sidebar label after titleFix (& -> And); app nav buttons carry it as title=
    labels: { 'sa-overview': 'Overview', 'sa-revenue': 'Revenue And Growth', 'sa-schools': 'Schools And Billing', 'sa-plans': 'Plans And Pricing', 'sa-features': 'Feature Toggles', 'sa-billing': 'Billing And Lockout Rules', 'sa-deleted': 'Deleted Schools', 'sa-guides': 'How To Use' },
    regions: ['#content', '#sidebar', '.topbar', '#bnav'],
    refDir: 'ref', // relative to QA_OUT (kept for backward compatibility)
  },
  group: {
    design: 'executive-principal-locked.html',
    stateKey: 'group',
    loginPath: '/beacons/login', email: 'principal@beacons.edu', password: 'Beacons@2026', landing: /executive/,
    base: '/executive',
    pages: { 'gp-overview': '', 'gp-campus': '/campuses', 'gp-staff': '/staff', 'gp-finance': '/finance', 'gp-ops': '/ops', 'gp-notices': '/notices', 'gp-guides': '/guides' },
    labels: { 'gp-overview': 'Overview', 'gp-campus': 'Campus Selector', 'gp-staff': 'Staff Directory', 'gp-finance': 'Fees And Expenses', 'gp-ops': 'Attendance And Issues', 'gp-notices': 'Announcements', 'gp-guides': 'How To Use' },
    regions: ['#content', '#sidebar', '.topbar', '#bnav', '#ticker'],
    refDir: 'group/ref',
    // in-page sub-views (no route of their own): [name, page, design JS, app click selectors (in order)] — #content strict diff
    subviews: [
      ['campus-explore', 'gp-campus', "sgExploreCampus('1-DHA')", ['#content button:has-text("Explore") >> nth=0']],
      ...[['students', 'Students And Classes'], ['staff', 'Campus Staff'], ['fees', 'Fee Revenue'], ['expenses', 'Expenses'], ['attendance', 'Attendance And Online'], ['results', 'Results And Open Issues']]
        .map(([k, t]) => ['campus-sub-' + k, 'gp-campus', `sgExploreCampus('1-DHA');sgOpenCampusSub('${k}')`, ['#content button:has-text("Explore") >> nth=0', `#content [onclick*="sgOpenCampusSub"]:has-text("${t}"), #content .sg-stat-click:has-text("${t}") >> nth=0`]]),
      // 5th element = app path override (design opens settings in place; app has a route)
      ['account-settings', 'gp-overview', 'sgOpenAccountSettings()', [], '/executive/settings'],
    ],
  },
  admin: {
    design: 'school-admin-locked.html',
    stateKey: 'admin',
    loginPath: '/beacons/login', email: 'admin.c1@beacons.edu', password: 'Beacons@2026', landing: /\/admin/,
    base: '/admin',
    // ad-siblings / ad-ptm: design pages; app routes assumed /admin/siblings, /admin/ptm (QA decision 2026-12-11)
    pages: { 'ad-overview': '', 'ad-setup': '/setup', 'ad-students': '/students', 'ad-siblings': '/siblings', 'ad-online': '/online', 'ad-tests': '/test-schedule', 'ad-test-reports': '/test-reports', 'ad-ptm': '/ptm', 'ad-reports': '/reports', 'ad-expenses': '/expenses', 'ad-complaints': '/complaints', 'ad-guides': '/guides' },
    labels: { 'ad-overview': 'Overview And Session', 'ad-setup': 'School Setup', 'ad-students': 'Students And Admissions', 'ad-siblings': 'Sibling Links', 'ad-online': 'Online Classes', 'ad-tests': 'Test Schedule', 'ad-test-reports': 'Test Reports', 'ad-ptm': 'Parent Meetings (PTM)', 'ad-reports': 'School Reports', 'ad-expenses': 'Expenses And Assets', 'ad-complaints': 'Complaints And Feedback', 'ad-guides': 'How To Use' },
    regions: ['#content', '#sidebar', '.topbar', '#bnav', '#ticker'],
    refDir: 'admin/ref',
    // app-only pages (no design page): smoke only
    appOnly: { 'ad-attendance': '/admin/attendance', 'ad-timetable': '/admin/timetable', 'ad-syllabus': '/admin/syllabus' },
    subviews: [
      ['account-settings', 'ad-overview', 'sgOpenAccountSettings()', [], '/admin/settings'],
    ],
  },
  accountant: {
    design: 'accountant-locked.html',
    stateKey: 'accountant',
    loginPath: '/beacons/login', email: 'accounts.c1@beacons.edu', password: 'Beacons@2026', landing: /\/accountant/,
    base: '/accountant',
    pages: { 'ac-overview': '', 'ac-classes': '/class-fees', 'ac-challans': '/challans', 'ac-collections': '/collections', 'ac-defaulters': '/defaulters', 'ac-guides': '/guides' },
    labels: { 'ac-overview': 'Overview', 'ac-classes': 'Class Fees', 'ac-challans': 'Fees And Challans', 'ac-collections': 'Collections And Receipts', 'ac-defaulters': 'Defaulters List', 'ac-guides': 'How To Use' },
    regions: ['#content', '#sidebar', '.topbar', '#bnav', '#ticker'],
    refDir: 'accountant/ref',
    // app-only pages (no design page): smoke only
    appOnly: { 'ac-payroll': '/accountant/payroll' },
    subviews: [
      ['class-sheet', 'ac-classes', "ui.acCls='Class One-A';ui.acView='sheet';ui.acSt='all';render()", ['#content tr.click:has-text("Class One-A")']],
      ['challans-structure', 'ac-challans', "ui.chTab='structure';render()", ['#content button:has-text("Fee Structure")']],
      ['account-settings', 'ac-overview', 'sgOpenAccountSettings()', [], '/accountant/settings'],
    ],
  },
  teacher: {
    design: 'teacher-locked.html',
    stateKey: 'teacher',
    loginPath: '/beacons/login', email: 'sarah.ahmed@beacons.edu', password: 'Beacons@2026', landing: /\/teacher/,
    base: '/teacher',
    // t-marks -> app route /teacher/exams (closest existing app route; dev decision 2026-12-11); t-ptm -> new /teacher/ptm
    pages: { 't-overview': '', 't-attendance': '/attendance', 't-diary': '/diary', 't-online': '/online', 't-tests': '/tests', 't-marks': '/exams', 't-feedback': '/feedback', 't-ptm': '/ptm', 't-guides': '/guides' },
    labels: { 't-overview': 'Overview', 't-attendance': 'Daily Attendance', 't-diary': 'Daily Diary And Notices', 't-online': 'Online Classes', 't-tests': 'Test Schedule', 't-marks': 'Exam Marks', 't-feedback': 'Feedback To School', 't-ptm': 'Parent Meetings', 't-guides': 'How To Use' },
    regions: ['#content', '#sidebar', '.topbar', '#bnav', '#ticker'],
    refDir: 'teacher/ref',
    // app-only pages (no design page): smoke only
    appOnly: { 't-students': '/teacher/students', 't-timetable': '/teacher/timetable', 't-syllabus': '/teacher/syllabus' },
    subviews: [
      // QA: overview activity tabs (default tab 'tests' is covered by the page diff)
      ...[['online', 'Online Classes'], ['ptm', 'Parent Meetings'], ['diary', 'Diary']]
        .map(([k, t]) => ['ov-tab-' + k, 't-overview', `ui.tTab='${k}';render()`, [`#content .t-ov-tab:has-text("${t}")`]]),
      ['account-settings', 't-overview', 'sgOpenAccountSettings()', [], '/teacher/settings'],
    ],
  },
  parent: {
    design: 'parent-locked.html',
    stateKey: 'parent',
    loginPath: '/beacons/login', email: 'imran.malik@family.pk', password: 'Beacons@2026', landing: /\/parent/,
    base: '/parent',
    // QA route decision 2026-12-11: route = design id suffix (p-tests -> /tests, p-complaints -> /complaints, p-report -> /report-card, p-ptm -> /ptm)
    pages: { 'p-overview': '', 'p-fees': '/fees', 'p-diary': '/diary', 'p-online': '/online', 'p-tests': '/tests', 'p-report': '/report-card', 'p-complaints': '/complaints', 'p-ptm': '/ptm', 'p-guides': '/guides' },
    labels: { 'p-overview': 'My Children', 'p-fees': 'Fees And Receipts', 'p-diary': 'Daily Diary And Notices', 'p-online': 'Online Classes', 'p-tests': 'Tests And Results', 'p-report': 'Report Card', 'p-complaints': 'Complaints And Feedback', 'p-ptm': 'Parent Meetings', 'p-guides': 'How To Use' },
    regions: ['#content', '#sidebar', '.topbar', '#bnav', '#ticker'],
    appOnly: { 'p-timetable': '/parent/timetable', 'p-syllabus': '/parent/syllabus' },
    refDir: 'parent/ref',
    subviews: [
      ['account-settings', 'p-overview', 'sgOpenAccountSettings()', [], '/parent/settings'],
    ],
  },
};

function roleKey() {
  const a = process.argv.find(x => x.startsWith('--role='));
  return (a ? a.slice(7) : process.env.ROLE) || 'superadmin';
}
const KEY = roleKey();
const R = ROLES[KEY];
// Live-DB logins: web/.env.qa.local (git-ignored, local Docker DB only) -> QA_<ROLE>_EMAIL / QA_<ROLE>_PASSWORD. QA_EMAIL/QA_PASSWORD override for one run.
try { require('fs').readFileSync(path.resolve(__dirname, '../../.env.qa.local'), 'utf8').split('\n').forEach(l => { const m = l.match(/^(QA_[A-Z0-9_]+)=(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2]; }); } catch {}
if (R) {
  const e = process.env.QA_EMAIL || process.env['QA_' + KEY.toUpperCase() + '_EMAIL'], pw = process.env.QA_PASSWORD || process.env['QA_' + KEY.toUpperCase() + '_PASSWORD'];
  if (e && pw && process.env.APP_URL && !/127\.0\.0\.1:3010|localhost:3010/.test(process.env.APP_URL)) { R.email = e; R.password = pw; }
}
if (!R) { console.error(`Unknown ROLE "${KEY}". Known: ${Object.keys(ROLES).join(', ')}`); process.exit(2); }
const designUrl = 'file://' + DESIGN_DIR + '/' + R.design + '?autologin=1';
const QA_OUT = process.env.QA_OUT || '/tmp/ilmchain-qa';

// design: switch page in place (same as the design's own nav)
async function designGo(page, id) { await page.evaluate(([k, id]) => { ui.page[k] = id; render(); }, [R.stateKey, id]); }
async function appLogin(page) {
  await page.goto(APP + R.loginPath, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  // the branded login prefills the principal email; re-fill until hydration stops overwriting it
  for (let i = 0; i < 10; i++) { await page.fill('input[type=email]', R.email); await page.waitForTimeout(300); if (await page.inputValue('input[type=email]') === R.email) break; }
  await page.fill('input[type=password]', R.password);
  await page.keyboard.press('Enter'); await page.waitForURL(R.landing, { timeout: 30000 });
}
const appUrl = id => APP + R.base + (R.pages[id] ?? '');

// strict DOM walker (tag + sorted class + own text + placeholder + title; svg reduced to a signature)
const WALK = (childrenOnly) => `(sel) => { const out=[]; const root=document.querySelector(sel); if(!root) return ['<none>'];
  const N=s=>s.replace(/\\s+/g,' ').trim();
  const rec=(el,d)=>{ if(el.tagName==='svg'){ const sig=N(el.innerHTML).replace(/<\\/\\w+>/g,'').slice(0,60); out.push(' '.repeat(d)+'svg['+(el.getAttribute('width')||'')+'] '+sig); return; }
    if(el.id==='sg-preview-role-nav') return;
    const cls=[...el.classList].filter(c=>!['open','on','entering','show','swap','view-enter','hovering'].includes(c)).sort().join('.');
    const txt0=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('');
    const ph = el.getAttribute('placeholder') ? ' ph='+el.getAttribute('placeholder') : '';
    const ti = el.getAttribute('title') ? ' title='+el.getAttribute('title') : '';
    out.push(' '.repeat(d)+el.tagName.toLowerCase()+(cls?'.'+cls:'')+(N(txt0)?' "'+N(txt0)+'"':'')+ph+ti); [...el.children].forEach(c=>rec(c,d+1)); };
  ${childrenOnly ? '[...root.children].forEach(c=>rec(c,0))' : 'rec(root,0)'}; return out; }`;

module.exports = { PW, R, KEY, ROLES, APP, DESIGN_DIR, designUrl, QA_OUT, designGo, appLogin, appUrl, WALK };
