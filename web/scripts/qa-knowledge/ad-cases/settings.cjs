const K = require('./lib.cjs'); const S = K.suite('settings');
(async () => {
  const U = K.users(); const { p, log, ctx } = await K.session(U.admin2);
  const prof = async () => K.must(await K.sb.from('profiles').select('full_name,phone,avatar_url,email').eq('email', U.admin2).single(), 'profile');
  const sch = async () => K.must(await K.sb.from('schools').select('accent_color,logo_url,name').eq('slug', K.SLUG).single(), 'school');
  const open = () => K.go(p, '/admin/settings');
  const save = async () => { await p.getByRole('button', { name: 'Save Changes' }).click(); await K.w(2500); };
  const before = await prof(), school0 = await sch();
  await S.t('AD-SET-01', 'Regression', 'Change name and phone, Save Changes, reload', 'Saved in the database and shown after reload and in the header', async () => {
    await open(); await p.fill('#sg-prof-name', 'Adeel Hashmi Khan'); await p.fill('#sg-prof-phone', '+92 300 1234567'); await save(); const d = await prof(); K.eq(d.full_name, 'Adeel Hashmi Khan', 'name'); K.eq(d.phone, '+92 300 1234567', 'phone'); await open(); K.eq(await p.inputValue('#sg-prof-name'), 'Adeel Hashmi Khan', 'name after reload'); K.ok((await p.locator('.menu-btn').innerText()).includes('Adeel Hashmi Khan'), 'header name not updated');
  });
  await S.t('AD-SET-02', 'Regression', 'Clear the name and Save', 'Refused; old name kept', async () => { await open(); await p.fill('#sg-prof-name', ''); await save(); K.eq((await prof()).full_name, 'Adeel Hashmi Khan', 'name'); });
  await S.t('AD-SET-03', 'Regression', 'Type letters as the phone number and Save', 'Refused; old phone kept', async () => { await open(); await p.fill('#sg-prof-phone', 'abcdef'); await save(); K.eq((await prof()).phone, '+92 300 1234567', 'phone'); });
  await S.t('AD-SET-04', 'Regression', 'Edit the name, press Cancel', 'Field returns to the saved value', async () => { await open(); await p.fill('#sg-prof-name', 'Someone Else'); await p.getByRole('button', { name: 'Cancel' }).first().click(); await K.w(800); if (new URL(p.url()).pathname === '/admin/settings') K.eq(await p.inputValue('#sg-prof-name'), 'Adeel Hashmi Khan', 'field'); K.eq((await prof()).full_name, 'Adeel Hashmi Khan', 'database'); });
  await S.t('AD-SET-05', 'Security', 'Login email field, and school name', 'Email is read only; School Admin cannot rename the school', async () => { await open(); K.ok(!(await p.locator('#sg-prof-email').isEditable()), 'email editable'); const r = await K.api(ctx, 'PATCH', '/api/admin/branding', { name: 'Hacked School' }); K.eq((await sch()).name, school0.name, `school name (status ${r.status})`); });
  await S.t('AD-SET-06', 'Regression', 'Back To Overview', 'Opens /admin', async () => { await open(); await p.getByRole('button', { name: 'Back To Overview' }).click(); await p.waitForURL((u) => u.pathname === '/admin', { timeout: 10000 }); });
  await S.t('AD-SET-07', 'Regression', 'Pick a theme colour and Save, reload', 'Colour stored for the school and applied', async () => { await open(); await p.getByRole('button', { name: 'Royal Emerald' }).click(); await K.w(500); await save(); const c = (await sch()).accent_color; K.ok(c && c !== school0.accent_color, 'accent_color still ' + c); return c; });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGNk+M/wnwEImBigAAAaHgIC7lBPxwAAAABJRU5ErkJggg==', 'base64');
  await S.t('AD-SET-08', 'Regression', 'Upload a profile picture, reload, then Remove Picture', 'Picture saved, then removed', async () => {
    await open(); await p.locator('#content input[type=file]').first().setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png }); await K.w(800); await save(); K.ok((await prof()).avatar_url, 'no picture stored'); await open(); await p.getByRole('button', { name: 'Remove Picture' }).click(); await K.w(800); await save(); K.ok(!(await prof()).avatar_url, 'picture still stored');
  });
  await S.t('AD-SET-09', 'Regression', 'Upload a text file as picture', 'Refused', async () => { await open(); await p.locator('#content input[type=file]').first().setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }); await K.w(800); await save(); K.ok(!(await prof()).avatar_url, 'text file stored'); });
  const pw = async (cur, nw, conf = nw) => { await open(); await p.fill('#sg-pw-cur', cur); await p.fill('#sg-pw-new', nw); await p.fill('#sg-pw-conf', conf); await p.getByRole('button', { name: 'Update Password' }).click(); await K.w(3000); };
  const canSignIn = async (pass) => !(await K.L.anon.auth.signInWithPassword({ email: U.admin2, password: pass })).error;
  const NEW = 'NewPass!2026abc';
  await S.t('AD-SET-10', 'Security', 'Change password with a wrong current password', 'Refused', async () => { await pw('wrong-pass-1', NEW); K.ok(!(await canSignIn(NEW)), 'password changed'); });
  await S.t('AD-SET-11', 'Security', 'New password and confirmation differ', 'Refused', async () => { await pw(K.L.TP, NEW, NEW + 'x'); K.ok(await canSignIn(K.L.TP), 'password changed'); });
  await S.t('AD-SET-12', 'Security', 'Change password correctly, then change it back', 'New password signs in, old one does not', async () => { await pw(K.L.TP, NEW); K.ok(await canSignIn(NEW), 'new password rejected'); K.ok(!(await canSignIn(K.L.TP)), 'old password still works'); await pw(NEW, K.L.TP); K.ok(await canSignIn(K.L.TP), 'could not restore'); });
  await S.t('AD-SET-13', 'Security', 'Show password buttons', 'Each toggles its own field', async () => { await open(); await p.fill('#sg-pw-new', 'abc'); await p.getByRole('button', { name: 'Show new password' }).click(); K.eq(await p.locator('#sg-pw-new').getAttribute('type'), 'text', 'type'); K.eq(await p.locator('#sg-pw-cur').getAttribute('type'), 'password', 'other field'); });
  await K.sb.from('profiles').update({ full_name: before.full_name, phone: before.phone }).eq('email', U.admin2); await K.sb.from('schools').update({ accent_color: school0.accent_color }).eq('slug', K.SLUG);
  await S.done(); process.exit(0);
})();
