// Full E2E journey (2026-12-29): real actions through the screen, database only to verify. LOCAL DB, test server 3012 (email captured). State in $E2E_OUT/state.json.
const fs = require('fs'), path = require('path');
const L = require('../sa-lib.cjs'); const { sb } = L;
const { chromium } = require(L.PW);
const OUT = process.env.E2E_OUT; const APP = L.APP; const SF = path.join(OUT, 'state.json');
const state = fs.existsSync(SF) ? JSON.parse(fs.readFileSync(SF, 'utf8')) : {};
const save = () => fs.writeFileSync(SF, JSON.stringify(state, null, 1));
const w = (ms) => new Promise((r) => setTimeout(r, ms));
const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error.message); return r.data; };
const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => ok(a === b, `${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
const mails = (to) => fs.readFileSync(path.join(OUT, 'mail.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse).filter((m) => m.to[0].email === to);
const tempPassword = (to) => { const t = mails(to).map((m) => (m.textContent || '') + ' ' + (m.htmlContent || '').replace(/<[^>]+>/g, ' ')).join('\n'); const m = t.match(/password[^:\n]*:\s*([^\s<]+)/i); return m && m[1]; };
let browser;
const errors = [];
/** A signed-in window for one person; kept open so cross-role effects can be read straight away. */
async function open(who, route, email, password, width = 1440) {
  browser ||= await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${who} pageerror ${e.message.slice(0, 160)}`));
  p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|ERR_NETWORK_CHANGED/.test(m.text()) && errors.push(`${who} console ${m.text().slice(0, 160)}`));
  p.on('response', (r) => r.status() >= 500 && errors.push(`${who} ${r.status()} ${r.url().replace(APP, '').slice(0, 120)}`));
  await p.goto(APP + route, { waitUntil: 'networkidle', timeout: 90000 });
  for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await w(200); if ((await p.inputValue('input[type=email]')) === email) break; }
  await p.fill('input[type=password]', password); await p.keyboard.press('Enter');
  await p.waitForURL((u) => !new URL(u).pathname.endsWith('/login'), { timeout: 30000 });
  await w(3000);
  return { ctx, p, ...ui(p) };
}
function ui(p) {
  const d = '.drawer.open';
  const go = async (r) => { await p.goto(APP + r, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#content h1', { timeout: 30000 }); await w(3000); };
  const click = async (re, scope = '#content') => { await p.locator(`${scope} button:visible, ${scope} a.btn:visible`).filter({ hasText: re instanceof RegExp ? new RegExp(re.source.replace(/ /g, "\\s+"), "i") : re }).first().click({ timeout: 10000 }); await w(1000); };
  const fill = (name, value, scope = d) => p.locator(`${scope} [name="${name}"]:visible`).first().fill(String(value));
  /** Pick from a searchable dropdown found by its field label or aria-label. */
  const pick = async (label, option, scope = d) => {
    const s = p.locator(scope);
    let box = s.locator(`input[aria-label="${label}"]`);
    if (!(await box.count())) box = s.locator('.field, .sg-field, label').filter({ hasText: label }).locator('input.ss-input, input[role=combobox], .ss-wrap input:not([type=hidden])');
    await box.first().click({ timeout: 8000 }); await w(400);
    await p.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: typeof option === 'string' ? new RegExp('^\\s*' + option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'i') : option }).first().click({ timeout: 8000 }); await w(600);
  };
  const text = async (sel = '#content') => (await p.locator(sel).first().innerText()).replace(/\s+/g, ' ');
  const has = async (s, sel) => { const t = await text(sel); ok(t.includes(s), `missing "${s}" in: ${t.slice(0, 300)}`); };
  const toast = async () => (await p.locator('.toast:visible, #toasts > *').allInnerTexts()).join(' | ').replace(/\s+/g, ' ');
  return { go, click, fill, pick, text, has, toast, d };
}
let pass = 0, fail = 0;
/** One journey step. A failed step leaves a screenshot and the run goes on. */
async function step(id, what, who, fn) {
  const before = errors.length;
  try { const note = await fn(); const e = errors.slice(before); ok(!e.length, 'errors: ' + e.join(' ; ')); pass++; console.log(`PASS ${id} ${what}${note ? ' · ' + note : ''}`); }
  catch (e) { fail++; console.log(`FAIL ${id} ${what} :: ${(process.env.E2E_DEBUG ? e.message.slice(0, 900) : e.message.split('\n')[0].slice(0, 400))}`); if (who?.p) await who.p.screenshot({ path: path.join(OUT, `fail-${id}.png`) }).catch(() => {}); }
  save();
}
const done = async () => { console.log(`== ${pass} pass, ${fail} fail`); save(); if (browser) await browser.close(); process.exit(0); };
module.exports = { L, sb, APP, OUT, state, save, w, must, ok, eq, mails, tempPassword, open, step, done, errors };
