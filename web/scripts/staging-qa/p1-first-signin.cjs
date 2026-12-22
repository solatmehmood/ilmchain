// Phase 1: owner first sign-in (forced password change) via real UI. Temp password set with auth.admin.updateUserById (disclosed in report).
// Final passwords go to web/.env.staging-users.local (git-ignored). Usage: node p1-first-signin.cjs <slug> <ownerTag>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const L = require('./lib.cjs'); const g = L.guard('p1-first-signin');
const [slug, tag] = process.argv.slice(2); const email = L.plus(tag); const svc = L.serviceClient();
const USERS = path.join(L.WEB, '.env.staging-users.local');
const rp = () => 'Tmp' + crypto.randomBytes(5).toString('hex') + '!9';
(async () => {
  const { data } = await svc.auth.admin.listUsers({ perPage: 200 }); const u = data.users.find(x => x.email === email); if (!u) throw new Error('no user ' + email);
  const temp = rp(), finalPw = 'Stg' + crypto.randomBytes(5).toString('hex') + '#7';
  await svc.auth.admin.updateUserById(u.id, { password: temp });
  const b = await L.launch(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const r = await L.uiLogin(ctx, `/${slug}/login`, email, temp); const page = r.page;
  L.log('INFO', 'first-signin-' + slug, 'landed ' + new URL(r.url).pathname);
  await page.screenshot({ path: path.join(L.OUT, 'shots', `p1-first-${slug}.png`) });
  const forced = (await page.locator('body').innerText()).includes('Current Password');
  L.log(forced ? 'PASS' : 'FAIL', 'first-signin-' + slug, 'forced change card visible: ' + forced);
  // try navigating elsewhere: should still be forced?
  await page.fill('#sg-pw-cur', temp); await page.fill('#sg-pw-new', finalPw); await page.fill('#sg-pw-conf', finalPw);
  const fp = new URL(r.url).pathname.split('/')[1]; await page.goto(g.app + '/' + fp + '/fees', { waitUntil: 'networkidle' }).catch(() => {}); L.log('INFO', 'forced-nav-' + slug, 'while forced, /' + fp + '/fees -> ' + new URL(page.url()).pathname);
  await page.goto(g.app + new URL(r.url).pathname, { waitUntil: 'networkidle' }); await page.fill('#sg-pw-cur', temp); await page.fill('#sg-pw-new', finalPw); await page.fill('#sg-pw-conf', finalPw);
  await page.getByRole('button', { name: 'Update Password' }).click(); await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(L.OUT, 'shots', `p1-first-${slug}-after.png`) });
  L.log('INFO', 'first-signin-' + slug, 'after change url ' + new URL(page.url()).pathname);
  const prof = (await svc.from('profiles').select('must_change_password').eq('id', u.id).single()).data;
  L.log(prof.must_change_password === false ? 'PASS' : 'FAIL', 'first-signin-' + slug, 'must_change_password=' + prof.must_change_password);
  // old fails, new works
  const ctx2 = await L.newContext(b); let oldOk = true; try { await L.uiLogin(ctx2, `/${slug}/login`, email, temp); } catch { oldOk = false; }
  L.log(oldOk ? 'FAIL' : 'PASS', 'first-signin-' + slug, 'old temp password rejected: ' + !oldOk);
  const ctx3 = await L.newContext(b); const n = await L.uiLogin(ctx3, `/${slug}/login`, email, finalPw);
  L.log('PASS', 'first-signin-' + slug, 'new password works, landing ' + new URL(n.url).pathname);
  fs.appendFileSync(USERS, `${tag.toUpperCase().replace(/-/g, '_')}_EMAIL=${email}\n${tag.toUpperCase().replace(/-/g, '_')}_PW=${finalPw}\n`, { mode: 0o600 });
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
