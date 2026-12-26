const K = require('./lib.cjs'); const S = K.suite('online'); const fs = require('fs');
const fmtD = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(d);
const day = (n) => fmtD(new Date(Date.now() + n * 864e5));
const time = (minsFromNow) => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date(Date.now() + minsFromNow * 6e4));
(async () => {
  const U = K.users(); const { p, log, ctx } = await K.session(U.admin); const sid = await K.school(), cid = await K.campus();
  const A = K.must(await K.sb.from('classes_sections').select('*').eq('campus_id', cid).eq('grade', 'Class One').eq('section', 'A'), 'c')[0];
  const ses = K.must(await K.sb.from('academic_sessions').select('id').eq('school_id', sid).eq('is_default', true), 's')[0].id;
  await K.sb.from('online_classes').delete().eq('campus_id', cid);
  const row = (subject, date, t, extra = {}) => ({ school_id: sid, campus_id: cid, session_id: ses, class_name: 'Class One-A', subject, teacher_id: A.teacher_id, class_date: date, class_time: t, platform: 'Zoom', meeting_url: 'https://zoom.us/j/1234567890', status: 'Scheduled', duration_min: 40, attendees_count: 0, ...extra });
  K.must(await K.sb.from('online_classes').insert([
    row('English', day(-2), '09:00 AM', { status: 'Completed', attendees_count: 24 }),
    row('Science', day(-20), '09:00 AM', { status: 'Completed', attendees_count: 10 }),
    row('Urdu', day(3), '10:00 AM'),
    row('Mathematics', day(0), time(-10)),
    row('Social Studies', day(0), time(-60), { duration_min: 90 }),
    row('Computer Science', day(-1), '11:00 AM', { status: 'Cancelled' }),
  ]).select(), 'ins');
  const size = (await K.sb.from('students').select('id', { count: 'exact', head: true }).eq('class_id', A.id).eq('is_active', true)).count;
  const open = async () => { await K.go(p, '/admin/online'); await K.w(1500); };
  const text = async () => (await p.locator('#content').innerText()).replace(/\s+/g, ' ');
  const rows = async () => (await p.locator('#content tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  const rowOf = async (s) => (await rows()).find((r) => r.includes(s)) || '';
  const tab = async (re) => { await p.locator('#content button', { hasText: re }).first().click(); await K.w(500); };
  await S.t('AD-ONL-01', 'Smoke', 'Open the page with past, live, upcoming and cancelled classes', 'All listed with class, teacher and platform', async () => { await open(); K.eq((await rows()).length, 5, 'rows (cancelled one hidden)'); K.ok((await rowOf('English')).includes('Class One-A'), 'class missing'); });
  await S.t('AD-ONL-02', 'Regression', 'A class that started 10 minutes ago', 'Shown Live', async () => { await open(); const r = await rowOf('Mathematics'); K.ok(/Live/i.test(r), r); });
  await S.t('AD-ONL-03', 'Regression', 'A 90-minute class that started 60 minutes ago', 'Still Live (uses the class’s own duration)', async () => { await open(); const r = await rowOf('Social Studies'); K.ok(/Live/i.test(r), r); });
  await S.t('AD-ONL-04', 'Regression', 'A cancelled class', 'Not listed and not counted in History or attendance', async () => { await open(); K.eq(await rowOf('Computer Science'), '', 'cancelled class listed'); });
  await S.t('AD-ONL-05', 'Regression', 'Tabs Today, Live, Scheduled, History', 'Count in the tab equals the rows: 2, 2, 1, 2', async () => { const got = []; for (const [re, n] of [[/^Today/, 2], [/^Live/, 2], [/^Scheduled/, 1], [/^History/, 2]]) { await open(); await tab(re); const rc = (await rows()).length; const lbl = +(await p.locator('#content button', { hasText: re }).first().innerText()).match(/\((\d+)\)/)[1]; got.push(`${re.source.slice(1)} tab ${lbl} rows ${rc}`); K.ok(lbl === rc && rc === n, got.join(', ') + ' expected ' + n); } return got.join(', '); });
  await S.t('AD-ONL-06', 'Regression', 'Attendance (7d) card', 'Attendees over class strength for classes held in the last 7 days', async () => { await open(); const t = await text(); const g = t.match(/Attendance \(7d\) (\d+|—)%? (\d+) of (\d+) seats/i); K.ok(g, t.slice(0, 400)); K.eq(+g[2], 24, 'attended'); K.eq(+g[3], size, 'seats'); K.eq(+g[1], Math.round((24 / size) * 100), 'pct'); });
  await S.t('AD-ONL-07', 'Regression', 'Search, class filter and teacher filter', 'Only matching sessions', async () => { await open(); await p.fill('#content input[type=search]', 'Urdu'); await K.w(400); K.eq((await rows()).length, 1, 'search'); await p.fill('#content input[type=search]', 'zzzqq'); await K.w(400); K.ok(/No online classes match/i.test(await text()), 'no empty message'); await p.fill('#content input[type=search]', ''); await K.choose(p, p.locator('#content input[aria-label="Filter by class"]'), 'Class Two-A'); await K.w(400); K.ok(/No online classes match/i.test(await text()), 'class filter'); });
  await S.t('AD-ONL-08', 'Regression', 'Export with the Scheduled tab', 'File holds that session only', async () => { await open(); await tab(/^Scheduled/); const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export', exact: true }).click()]); const f = fs.readFileSync(await dl.path(), 'utf8').trim().split('\n'); K.eq(f.length - 1, 1, 'rows'); K.ok(f[1].includes('Urdu') && f[1].includes(day(3)), f[1]); });
  await S.t('AD-ONL-09', 'Regression', 'View a session', 'Details open with class, subject and time', async () => { await open(); await p.locator('#content tbody tr', { hasText: 'English' }).locator('button').last().click(); await K.w(900); const t = await p.locator('.drawer.open').innerText(); for (const x of ['English', 'Class One-A']) K.ok(t.includes(x), 'missing ' + x); K.ok(!/join time|joined at/i.test(t) || /not recorded/i.test(t), 'invented join log'); });
  await S.t('AD-ONL-10', 'Security', 'Admin of another campus or school changes a session by API', 'Refused', async () => { const x = K.must(await K.sb.from('online_classes').select('*').eq('campus_id', cid).eq('subject', 'Urdu'), 'x')[0]; for (const who of [U.admin2, U.otherAdmin]) { const o = await K.session(who, who === U.otherAdmin ? { slug: 'qa-sunrise' } : {}); const r = await K.api(o.ctx, 'PATCH', '/api/teacher/online-classes', { id: x.id, status: 'Cancelled' }); K.ok(r.status >= 400, `${who} got ${r.status}`); await o.ctx.close(); } K.eq(K.must(await K.sb.from('online_classes').select('status').eq('id', x.id).single(), 'y').status, 'Scheduled', 'status'); });
  await S.t('AD-ONL-11', 'Smoke', 'Open the page', 'No console errors or failed requests', async () => { log.console.length = 0; log.net.length = 0; await open(); K.ok(!log.console.length && !log.net.length, log.console[0] || log.net[0]); });
  await S.done(); process.exit(0);
})();
