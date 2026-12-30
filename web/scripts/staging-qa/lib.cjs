// Shared helpers for the STAGING E2E QA skill (.claude/skills/staging-e2e-qa). Never prints secrets.
// Reads web/.env.staging.local (git-ignored). Refuses to run against production, localhost or mock.
const fs = require('fs'), path = require('path');
const WEB = path.resolve(__dirname, '../..');
const ENV_FILE = process.env.STAGING_ENV_FILE || path.join(WEB, '.env.staging.local');
const runDate = () => { // the run folder is the OLDEST docs/qa-staging-* that holds a ledger (the run started there), so a date change at midnight never starts a new ledger
  try { const d = path.join(WEB, '..', 'docs'); const f = fs.readdirSync(d).filter(n => /^qa-staging-\d{4}-\d{2}-\d{2}$/.test(n) && fs.existsSync(path.join(d, n, 'run', 'ledger.json'))).sort(); if (f.length) return f[0].slice('qa-staging-'.length); } catch { /* none yet */ }
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date()); };
const today = process.env.STG_DATE || runDate();
const OUT = process.env.STG_OUT || path.join(WEB, '..', 'docs', `qa-staging-${today}`, 'run'); // durable, same as ledger.cjs; never write passwords or keys here
fs.mkdirSync(OUT, { recursive: true });

function readEnv(f) {
  const o = {};
  try { fs.readFileSync(f, 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) o[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, ''); }); } catch { /* missing */ }
  return o;
}
const env = readEnv(ENV_FILE);
const hostOf = u => { try { return new URL(u).host; } catch { return ''; } };
const prodHost = hostOf(readEnv(path.join(WEB, '.env.prod.local')).NEXT_PUBLIC_SUPABASE_URL || '');
const prodApp = hostOf(readEnv(path.join(WEB, '.env.prod.local')).NEXT_PUBLIC_APP_URL || '') || 'ilmchain-app.vercel.app';

function need(keys) {
  const miss = keys.filter(k => !env[k]);
  if (miss.length) { console.error('MISSING in ' + ENV_FILE + ': ' + miss.join(', ')); process.exit(2); }
}
// Hard safety gate: staging only. Call first in every staging script.
function guard(label) {
  need(['STAGING_URL', 'STAGING_SUPABASE_URL', 'STAGING_SUPABASE_ANON_KEY', 'STAGING_SUPABASE_SERVICE_ROLE_KEY']);
  const fail = m => { console.error(`[${label}] REFUSED: ${m}`); process.exit(2); };
  if (!prodHost) fail('production host unknown (web/.env.prod.local missing), so production cannot be ruled out.');
  const sHost = hostOf(env.STAGING_SUPABASE_URL), aHost = hostOf(env.STAGING_URL);
  if (/^(localhost|127\.)/.test(sHost) || /^(localhost|127\.)/.test(aHost)) fail('target is local; the staging skill is for the hosted staging stack only.');
  if (prodHost && sHost === prodHost) fail(`Supabase host ${sHost} is PRODUCTION.`);
  if (aHost === prodApp) fail(`app host ${aHost} is PRODUCTION.`);
  if (env.STAGING_DB_URL && prodHost && env.STAGING_DB_URL.includes(prodHost.split('.')[0])) fail('STAGING_DB_URL contains the production project ref.');
  return { app: env.STAGING_URL.replace(/\/$/, ''), supa: env.STAGING_SUPABASE_URL.replace(/\/$/, ''), sHost, aHost };
}

const PW = process.env.PLAYWRIGHT_CORE || (process.env.HOME + '/.nvm/versions/node/v26.15.0/lib/node_modules/@playwright/cli/node_modules/playwright-core');
// Vercel deployment protection bypass, added ONLY for the staging origin (adding it to every origin breaks Google Fonts with a CORS error: harness artefact, not an app bug).
async function newContext(browser, extra = {}) {
  const g = guard('ctx');
  const ctx = await browser.newContext(extra);
  await ctx.route('**/*', route => {
    const req = route.request();
    if (hostOf(req.url()) === g.aHost && env.VERCEL_AUTOMATION_BYPASS_SECRET)
      return route.continue({ headers: { ...req.headers(), 'x-vercel-protection-bypass': env.VERCEL_AUTOMATION_BYPASS_SECRET, 'x-vercel-set-bypass-cookie': 'true' } });
    return route.continue();
  });
  return ctx;
}
async function launch() { const { chromium } = require(PW); return chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true }); }

// UI login for any role. loginPath: '/login' (Super Admin) or '/<school-slug>/login'.
async function uiLogin(ctx, loginPath, email, password) {
  // The tester's network drops now and then; a lost page load is retried, a refused login is not.
  for (let attempt = 1; ; attempt++) {
    try { return await uiLoginOnce(ctx, loginPath, email, password); }
    catch (e) { if (attempt === 3 || !/ERR_|page\.fill|page\.goto/.test(e.message)) throw e; await new Promise(z => setTimeout(z, 10000)); }
  }
}
async function uiLoginOnce(ctx, loginPath, email, password) {
  const g = guard('login'); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 160)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
  await page.goto(g.app + loginPath, { waitUntil: 'networkidle', timeout: 90000 });
  for (let i = 0; i < 6; i++) { await page.fill('input[type=email]', email); if ((await page.inputValue('input[type=email]')) === email) break; await page.waitForTimeout(200); }
  await page.fill('input[type=password]', password); await page.keyboard.press('Enter');
  await page.waitForURL(u => !new URL(u).pathname.endsWith('/login'), { timeout: 45000 });
  await page.waitForTimeout(2500);
  return { page, errs, url: page.url() };
}
const api = async (ctx, method, p, body) => {
  const g = guard('api'); const t = Date.now();
  const r = await ctx.request.fetch(g.app + p, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, data: body ? JSON.stringify(body) : undefined });
  return { status: r.status(), ms: Date.now() - t, json: await r.json().catch(() => null) };
};
// Service-role client (verification reads, and volume seeding only after real-path creation was proven). Never use it to "fix" a failing check.
function serviceClient() {
  const g = guard('svc');
  const { createClient } = require(path.join(WEB, 'node_modules/@supabase/supabase-js'));
  return createClient(g.supa, env.STAGING_SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
}
function anonClient() {
  const g = guard('anon');
  const { createClient } = require(path.join(WEB, 'node_modules/@supabase/supabase-js'));
  return createClient(g.supa, env.STAGING_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
}
// Test e-mail addresses: always the owner's inbox with a '+stg-' tag so nothing bounces. Inbox is never read; OTP/links come from the admin API.
const plus = tag => { const [u, d] = (env.STAGING_TEST_EMAIL_BASE || '').split('@'); return `${u}+stg-${tag}@${d}`; };
// Findings log: one line per result, appended to OUT/results.log
const log = (lvl, sec, msg) => { const l = `${lvl} [${sec}] ${msg}`; console.log(l); fs.appendFileSync(path.join(OUT, 'results.log'), l + '\n'); };
module.exports = { WEB, OUT, env, guard, need, PW, launch, newContext, uiLogin, api, serviceClient, anonClient, plus, log, hostOf };
