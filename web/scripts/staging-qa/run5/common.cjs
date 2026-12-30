// Shared helpers for the 5-day real-user run. Logins go to web/.env.staging.local (git-ignored).
const fs = require('fs'), path = require('path');
process.env.STG_OUT = process.env.STG_OUT || path.resolve(__dirname, '../../../../docs/qa-staging-2026-12-29/run');
const L = require('../lib.cjs');
const LOGINS = path.join(L.WEB, '.env.staging.local');
const [user, domain] = L.env.STAGING_TEST_EMAIL_BASE.split('@');
const mail = alias => `${user}+${alias}@${domain}`;
const save = (key, email, pw) => fs.appendFileSync(LOGINS, `${key}_EMAIL=${email}\n${key}_PW=${pw}\n`, { mode: 0o600 });
const logins = () => Object.fromEntries((fs.existsSync(LOGINS) ? fs.readFileSync(LOGINS, 'utf8') : '').split('\n').filter(Boolean).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const wait = ms => new Promise(z => setTimeout(z, ms));
const shot = (p, n) => p.screenshot({ path: path.join(L.OUT, 'shots', n + '.png') });
/** Pick in the app's searchable dropdown: `box` is the trigger, `option` the visible label. */
const choose = async (p, box, option) => { await box.click(); await wait(350); await p.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: new RegExp('^\\s*' + option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$') }).first().click({ timeout: 8000 }); await wait(350); };
// A crash-looping local Docker container resets Chrome's network (ERR_NETWORK_CHANGED), so fetch through Node instead.
// Only GETs are retried: replaying a write could save it twice.
const baseContext = L.newContext;
L.newContext = async (browser, extra) => {
  const ctx = await baseContext(browser, extra); const app = L.guard('ctx'); const key = L.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  await ctx.route('**/*', async route => {
    const req = route.request(); const headers = { ...(await req.allHeaders()) };
    if (key && L.hostOf(req.url()) === app.aHost) Object.assign(headers, { 'x-vercel-protection-bypass': key, 'x-vercel-set-bypass-cookie': 'true' });
    for (let i = 1; ; i++) {
      try { return await route.fulfill({ response: await route.fetch({ headers, maxRedirects: 0, timeout: 60000 }) }); }
      catch (e) { if (req.method() !== 'GET' || i === 3) return route.abort().catch(() => {}); await wait(1500); }
    }
  });
  return ctx;
};
module.exports = { L, mail, save, logins, wait, shot, choose };
