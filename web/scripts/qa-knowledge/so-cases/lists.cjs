// School Owner lists: complaints, alumni, announcements, staff, students. LOCAL DB ONLY. Env: QA_SLUG + QA_PREFIX, after seed-extra.cjs.
const fs = require('fs');
const K = require('../ad-cases/lib.cjs'); const S = K.suite('so-lists');
const P = process.env.QA_PREFIX || 'qa-cg';
(async () => {
  const { p } = await K.session(`${P}-owner@ilmchain.test`); const sid = await K.school(); const { sb, must } = K;
  const all = async (t, sel) => { const out = []; for (let i = 0; ; i += 1000) { const r = must(await sb.from(t).select(sel).eq('school_id', sid).order('id').range(i, i + 999), t); out.push(...r); if (r.length < 1000) return out; } };
  const camps = must(await sb.from('campuses').select('id,name').eq('school_id', sid).order('created_at'), 'c'); const [c1, c2] = camps;
  const open = async (r) => { await K.go(p, '/owner' + r); await K.w(2500); };
  const rows = async () => (await p.locator('#content tbody tr:visible').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')).filter((x) => !/Nothing matches|No .* (yet|match)/i.test(x));
  const text = async () => (await p.locator('#content').innerText()).replace(/\s+/g, ' ');
  const pick = async (label, option) => { await p.locator(`#content input[aria-label="${label}"]`).first().click(); await K.w(400); await p.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: new RegExp('^\\s*' + option + '(\\s*\\(\\d+\\))?\\s*$') }).first().click({ timeout: 8000 }); await K.w(1100); };
  const type = async (label, v) => { await p.fill(`#content input[aria-label="${label}"]`, v); await K.w(700); };
  const tab = async (name) => { await p.locator('#content [role=tab], #content .segx button, #content .seg button').filter({ hasText: new RegExp('^\\s*' + name) }).first().click(); await K.w(800); };
  const card = async (label, value) => { const t = await text(); K.ok(new RegExp(`${label} ${value}(\\D|$)`).test(t), `card ${label} != ${value}: ${t.slice(0, 260)}`); };
  const csv = async () => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.locator('#content button', { hasText: /^\s*Export\s*$/ }).first().click()]); return fs.readFileSync(await d.path(), 'utf8').trim().split(/\r?\n/).slice(1); };

  const issues = await all('issues', 'id,campus_id,type,status,subject');
  const isCards = async (list) => { await card('Total', list.length); await card('Open', list.filter((x) => x.status === 'Open').length); await card('In Review', list.filter((x) => x.status === 'In Review').length); await card('Resolved', list.filter((x) => x.status === 'Resolved').length); K.eq((await rows()).length, list.length, 'rows'); };
  await S.t('SO-ISS-03', 'Regression', 'Complaints And Feedback: search, status, type, campus', 'List follows the filters', async () => { await open('/complaints'); K.eq((await rows()).length, issues.length, 'all rows');
    await type('Search issues', 'Broken fan'); K.eq((await rows()).length, issues.filter((x) => x.subject.includes('Broken fan')).length, 'search'); await type('Search issues', '');
    for (const [s, f] of [['Not Resolved', (x) => x.status !== 'Resolved'], ['In Review', (x) => x.status === 'In Review'], ['Resolved', (x) => x.status === 'Resolved']]) { await pick('Filter issues by status', s); K.eq((await rows()).length, issues.filter(f).length, s); } await pick('Filter issues by status', 'All Statuses');
    for (const [t, n] of [['Complaints', 'Complaint'], ['Suggestions', 'Suggestion'], ['Feedback', 'Feedback']]) { await tab(t); K.eq((await rows()).length, issues.filter((x) => x.type === n).length, t); } await tab('All');
    await pick('Filter issues by campus', c2.name); K.eq((await rows()).length, issues.filter((x) => x.campus_id === c2.id).length, 'campus'); });
  await S.t('SO-ISS-04', 'Regression', 'Complaints And Feedback cards, filters and View', '4 cards follow type and campus; status and search narrow the list; View opens the issue', async () => { await open('/complaints'); await isCards(issues);
    await tab('Complaints'); await isCards(issues.filter((x) => x.type === 'Complaint')); await pick('Filter issues by campus', c1.name); const l = issues.filter((x) => x.type === 'Complaint' && x.campus_id === c1.id); await isCards(l);
    await pick('Filter issues by status', 'Resolved'); K.eq((await rows()).length, l.filter((x) => x.status === 'Resolved').length, 'status'); await card('Total', l.length);
    await p.locator('#content tbody tr').first().getByRole('button', { name: 'View' }).click(); await K.w(1200); K.ok((await p.locator('.drawer.open').innerText()).includes(l.find((x) => x.status === 'Resolved').subject), 'drawer subject'); });
  await S.t('SO-ISS-02', 'Regression', 'Overview: click Open issues', 'Complaints And Feedback opens on Not Resolved', async () => { await open(''); await p.locator('#content button', { hasText: 'Open Issues' }).first().click(); await K.w(3000); K.ok(p.url().includes('/owner/complaints'), p.url()); K.eq(await p.locator('#content input[aria-label="Filter issues by status"]').inputValue(), 'Not Resolved', 'status'); K.eq((await rows()).length, issues.filter((x) => x.status !== 'Resolved').length, 'rows'); });

  const alumni = must(await sb.from('students').select('id,campus_id,status,full_name').eq('school_id', sid).neq('status', 'active'), 'al');
  await S.t('SO-ALU-01', 'Regression', 'Alumni: tabs, session and campus filters, Export', 'Filters change cards and list; Export follows filters', async () => { await open('/alumni'); K.eq((await rows()).length, alumni.length, 'all'); await card('Total Alumni', alumni.length); await card('Passed Out', alumni.filter((x) => x.status === 'passed_out').length); await card('Left School', alumni.filter((x) => x.status === 'left').length);
    await tab('Passed Out'); K.eq((await rows()).length, alumni.filter((x) => x.status === 'passed_out').length, 'passed tab'); await pick('Filter by campus', c2.name); const l = alumni.filter((x) => x.status === 'passed_out' && x.campus_id === c2.id); K.eq((await rows()).length, l.length, 'campus'); await card('Campuses', 1);
    const f = await csv(); K.eq(f.length, l.length, 'csv rows'); K.ok(f.every((x) => l.some((s) => x.includes(s.full_name))), 'csv names');
    const box = p.locator('#content input[aria-label="Filter by session"]'); await box.click(); await K.w(400); const opts = await p.locator('.ss-list:visible .ss-opt-lbl').allInnerTexts(); K.ok(opts.length >= 2, 'no session option: ' + opts); await p.locator('.ss-list:visible .ss-opt-lbl').nth(1).click(); await K.w(800); K.eq((await rows()).length, l.length, 'session ' + opts[1]); });

  const notices = await all('notices', 'id,campus_id,title');
  await S.t('SO-ANN-01', 'Regression', 'Announcements: status tabs, campus filter and search', 'They filter; no email column; columns centred', async () => { await open('/notices'); K.eq((await rows()).length, notices.length, 'all'); await tab('Published'); K.eq((await rows()).length, notices.length, 'published'); await tab('Upcoming'); K.eq((await rows()).length, 0, 'upcoming'); await tab('All');
    await pick('Filter announcements by campus', c1.name); const n = (await rows()).length; K.ok(n === notices.filter((x) => x.campus_id === c1.id).length || n === notices.filter((x) => !x.campus_id || x.campus_id === c1.id).length, 'campus rows ' + n); await pick('Filter announcements by campus', 'All Campuses');
    await type('Search announcements', 'All campus'); K.eq((await rows()).length, 1, 'search'); await type('Search announcements', '');
    K.ok(!/e-?mail/i.test((await p.locator('#content thead').innerText())), 'email column');
    const al = await p.locator('#content thead th').evaluateAll((h) => h.map((e) => getComputedStyle(e).textAlign)); K.ok(al.slice(1).every((a) => a === 'center'), 'align ' + al); });

  const people = (await all('profiles', 'id,campus_id,role,full_name,email,is_active')).filter((x) => x.is_active && ['admin', 'accountant', 'teacher'].includes(x.role));
  const staffRows = () => p.locator('#content tbody tr:visible').count();
  await S.t('SO-STAFF-10', 'Regression', 'Staff Directory: role tabs, search and campus', 'They filter the lists', async () => { await open('/staff'); K.eq(await staffRows(), people.length, 'all');
    for (const [t, r] of [['School Admins', 'admin'], ['Accountants', 'accountant'], ['Teachers', 'teacher']]) { await tab(t); K.eq(await staffRows(), people.filter((x) => x.role === r).length, t); }
    await tab('All Roles'); await pick('Filter by campus', c2.name); K.eq(await staffRows(), people.filter((x) => x.campus_id === c2.id).length, 'campus'); const one = people.find((x) => x.campus_id === c2.id && x.role === 'accountant'); await type('Search staff', one.email); K.eq(await staffRows(), 1, 'search'); });
  await S.t('SO-STAFF-08', 'Regression', 'Filter campus and role, then Export', 'File holds only the filtered rows', async () => { await open('/staff'); await pick('Filter by campus', c2.name); await tab('Teachers'); const l = people.filter((x) => x.campus_id === c2.id && x.role === 'teacher'); const f = await csv(); K.eq(f.length, l.length, 'csv rows'); K.ok(l.every((x) => f.some((r) => r.includes(x.email))), 'csv emails'); });

  const studs = (await all('students', 'id,campus_id,class_name,roll_no,admission_no,full_name,is_active')).filter((s) => s.is_active);
  const ORDER = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
  await S.t('SO-STU-01', 'Regression', 'Students: class filter, search, change page; 1440 and 390', 'Only that class, classes in school order, 20 rows per page, no overflow', async () => { await open('/students'); K.eq(await staffRows(), 20, 'page size');
    const box = p.locator('#content input[aria-label="Filter by class"]'); await box.click(); await K.w(500); const opts = (await p.locator('.ss-list:visible .ss-opt-lbl').allInnerTexts()).slice(1); const got = opts.map((o) => ORDER.findIndex((n) => o.includes(n))); K.ok(got.every((v, i) => !i || got[i - 1] <= v), 'order ' + opts); await box.click(); await K.w(300);
    await pick('Filter by class', 'Class One-A'); let r = await rows(); const inA = studs.filter((x) => x.class_name === 'Class One-A' && x.campus_id === c1.id); const only = (list) => list.every((x) => inA.some((s) => x.includes(s.full_name))); K.ok(r.length === 20 && only(r), 'class filter');
    const next = p.getByRole('button', { name: 'Next' }); const first = r[0]; if (await next.isEnabled()) { await next.click(); await K.w(700); r = await rows(); K.ok(r[0] !== first && only(r), 'page 2'); }
    const s = inA[2]; await type('Search students', s.full_name); r = await rows(); K.ok(r.length && r.every((x) => x.includes(s.full_name)), 'search');
    await p.setViewportSize({ width: 390, height: 844 }); await K.w(900); K.ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), 'overflow 390'); await p.setViewportSize({ width: 1440, height: 900 }); });
  await S.t('SO-STU-02', 'Regression', 'Students: search a roll number', 'Roll numbers shown, no admission numbers; that roll number found', async () => { await open('/students'); await pick('Filter by class', 'Class One-A'); const s = studs.filter((x) => x.class_name === 'Class One-A' && x.campus_id === c1.id).sort((a, b) => b.roll_no - a.roll_no)[0]; const before = await rows(); K.ok(!before.some((x) => new RegExp(`Roll No\\. ${s.roll_no}\\b`).test(x)), 'already on page 1'); await type('Search students', String(s.roll_no)); const r = await rows(); K.ok(r.some((x) => new RegExp(`Roll No\\. ${s.roll_no}\\b`).test(x)), 'not found'); K.ok(r.length < before.length && r.every((x) => new RegExp(`Roll No\\. \\d*${s.roll_no}`).test(x) || x.toLowerCase().includes(String(s.roll_no))), `unfiltered: ${r.slice(0, 3)}`); K.ok(!studs.some((x) => r.join(' ').includes(x.admission_no + ' ')), 'admission number shown'); });
  await S.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
