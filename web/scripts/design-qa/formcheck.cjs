// Form-error parity (design formError()): message text, .show replay on same-message resubmit, .invalid marks on empty
// required fields (removed on next input), error scrolled into view, invalid input not saved (overlay stays open).
// ROLE=<key> node formcheck.cjs   CASES=a,b limits   DUMP=1 prints the field labels of each overlay (design + app).
// Steps: [] = submit with the form's defaults; [[label, value], ...] = set fields (label = .lbl text without '*') then submit.
const { PW, KEY, APP, designUrl, designGo, appLogin } = require('./roles.cjs');
const { chromium } = require(PW);
const pa = (t) => `.page-actions button:has-text("${t}")`;
const click = s => x => x.click(s);
const C = {
  parent: [
    ['p-cf', 'p-complaints', click(pa('Send Message')), '/parent/complaints', click(pa('Send Message')), [[], [['Subject', 'QA subject only']], [['Details', 'QA details only']]]],
  ],
  teacher: [
    ['t-diary', 't-diary', click(pa('Post Diary')), '/teacher/diary', click(pa('Post Diary')), [[]]],
    ['t-feedback', 't-feedback', click(pa('Submit Feedback')), '/teacher/feedback', click(pa('Submit Feedback')), [[]]],
    ['t-ptm', 't-ptm', click(pa('Schedule PTM')), '/teacher/ptm', click(pa('Schedule PTM')), [[], [['Agenda', 'QA'], ['Start', '11:00'], ['End', '10:00']]]],
    ['t-test', 't-tests', click(pa('Schedule Test')), '/teacher/tests', click(pa('Schedule Test')), [[], [['Title', 'QA'], ['Syllabus', 'QA'], ['Date', '2020-01-06']]]],
  ],
  admin: [
    ['ad-exp', 'ad-expenses', click(pa('Record Expense')), '/admin/expenses', click(pa('Record Expense')), [[], [['Description', 'QA'], ['Amount', '0']]]],
    ['ad-admit', 'ad-overview', click('#content [data-action="add-student"]'), '/admin', click('#content button:has-text("Add Student")'), [[], [['Full name', 'QA'], ['Guardian', 'QA'], ['Phone', '12345']]]],
    ['ad-family', 'ad-siblings', click(pa('Link Siblings')), '/admin/siblings', click(pa('Link Siblings')), [[], [['Parent', 'QA'], ['Phone', '+92 '], ['Login email', 'qa@x.com']]]],
    ['ad-test', 'ad-tests', click(pa('Schedule Test')), '/admin/test-schedule', click(pa('Schedule Test')), [[], [['Title', 'QA'], ['Syllabus', 'QA'], ['Date', '2020-01-06']]]],
    ['ad-class-add', 'ad-setup', click('[data-action="add-class"]'), '/admin/setup', click('#content button:has-text("Add Section")'), [[['Capacity', '0']], [['Capacity', '30'], ['Section', 'A']]]],
    ['ad-class-edit', 'ad-setup', click('#su-cls tbody tr:has-text("Class One-A")'), '/admin/setup', click('#su-cls tbody tr:has-text("Class One-A")'), [[['Capacity', '1']]]],
    ['ad-profile', 'ad-setup', click('[data-action="edit-profile"]'), '/admin/setup', click('#content button:has-text("Edit Profile")'), [[['School name', '']], [['Email', 'bad']]]],
    ['ad-session', 'ad-setup', click('[data-action="edit-session"]'), '/admin/setup', click('#content button:has-text("Edit Session")'), [[['Start date', '2026-08-01'], ['End date', '2026-01-01']]]],
    ['ad-policy', 'ad-setup', click('[data-action="edit-policy"]'), '/admin/setup', click('#content button:has-text("Edit Rules")'), [[['Sibling', '150']]]],
    ['ad-staff', 'ad-setup', click('[data-action="add-staff"]'), '/admin/setup', click('#content button:has-text("Add Staff")'), [[], [['Full name', 'QA'], ['Login email', '@dup']]]],
    ['ad-fee', 'ad-setup', async d => { await d.click('#content [title="Edit staff member"] >> nth=1'); await d.waitForTimeout(500); await d.locator('#drawer :is(label,div):has(> span.lbl:text-is("Status")) select').first().selectOption({ index: 1 }); await d.click('#drawer .d-foot .btn-primary'); await d.waitForTimeout(800); await d.evaluate(() => A['edit-fee'](document.querySelector('#content [data-action="edit-fee"]'))); }, '/admin/setup',
      async a => { await a.click('#content [title="Edit staff member"] >> nth=1'); await a.waitForTimeout(600); await a.locator('.drawer.open :is(label,div):has(> span.lbl:text-is("Status")) select').first().selectOption({ index: 1 }); await a.click('.drawer.open .d-foot .btn-primary'); await a.waitForTimeout(1000); await a.keyboard.press('Escape'); await a.waitForTimeout(400); await a.click('#content button:has-text("Edit fee") >> nth=0'); }, [[['Tuition', '-5']]]],
    ['ad-cmp-reply', 'ad-complaints', click('#content button:has-text("View / Reply") >> nth=0'), '/admin/complaints', click('#content button:has-text("View / Reply") >> nth=0'), [[]]],
    ['ad-siblings-pick', 'ad-siblings', click(pa('Link Siblings')), '/admin/siblings', click(pa('Link Siblings')), [[['Parent', 'QA'], ['Phone', '+92 300 1234567'], ['Login email', 'qa@x.com']]]],
  ],
  superadmin: [
    ['sa-add-school', 'sa-overview', click('.page-actions .btn-primary'), '/super-admin', click('.page-actions .btn-primary:has-text("Add School")'), [[]]],
  ],
  accountant: [
    ['ac-pay', 'ac-overview', click(pa('Record Payment')), '/accountant', click(pa('Record Payment')), [[]]],
    ['ac-activity', 'ac-challans', click('#content button:has-text("Add Activity Charge")'), '/accountant/challans', click('#content button:has-text("Add Activity Charge")'), [[]]],
    ['ac-customize', 'ac-challans', async d => { await d.click('#content tbody .btn-link.mono >> nth=0'); await d.waitForTimeout(500); await d.click('#modal button:has-text("Customize Voucher")'); }, '/accountant/challans', async a => { await a.click('#content tbody .btn-link.mono >> nth=0'); await a.waitForTimeout(700); await a.click('.drawer.open button:has-text("Customize Voucher")'); }, [[['Concession Type', 'Custom'], ['Discount Amount', '500'], ['Reason', '']]]],
  ],
  group: [
    ['gs-add', 'gp-staff', click('.page-actions [data-action="gs-add"]'), '/executive/staff', click('.page-actions button:has-text("Add Staff Member")'), [[]]],
    ['gp-new-notice', 'gp-notices', click(pa('New Announcement')), '/executive/notices', click(pa('New Announcement')), [[]]],
    ['gp-edit-campus', 'gp-campus', async d => { await d.evaluate(() => sgExploreCampus('1-DHA')); await d.waitForTimeout(600); await d.click('#content button:has-text("Edit Campus Info")'); }, '/executive/campuses', async a => { await a.click('#content button:has-text("Explore") >> nth=0'); await a.waitForTimeout(900); await a.click('#content button:has-text("Edit Campus Info")'); }, [[['Campus name', ''], ['Code', '']]]],
    ['gp-add-expense', 'gp-finance', click(pa('Add Expense')), '/executive/finance', click(pa('Add Expense')), [[]]],
  ],
};
const CASES = (C[KEY] || []).filter(c => !process.env.CASES || process.env.CASES.split(',').includes(c[0]));
const DROOT = ':is(#drawer,#modal).open', AROOT = ':is(.drawer,.modal).open';
const labels = (p, root) => p.evaluate(root => { const r = [...document.querySelectorAll(root)].pop(); if (!r) return null;
  return [...r.querySelectorAll('.field')].map(f => (f.querySelector('.lbl')?.textContent || '').trim() + (f.querySelector('.lbl i') ? '' : '(opt)') + ':' + (f.querySelector('input:not([type=hidden]),select,textarea')?.tagName || '-')); }, root);
const setFields = (p, root, fills) => p.evaluate(([root, fills]) => { const r = [...document.querySelectorAll(root)].pop(); const miss = [];
  for (let [lb, v] of fills) {
    const f = [...r.querySelectorAll('.field')].find(f => (f.querySelector('.lbl')?.textContent || '').replace('*', '').trim().toLowerCase().startsWith(lb.toLowerCase()));
    const inp = f && f.querySelector('input:not([type=hidden]),select,textarea'); if (!inp) { miss.push(lb); continue; }
    if (v === '@dup') v = ((document.querySelector('#content [title="Edit staff member"]')?.closest('tr')?.innerText || '').match(/[\w.+-]+@[\w-]+\.[\w.]+/) || [''])[0].toUpperCase();
    const proto = inp.tagName === 'SELECT' ? HTMLSelectElement.prototype : inp.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(inp, v); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
  } return miss; }, [root, fills]);
const submit = (p, root) => p.evaluate(root => { const r = [...document.querySelectorAll(root)].pop();
  const b = [...r.querySelectorAll(':is(.d-foot,.m-foot) .btn-primary, :is(.d-foot,.m-foot) button[type=submit]')].filter(b => b.offsetParent).pop() || r.querySelector('button[type=submit]'); b.click(); return b.textContent.trim(); }, root);
const probe = (p, root) => p.evaluate(root => { const r = [...document.querySelectorAll(root)].pop(); if (!r) return { open: false };
  const e = r.querySelector('.form-error'); const er = e && e.getBoundingClientRect();
  let inView = null; if (e && e.textContent.trim()) { let sc = e.parentElement; while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement; const sr = sc && sc !== document.body ? sc.getBoundingClientRect() : { top: 0, bottom: innerHeight }; inView = er.top >= sr.top - 1 && er.bottom <= sr.bottom + 1 && er.bottom <= innerHeight + 1; }
  const inv = [...r.querySelectorAll('.invalid')].map(i => (i.closest('.field')?.querySelector('.lbl')?.textContent || i.name || i.tagName).replace('*', '').trim());
  const toast = [...document.querySelectorAll('#toasts .toast, .toast')].map(t => t.textContent.replace(/\s+/g, ' ').trim()).pop() || '';
  const docInv = document.querySelectorAll('.invalid').length;
  return { open: true, toast, docInv, err: e ? e.textContent.trim() : '<no .form-error>', show: !!(e && e.classList.contains('show')), inView, inv }; }, root);
const watch = (p, root) => p.evaluate(root => { const r = [...document.querySelectorAll(root)].pop(); window.__mut = { err: 0, inv: 0 };
  window.__mo && window.__mo.disconnect(); window.__mo = new MutationObserver(ms => ms.forEach(m => { if (m.target.classList.contains('form-error')) window.__mut.err++; else if (/invalid/.test(m.oldValue || '') || m.target.classList.contains('invalid')) window.__mut.inv++; }));
  window.__mo.observe(r, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true }); }, root);
const typeFirstInvalid = (p, root) => p.evaluate(root => { const r = [...document.querySelectorAll(root)].pop(); const i = r.querySelector('.invalid'); if (!i) return null;
  if (i.tagName !== 'SELECT') { const proto = i.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(i, (i.value || '') + (i.type === 'date' ? '' : 'x')); }
  i.dispatchEvent(new Event('input', { bubbles: true })); return i.classList.contains('invalid'); }, root);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const a = await ctx.newPage(); const errs = []; a.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  await appLogin(a);
  let bad = 0;
  for (const [name, dpg, dOpen, apath, aOpen, steps] of CASES) {
    for (let si = 0; si < steps.length; si++) {
      const fills = steps[si];
      const d = await ctx.newPage(); await d.goto(designUrl); await d.waitForTimeout(400); await designGo(d, dpg); await d.waitForTimeout(500);
      try { await a.goto(APP + apath, { timeout: 90000 }); await a.waitForTimeout(1800); } catch (e) { console.log(name, 'APP LOAD FAIL'); await d.close(); continue; }
      const res = {};
      for (const [k, p, open, root] of [['design', d, dOpen, DROOT], ['app', a, aOpen, AROOT]]) {
        try { await open(p); await p.waitForTimeout(800); } catch (e) { res[k] = { fail: 'open ' + e.message.split('\n')[0] }; continue; }
        if (process.env.DUMP && si === 0) console.log(name, k, JSON.stringify(await labels(p, root)));
        const miss = await setFields(p, root, fills); await p.waitForTimeout(200);
        await submit(p, root); await p.waitForTimeout(900);
        const r1 = await probe(p, root);
        let replay = null, inv2 = null, cleared = null;
        if (r1.open && r1.err && r1.err !== '<no .form-error>' && r1.show) {
          await watch(p, root); await submit(p, root); await p.waitForTimeout(700);
          const m = await p.evaluate(() => window.__mut); const r2 = await probe(p, root);
          replay = `${m.err > 0 && r2.err === r1.err && r2.show ? 'Y' : 'N'}(${m.err})`; inv2 = m.inv;
          if (r1.inv.length) { const still = await typeFirstInvalid(p, root); cleared = still === false ? 'Y' : 'N'; }
        }
        res[k] = { ...r1, miss, replay, invRemark: inv2, clearedOnInput: cleared };
      }
      const D = res.design, A = res.app;
      const same = D && A && !D.fail && !A.fail && D.err === A.err && D.show === A.show && D.open === A.open && JSON.stringify(D.inv) === JSON.stringify(A.inv) && D.inView === A.inView && (D.replay || '')[0] === (A.replay || '')[0] && D.clearedOnInput === A.clearedOnInput && D.docInv === A.docInv && (D.toast || '').replace(/\s*Close$/, '') === (A.toast || '').replace(/\s*Close$/, '');
      if (!same) bad++;
      console.log(`${same ? 'SAME' : 'DIFF'} ${name}#${si} fills=${JSON.stringify(fills)}\n  design ${JSON.stringify(D)}\n  app    ${JSON.stringify(A)}`);
      await d.close(); await a.keyboard.press('Escape').catch(() => {});
    }
  }
  console.log(`TOTAL DIFF ${bad}`); if (errs.length) console.log('APP PAGE ERRORS', errs);
  await b.close();
})();
