const K = require('./lib.cjs'); const S = K.suite('owner-syllabus');
(async () => { const { p } = await K.session(K.users().owner); const sid = await K.school(), cid = await K.campus();
  const subs = K.must(await K.sb.from('class_subjects').select('id,session_id,campus_id,school_id').eq('campus_id', cid).limit(2), 's'); const ids = [];
  try {
    const rows = [[0, 'a'], [0, 'b'], [0, 'c'], [0, 'd'], [1, 'e']].map(([i, n]) => ({ school_id: sid, campus_id: cid, session_id: subs[i].session_id, class_subject_id: subs[i].id, term: 'Term 2', unit: 'QA', title: 'QA owner topic ' + n }));
    const made = K.must(await K.sb.from('syllabus_topics').insert(rows).select('id,title'), 'topics'); ids.push(...made.map((m) => m.id));
    K.must(await K.sb.from('topic_progress').insert(made.filter((m) => /[ae]$/.test(m.title)).map((m) => ({ topic_id: m.id, covered_on: '2026-12-01' }))).select('topic_id'), 'progress');
    await S.t('SO-CALC-10', 'Regression', 'Syllabus card: campus with one subject 1 of 4 and another 1 of 1', 'Campus and overall show 40% (covered over total), not the 63% average', async () => { await K.go(p, '/owner'); await K.w(9000); const t = (await p.locator('#content').innerText()).replace(/\s+/g, ' '); const c = t.match(/Syllabus progress.{0,160}/i)[0]; K.ok(/40% covered across campuses/.test(c), c); K.ok(/Gulberg Campus\D*40%/.test(c), c); return c.slice(0, 90); });
  } finally { if (ids.length) { await K.sb.from('topic_progress').delete().in('topic_id', ids); await K.sb.from('syllabus_topics').delete().in('id', ids); } }
  await S.done(); process.exit(0); })();
