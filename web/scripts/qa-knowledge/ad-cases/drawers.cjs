// Screenshots of one form drawer per role, to compare their layout. Writes nothing.
const K = require('./lib.cjs'); const S = K.suite('drawers');
const U = K.users();
(async () => {
  const sid = await K.school(), cid = await K.campus();
  const teacher = K.must(await K.sb.from('profiles').select('email').eq('school_id', sid).eq('full_name', 'Eman Khan').single(), 't').email;
  const list = [
    ['admin', U.admin, '/admin/students', /Add Student/], ['owner', U.owner, '/owner/staff', /Add Staff/],
    ['teacher', teacher, '/teacher/diary', /Post|Add/],
  ];
  for (const [role, email, route, button] of list) {
    await S.t(`DRW-${role}`, 'Regression', `${role}: open a form drawer`, 'Opens, form sits in a card, no sideways scroll', async () => {
      const { p, log } = await K.session(email); await K.go(p, route); await K.w(2500);
      await p.locator('#content').getByRole('button', { name: button }).first().click(); await p.locator('[role=dialog]:visible').last().waitFor(); await K.w(900);
      await p.screenshot({ path: `${K.OUT}/shots/drw-${role}.png` });
      K.ok(await p.evaluate(() => [...document.querySelectorAll('.drawer .d-body')].every((d) => d.scrollWidth <= d.clientWidth)), 'sideways scroll'); K.ok(!log.console.length, log.console[0]);
    });
  }
  await S.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
