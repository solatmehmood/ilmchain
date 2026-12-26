const K = require('./lib.cjs'); const S = K.suite('gaps3');
(async () => {
  const cid = await K.campus(), ses = (await K.sessionId()).id; const { ctx } = await K.session(K.users().admin);
  await S.t('AD-ALU-04', 'Regression', 'Move Back an alumnus of an earlier year', 'Refused', async () => {
    const old = K.must(await K.sb.from('students').select('id').eq('campus_id', cid).eq('is_active', false).in('status', ['passed_out', 'left']).neq('session_id', ses).limit(1), 'a')[0]; K.ok(old, 'no earlier-year alumnus');
    const r = await K.api(ctx, 'POST', '/api/promotion', { action: 'move_back', student_id: old.id }); K.ok(r.status === 400, 'status ' + r.status + ' ' + JSON.stringify(r.json));
    return JSON.stringify(r.json).slice(0, 100);
  });
  await S.done(); process.exit(0);
})();
