// School Admin calendar entries as the parent sees them. Adds marks and events on the throwaway school, then puts both back.
const K = require('./lib.cjs'); const S = K.suite('holiday');
const PARENT = 'qa-cg-parent1@ilmchain.test';
(async () => {
  const U = K.users(); const sid = await K.school(), cid = await K.campus();
  const key = `ui:admin:${sid}:${cid}`;
  const before = K.must(await K.sb.from('platform_settings').select('value').eq('key', key).maybeSingle(), 'ui');
  const pid = K.must(await K.sb.from('profiles').select('id').eq('email', PARENT).single(), 'parent').id;
  const kid = K.must(await K.sb.from('parent_students').select('student_id, students(campus_id, session_id)').eq('parent_id', pid), 'kids').find((k) => k.students.campus_id === cid);
  const kids = K.must(await K.sb.from('parent_students').select('student_id').eq('parent_id', pid), 'all').map((k) => k.student_id);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date()), month = today.slice(0, 7);
  const day = (n) => `${month}-${String(n).padStart(2, '0')}`;
  const marked = [[1, 'Present'], [2, 'Absent'], [3, 'Late'], [7, 'Leave']];
  const had = K.must(await K.sb.from('attendance').select('*').in('student_id', kids).in('att_date', marked.map(([d]) => day(d))), 'had');
  const events = [
    { id: 'qa-h-past', date: day(4), title: 'QA Past Holiday', who: 'All grades', type: 'Holiday' },
    { id: 'qa-h-next', date: day(31), title: 'QA Coming Holiday', who: '', type: 'Holiday' },
    { id: 'qa-tour', date: day(30), title: 'QA School Tour', who: 'Class Three', type: 'Event' },
    { id: 'qa-gone', date: day(29), title: 'QA Removed Holiday', who: '', type: 'Holiday' },
  ];
  const put = async (delEvents) => K.must(await K.sb.from('platform_settings').upsert({ key, value: { ...(before?.value ?? {}), admin: { ...(before?.value?.admin ?? {}), events, delEvents } } }, { onConflict: 'key' }), 'put');
  try {
    for (const [d, status] of marked) K.must(await K.sb.from('attendance').upsert({ school_id: sid, campus_id: cid, session_id: kid.students.session_id, student_id: kid.student_id, att_date: day(d), status: status === 'Leave' ? 'Absent' : status, note: status === 'Leave' ? 'Leave' : null }, { onConflict: 'student_id,att_date' }), 'mark');
    await put(['qa-gone']);
    const { p, ctx, log } = await K.session(PARENT);
    const open = async () => { await K.go(p, '/parent'); await p.locator('.pc-days').waitFor({ timeout: 30000 }); await K.w(1500); };
    const cls = async (n) => p.locator(`.pc-day[title^="${String(n).padStart(2, '0')} "]`).getAttribute('class');
    await S.t('PA-HOL-01', 'Smoke', 'Past and coming holiday in the current month', 'Both days show as Holiday; counted; a coming one is in Announcements', async () => { await open(); K.ok(/\bH\b/.test(await cls(4)), await cls(4)); K.ok(/\bH\b/.test(await cls(31)), await cls(31)); const t = await p.locator('#content').innerText(); K.ok(/Holiday\s+2/.test(t), 'count'); K.ok(t.includes('QA Coming Holiday') && /Leave\s+1/.test(t) && !t.includes('QA Past Holiday'), 'announcements'); });
    await S.t('PA-HOL-02', 'Regression', 'A coming school tour', 'In Announcements, not marked on attendance', async () => { K.ok((await p.locator('#content').innerText()).includes('QA School Tour'), 'missing'); K.ok(!/\bH\b/.test(await cls(30)), await cls(30)); });
    await S.t('PA-HOL-03', 'Regression', 'A holiday the admin removed', 'Not shown', async () => { K.ok(!(await p.locator('#content').innerText()).includes('QA Removed'), 'shown'); K.ok(!/\bH\b/.test(await cls(29)), 'marked'); });
    await S.t('PA-ATT-20', 'Regression', 'Present, Absent, Late and Leave days', 'Each day is filled in its own colour', async () => { for (const [d, st] of marked) K.ok(new RegExp(`\\b${st === 'Leave' ? 'Lv' : st[0]}\\b`).test(await cls(d)), `${d} ${await cls(d)}`); await p.screenshot({ path: K.OUT + '/shots/holiday.png', fullPage: true }); });
    await S.t('PA-HOL-04', 'Security', 'Parent data call', 'Only calendar fields; no other admin data', async () => { const r = await K.api(ctx, 'GET', '/api/parent/children'); const e = (r.json.data ?? r.json).events; K.eq(e.length, 3, 'count'); K.eq(Object.keys(e[0]).sort().join(), 'classes,date,id,title,type,who', 'keys'); K.ok(!/delEvents|delStaff/.test(JSON.stringify(r.json)), 'leak'); });
    await S.t('PA-HOL-05', 'Smoke', 'Open the page', 'No console errors', async () => { log.console.length = 0; await open(); K.ok(!log.console.length, log.console[0]); });
  } finally {
    if (before) await K.sb.from('platform_settings').update({ value: before.value }).eq('key', key); else await K.sb.from('platform_settings').delete().eq('key', key);
    await K.sb.from('attendance').delete().in('student_id', kids).in('att_date', marked.map(([d]) => day(d)));
    if (had.length) await K.sb.from('attendance').insert(had);
  }
  await S.done(); process.exit(0);
})();
