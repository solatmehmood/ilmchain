// Seeded-user credential store: web/.env.staging-users.local (git-ignored, mode 600). Never copied into docs/.
const fs = require('fs'), path = require('path'), L = require('./lib.cjs');
const F = path.join(L.WEB, '.env.staging-users.local');
const load = () => { const o = {}; try { fs.readFileSync(F, 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) o[m[1]] = m[2]; }); } catch {} return o; };
const key = tag => tag.toUpperCase().replace(/[^A-Z0-9]/g, '_');
const save = (tag, email, pw) => { const o = load(); o[key(tag) + '_EMAIL'] = email; o[key(tag) + '_PW'] = pw; fs.writeFileSync(F, Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 }); };
const get = tag => { const o = load(); return { email: o[key(tag) + '_EMAIL'], pw: o[key(tag) + '_PW'] }; };
// Forced first sign-in through the real UI with the temp password returned by the create API; saves the final password.
async function firstSignIn(browser, slug, tag, email, temp, crypto = require('crypto')) {
  const fin = 'Stg' + crypto.randomBytes(5).toString('hex') + '#7'; const g = L.guard('first');
  const ctx = await L.newContext(browser, { viewport: { width: 1440, height: 900 } });
  const r = await L.uiLogin(ctx, `/${slug}/login`, email, temp); const page = r.page; const landed = new URL(r.url).pathname;
  const forced = (await page.locator('body').innerText()).includes('Current Password');
  await page.fill('#sg-pw-cur', temp); await page.fill('#sg-pw-new', fin); await page.fill('#sg-pw-conf', fin);
  await page.getByRole('button', { name: 'Update Password' }).click(); await page.waitForTimeout(3500);
  const svc = L.serviceClient(); const pr = (await svc.from('profiles').select('must_change_password').eq('email', email).single()).data;
  const ok = forced && pr.must_change_password === false;
  L.log(ok ? 'PASS' : 'FAIL', 'first-signin-' + tag, `landed ${landed} forced=${forced} flag_cleared=${pr.must_change_password === false}`);
  if (ok) save(tag, email, fin); await ctx.close(); return ok;
}
// Logged-in API context for a stored user.
async function session(browser, slug, tag) { const u = get(tag); const ctx = await L.newContext(browser); await L.uiLogin(ctx, `/${slug}/login`, u.email, u.pw); return ctx; }
module.exports = { load, save, get, firstSignIn, session };
