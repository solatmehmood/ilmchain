// Shared helpers for the School Admin case runners (run 2). LOCAL DB ONLY (sa-lib guard). Test school: qa-citygrammar (seed.cjs).
const fs = require('fs'), path = require('path');
const L = require('../sa-lib.cjs'); const { sb } = L;
const { chromium } = require(L.PW);
const APP = L.APP, OUT = L.OUT, SLUG = process.env.QA_SLUG || 'qa-citygrammar';
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const must = (r, w) => { if (r.error) throw new Error(w + ': ' + r.error.message); return r.data; };
const w = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
async function session(email, { width = 1440, height = 900, slug = SLUG, password = L.TP } = {}) {
  browser ||= await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const p = await ctx.newPage(); const log = { console: [], net: [] };
  p.on('console', (m) => m.type() === 'error' && log.console.push(m.text().slice(0, 200)));
  p.on('pageerror', (e) => log.console.push('pageerror ' + e.message.slice(0, 200)));
  p.on('requestfailed', (r) => r.url().startsWith(APP) && !/ERR_ABORTED/.test(r.failure()?.errorText || '') && log.net.push(`FAILED ${r.failure()?.errorText} ${r.url().replace(APP, '').slice(0, 100)}`));
  p.on('response', (r) => r.status() >= 400 && log.net.push(`${r.status()} ${r.request().method()} ${r.url().replace(APP, '').slice(0, 120)}`));
  await p.goto(`${APP}/${slug}/login`, { waitUntil: 'networkidle', timeout: 90000 });
  for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await w(200); if ((await p.inputValue('input[type=email]')) === email) break; }
  await p.fill('input[type=password]', password); await p.keyboard.press('Enter');
  await p.waitForURL((u) => !new URL(u).pathname.endsWith('/login'), { timeout: 30000 });
  return { ctx, p, log };
}
/** Open an admin page and wait until the school data is in. */
async function go(p, route) {
  await p.goto(APP + route, { waitUntil: 'networkidle', timeout: 90000 });
  await p.waitForFunction(() => !/Loading…/.test(document.querySelector('#content')?.innerText || 'Loading…'), null, { timeout: 30000 }).catch(() => {});
  await w(600);
}
const api = async (ctx, method, p, body) => { const r = await ctx.request.fetch(APP + p, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, data: body ? JSON.stringify(body) : undefined }); return { status: r.status(), json: await r.json().catch(() => null) }; };

/* Case results: one JSON file per module; report.cjs writes them into docs/qa-cases/admin/test-cases.md. */
function suite(module) {
  const rows = [];
  async function t(id, tag, steps, expected, fn) {
    let result, note = '';
    try { note = (await fn()) || ''; result = 'Pass'; }
    catch (e) { result = 'Fail'; note = String(e.message).split('\n')[0].slice(0, 300); if (process.env.DEBUG_CASES) console.log(String(e.message).slice(0, 900)); }
    rows.push({ id, tag, steps, expected, result, note });
    console.log(`${result.toUpperCase()} ${id} ${result === 'Fail' ? note : note.slice(0, 120)}`);
  }
  async function done() {
    fs.writeFileSync(path.join(OUT, `cases-${module}.json`), JSON.stringify(rows, null, 1));
    console.log(`== ${module}: ${rows.filter((r) => r.result === 'Pass').length} pass, ${rows.filter((r) => r.result === 'Fail').length} fail`);
    if (browser) await browser.close();
  }
  return { t, done };
}
const eq = (actual, expected, what) => { if (String(actual) !== String(expected)) throw new Error(`${what}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`); };
const ok = (cond, what) => { if (!cond) throw new Error(what); };
const users = () => ({ admin: 'qa-cg-admin1@ilmchain.test', admin2: 'qa-cg-admin2@ilmchain.test', owner: 'qa-cg-owner@ilmchain.test', accountant: 'qa-cg-acct1@ilmchain.test', otherAdmin: 'qa-sr-admin@ilmchain.test' });
const school = async () => must(await sb.from('schools').select('id').eq('slug', SLUG).single(), 'school').id;
const campus = async (name = 'Gulberg Campus') => must(await sb.from('campuses').select('id').eq('school_id', await school()).eq('name', name).single(), 'campus').id;
const sessionId = async () => must(await sb.from('academic_sessions').select('id,name').eq('school_id', await school()).eq('is_default', true).single(), 'session');
module.exports = { sessionId, L, sb, must, w, session, go, api, suite, eq, ok, users, school, campus, APP, OUT, SLUG };
/** Choose an option in the app's searchable dropdown (design/Select). `box` is the input locator. */
module.exports.choose = async (p, box, option) => { await box.click(); await w(350); const o = p.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: new RegExp('^\\s*' + option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$') }); await o.first().click({ timeout: 8000 }); await w(350); };
/** Pick a day in the app's calendar button (`box` = the [name] button). Returns false when the day is disabled. */
module.exports.pickDate = async (p, box, iso) => {
  const [y, m, d] = iso.split('-').map(Number); await box.click(); await w(300);
  await p.selectOption('[aria-label="Select year"]', String(y)); await p.selectOption('[aria-label="Select month"]', String(m));
  const day = p.locator('[aria-label="Select month"]').locator('xpath=ancestor::div[.//span[text()="Su"]][1]').getByRole('button', { name: String(d), exact: true });
  const can = await day.isEnabled(); if (can) await day.click(); else await p.keyboard.press('Escape'); await w(300); return can;
};
