// Controls sweep: enumerate EVERY visible control on every page of a role, exercise each one, and report
// enumerated vs exercised counts, so nothing is skipped silently.
//
// Usage (dev server on :3010, mock mode is the safe default):
//   ROLE=<superadmin|group|admin|accountant|teacher|parent|all> [PAGES=id1,id2] [OUT=/tmp/ilmchain-qa] \
//   [DESTRUCTIVE=1] [SUBMIT=1] [MAX=400] node web/scripts/qa-knowledge/controls-sweep.cjs
//
// What it does per page
//   links      internal <a href> is clicked and must navigate to its href; external/mailto/tel are listed as SKIPPED.
//   buttons    each is clicked; it must produce an effect (route change, drawer/modal, toast, request, DOM change, download,
//              dialog). No effect = NO-EFFECT. Playwright actionability failures = CLICK-BLOCKED (covered/overlapped/hidden).
//   in-page    a click that changes the page in place (tabs, filters) queues the new controls found in that state (depth 2).
//   drawers    every drawer/modal that opens is swept: fields listed (type, required, maxlength, label), bad input typed into
//              each field (edge values incl. XSS/SQL/emoji/RTL, never submitted), empty submit (must show a validation error,
//              stay open, and fire no write request), Esc must close it.
//   selects    every option is selected (cap 12) and must not raise errors.
//   telemetry  console.error, pageerror, unhandledrejection, HTTP >= 400, broken images, dialogs from injected XSS.
//   a11y       buttons without accessible name, inputs without label/placeholder/aria-label (INFO).
// Destructive buttons (delete/remove/deactivate/lock/reset...) are LISTED and skipped unless DESTRUCTIVE=1; with it they are
// clicked, a confirm popup must appear, and only "No"/"Cancel" is pressed. Sign-out/logout is always skipped.
// SUBMIT=1 additionally fills each drawer form with valid sample values (prefix "QA-") and submits it once. Writes data: use
// only on a throw-away local/staging DB. Mock mode keeps it session-only.
// Exit code 1 when there is at least one FINDING.
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs');
guard('controls-sweep');
const dq = path.resolve(__dirname, '../design-qa');
const KEYS = process.env.ROLE && process.env.ROLE !== 'all' ? [process.env.ROLE] : ['superadmin', 'group', 'admin', 'accountant', 'teacher', 'parent'];
const OUT = process.env.OUT || '/tmp/ilmchain-qa';
const MAX = +(process.env.MAX || 400);
const REPEAT = +(process.env.REPEAT ?? 3); // identical row actions: exercise the first N, list the rest as skipped (0 = all)
const DESTRUCTIVE = process.env.DESTRUCTIVE === '1', SUBMIT = process.env.SUBMIT === '1';
fs.mkdirSync(OUT, { recursive: true });

const CTRL = 'button, a[href], input:not([type=hidden]), select, textarea, [role=tab], [role=switch], [role=menuitem], [data-action], summary, th[onclick], tr.click, [onclick]';
// 2026-12-16 (QA run 3): switches/toggles and page-level Save buttons write to REAL rows (Features switches changed Apex/rereer `features`, Plans "Include X in <plan>" emptied `ui:superadmin.planIncluded`, Billing Save rewrote billing_rules). Treated as state-changing.
const DESTR = /\b(include .{1,60} in (starter|growth|enterprise)|(enable|disable) all|save (starter|growth|enterprise) plan|save billing rules|save rules|(fees|attendance|diary|examinations|expenses|complaints|sibling|online|test|parent-teacher|multi-campus|students|how to use)[^"]{0,40} for [^"]{1,60}|delete|remove|deactivat|suspend|un?lock|reset|clear all|archive|revoke|terminate|force sign|wipe|purge|restore|mark (as )?paid|record payment|send|resend|notify|approve|reject|publish|activate|cancel (plan|subscription)|confirm payment)/i; // anything that changes pre-existing rows or sends mail (found 2026-12-15: Deleted-page Restore un-deleted a real school during a read-only sweep)
const SIGNOUT = /(sign ?out|log ?out)/i;
const SUBMITLIKE = /\b(save|add|create|submit|send|record|confirm|apply|update|issue|publish|schedule|mark|approve|import|generate|post|invite|assign|enrol|enroll|request|book)/i;
const CANCELLIKE = /\b(cancel|close|no|back|dismiss)\b/i;

// ---------- page side helpers (serialised into the page) ----------
const ENUM = ({ scopes, CTRL }) => {
  const N = s => (s || '').replace(/\s+/g, ' ').trim();
  const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[aria-hidden="true"]'); };
  const out = [], counts = {};
  for (const sc of scopes) {
    const root = document.querySelector(sc.sel); if (!root) continue;
    for (const e of root.querySelectorAll(CTRL)) {
      if (!seen(e) || e.closest('#sidebar,#bnav,#toasts,#cmdk,.form-error')) continue;
      const tag = e.tagName.toLowerCase(), type = e.getAttribute('type') || '';
      const text = N(e.innerText || e.value || '').slice(0, 40);
      const label = e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('placeholder') || e.getAttribute('name') || e.getAttribute('data-action') || '';
      const base = `${sc.name}|${tag}${type ? ':' + type : ''}|${text}|${label}`;
      counts[base] = (counts[base] || 0) + 1;
      out.push({ key: base + '|' + counts[base], region: sc.name, tag, type, text, label, href: e.getAttribute('href') || '', disabled: e.disabled || e.getAttribute('aria-disabled') === 'true', req: e.required || e.getAttribute('aria-required') === 'true', maxlength: e.maxLength > 0 && e.maxLength < 1e6 ? e.maxLength : 0,
        named: !!(text || label || N(e.getAttribute('aria-labelledby')) || (e.labels && e.labels.length) || e.closest('label') || e.querySelector('svg title')), cls: [...e.classList].slice(0, 3).join('.') });
    }
  }
  return out;
};
const FIND = ({ key, scopes, CTRL }) => { // re-tag the element with this key (state may have re-rendered)
  document.querySelectorAll('[data-qa-cur]').forEach(e => e.removeAttribute('data-qa-cur'));
  const list = []; const N = s => (s || '').replace(/\s+/g, ' ').trim(), counts = {};
  for (const sc of scopes) { const root = document.querySelector(sc.sel); if (!root) continue;
    for (const e of root.querySelectorAll(CTRL)) {
      const r = e.getBoundingClientRect(), s = getComputedStyle(e);
      if (!(r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[aria-hidden="true"]')) || e.closest('#sidebar,#bnav,#toasts,#cmdk,.form-error')) continue;
      const tag = e.tagName.toLowerCase(), type = e.getAttribute('type') || '', text = N(e.innerText || e.value || '').slice(0, 40);
      const label = e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('placeholder') || e.getAttribute('name') || e.getAttribute('data-action') || '';
      const base = `${sc.name}|${tag}${type ? ':' + type : ''}|${text}|${label}`; counts[base] = (counts[base] || 0) + 1;
      if (base + '|' + counts[base] === key) { e.setAttribute('data-qa-cur', '1'); return true; }
    } }
  return false;
};
const SNAP = () => ({ c: document.querySelector('#content')?.innerHTML.length + ':' + (document.querySelector('#content')?.innerText || '').length, top: document.querySelector('.topbar')?.innerHTML.length || 0, body: document.body.className, toasts: document.querySelectorAll('#toasts .toast').length, scroll: getComputedStyle(document.body).overflow, menus: [...document.querySelectorAll('[role=menu],[role=listbox],.menu.open,.dropdown.open,[class*=pop].open,[class*=menu].show')].filter(e => { const r = e.getBoundingClientRect(), st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'; }).length, opened: !!window.__opened });
const OVERLAY = () => { const o = [...document.querySelectorAll('.drawer.open,.modal.open')].filter(e => e.getBoundingClientRect().width > 0); const e = o[o.length - 1]; return e ? { kind: e.classList.contains('drawer') ? 'drawer' : 'modal', title: (e.querySelector('.d-head,.m-head,h2,h3')?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60) } : null; };
const HIDEN_IMG = () => [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.getBoundingClientRect().width > 0).map(i => i.src.slice(-60));

const EDGE = {
  text: ['', '   ', 'a', 'x'.repeat(300), 'x'.repeat(5000), "<img src=x onerror=alert('QA-XSS')>", "<script>alert('QA-XSS')</script>", "'; DROP TABLE students;--", '😀🎓', 'مرحبا اردو', ' lead-trail '],
  email: ['not-an-email', 'a@b', 'x'.repeat(300) + '@x.com'],
  number: ['-1', '0', '1e9', 'abc', '99999999999999999999', '1.234'],
  tel: ['abc', '+92 300 0000000', '0'.repeat(40)],
  password: ['x'.repeat(300)],
};
const SAMPLE = { text: 'QA-Sample', email: 'qa-sample@example.com', number: '10', tel: '+923000000000', url: 'https://example.com', date: '2026-12-20', time: '10:00', password: 'QA-Sample@2026' };

(async () => {
  let findings = 0;
  const report = [];
  for (const key of KEYS) {
    process.env.ROLE = key;
    delete require.cache[require.resolve(dq + '/roles.cjs')];
    const { PW, R, APP, appLogin } = require(dq + '/roles.cjs');
    const { chromium } = require(PW);
    const pages = { ...R.pages, ...Object.fromEntries(Object.entries(R.appOnly || {}).map(([k, v]) => [k, v.slice(R.base.length)])), settings: '/settings' };
    const ids = process.env.PAGES ? process.env.PAGES.split(',') : Object.keys(pages);
    const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    await ctx.addInitScript(() => { window.print = () => {}; window.open = u => { window.__opened = u; return null; }; });
    if (process.env.SELFTEST === '1') await ctx.addInitScript(() => { // seeded faults: the sweep must report NO-EFFECT for #qa-dead and CLICK-BLOCKED for #qa-covered
      const put = () => { const c = document.querySelector('#content'); if (!c || document.getElementById('qa-dead')) return;
        document.body.insertAdjacentHTML('beforeend', '<div id="qa-fault" style="position:fixed;left:240px;bottom:8px;z-index:50;background:#fff;padding:6px;display:flex;gap:12px"><button id="qa-dead" type="button">QA Dead Button</button><span style="position:relative"><button id="qa-covered" type="button">QA Covered Button</button><span style="position:absolute;inset:0;z-index:9999;background:rgba(0,0,0,.01)"></span></span></div>'); };
      setTimeout(() => setInterval(put, 300), 4000); });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    let step = 'login', events = { req: 0, writes: [], dl: 0, dlg: 0 }, errs = [];
    const F = []; // findings for this role
    const dedupe = new Set();
    const find = (level, page_, check, msg) => { const dk = level + page_ + check + msg; if (dedupe.has(dk)) return; dedupe.add(dk); F.push({ level, page: page_, check, msg }); if (level === 'FINDING') findings++; console.log(`${level} ${key}/${page_} ${check}: ${msg}`); };
    page.on('pageerror', e => errs.push(['pageerror', e.message.slice(0, 140)]));
    page.on('console', m => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errs.push(['console', m.text().slice(0, 140)]));
    page.on('response', r => { if (r.status() >= 400) errs.push(['http', `${r.status()} ${r.request().method()} ${r.url().replace(APP, '').slice(0, 90)}`]); });
    page.on('request', r => { if (/\/api\/|supabase\.co\/rest|supabase\.co\/auth/.test(r.url())) { events.req++; if (r.method() !== 'GET') events.writes.push(r.method() + ' ' + r.url().replace(APP, '').slice(0, 80)); } });
    page.on('download', () => events.dl++);
    page.on('dialog', d => { events.dlg++; if (/QA-XSS/.test(d.message())) find('FINDING', cur, 'XSS-EXEC', `injected script ran (${step})`); d.dismiss().catch(() => {}); });
    let cur = 'login';
    await appLogin(page);
    const flushErrs = where => { for (const [t, m] of new Map(errs.map(e => [e.join('|'), e])).values()) find('FINDING', cur, 'TELEMETRY', `${t}: ${m} (${where})`); errs = []; };

    for (let pi = 0; pi < ids.length; pi++) {
      const id = ids[pi]; cur = id;
      const url = APP + R.base + pages[id];
      const scopes = [{ name: 'content', sel: '#content' }, ...(pi === 0 ? [{ name: 'topbar', sel: '.topbar' }] : []), ...(process.env.SELFTEST === '1' ? [{ name: 'selftest', sel: '#qa-fault' }] : [])];
      const goPage = async () => { await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await page.waitForSelector('#content', { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(process.env.SELFTEST === '1' ? 5000 : 900); };
      const closeOverlays = async () => { for (let i = 0; i < 3 && await page.evaluate(OVERLAY); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(350); } };
      const locate = async k => (await page.evaluate(FIND, { key: k, scopes, CTRL })) ? page.locator('[data-qa-cur="1"]') : null;
      const stat = { enumerated: 0, exercised: 0, skipped: [], noeffect: 0, drawers: 0, fields: 0, edgeTyped: 0 };
      await goPage(); errs = [];
      const all = await page.evaluate(ENUM, { scopes, CTRL });
      // a11y
      for (const c of all) if (!c.named && c.tag !== 'tr' && c.tag !== 'th' && !c.disabled) find('INFO', id, 'A11Y-NONAME', `${c.tag}${c.type ? ':' + c.type : ''} .${c.cls} has no text, label, aria-label or title`);
      const imgs = await page.evaluate(HIDEN_IMG); imgs.forEach(s => find('FINDING', id, 'BROKEN-IMG', s));

      // ---- breadth-first queue: state path (clicks to reach the state) + control key
      const queue = all.map(c => ({ path: [], c })), done = new Set(), known = new Set(all.map(c => c.key)), swept = new Set(), rep = {};
      stat.enumerated = all.length;
      const reach = async path => { await goPage(); for (const pk of path) { const l = await locate(pk); if (!l) return false; await l.click({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(450); } return true; };

      async function sweepOverlay(depthLabel) {
        const ov = await page.evaluate(OVERLAY); if (!ov) return;
        if (swept.has(ov.kind + ov.title)) { stat.drawers++; return; } // same drawer opened again from another row: already swept in full
        swept.add(ov.kind + ov.title);
        stat.drawers++;
        const root = ov.kind === 'drawer' ? '.drawer.open' : '.modal.open';
        const label = `${id} > ${ov.kind} "${ov.title}"`;
        const fields = await page.evaluate(({ root }) => [...document.querySelectorAll(root + ' input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), ' + root + ' select, ' + root + ' textarea')]
          .filter(e => e.getBoundingClientRect().width > 0).map((e, i) => ({ i, tag: e.tagName.toLowerCase(), type: e.getAttribute('type') || (e.tagName === 'TEXTAREA' ? 'textarea' : e.tagName === 'SELECT' ? 'select' : 'text'), name: e.name || e.getAttribute('placeholder') || e.getAttribute('aria-label') || '', req: e.required || e.getAttribute('aria-required') === 'true' || /\*/.test((e.closest('label,.field,.fg')?.innerText || '').slice(0, 80)), max: e.maxLength > 0 && e.maxLength < 1e6 ? e.maxLength : 0, val: e.value, ro: e.readOnly || e.disabled, named: !!(e.labels?.length || e.getAttribute('aria-label') || e.getAttribute('placeholder') || e.closest('label') || e.closest('.field,.fg')?.querySelector('label')) })), { root });
        stat.fields += fields.length;
        fields.filter(f => !f.named).forEach(f => find('INFO', id, 'A11Y-FIELD-NOLABEL', `${label}: ${f.type} field "${f.name}" has no label`));
        const emptyAtOpen = fields.every(f => !f.val || f.tag === 'select');
        // 1) bad input typed into each text-like field (never submitted)
        for (const f of fields.filter(f => !f.ro && f.tag !== 'select')) {
          const kind = f.type === 'textarea' ? 'text' : EDGE[f.type] ? f.type : ['date', 'time', 'file', 'range', 'color', 'datetime-local', 'month', 'week'].includes(f.type) ? null : 'text';
          if (!kind) continue;
          const loc = page.locator(`${root} input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), ${root} select, ${root} textarea`).nth(f.i);
          step = `${label} / field "${f.name}"`;
          const orig = f.val;
          for (const v of EDGE[kind]) { try { await loc.fill(v, { timeout: 2500 }); stat.edgeTyped++; } catch { /* browser refuses (number/email types) = acceptable */ } }
          if (!f.max && kind === 'text' && !/^Select/i.test(f.name)) find('INFO', id, 'NO-MAXLENGTH', `${label}: field "${f.name}" accepts 5000 chars (no maxlength)`);
          await loc.fill(orig, { timeout: 2500 }).catch(() => {});
        }
        flushErrs(label + ' bad input');
        // 2) empty submit
        const foot = await page.evaluate(({ root }) => [...document.querySelectorAll(root + ' .d-foot button, ' + root + ' .m-foot button')].map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()), { root });
        const submitLabel = foot.reverse().find(t => t && SUBMITLIKE.test(t) && !CANCELLIKE.test(t));
        if (submitLabel && !emptyAtOpen && fields.length) { // prefilled (edit) form: clear every text field, then the required-field validation can be tested
          const lc = page.locator(`${root} input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), ${root} textarea`);
          for (const f of fields.filter(f => (f.tag === 'input' || f.type === 'textarea') && !f.ro)) await lc.nth(f.i).fill('', { timeout: 1500 }).catch(() => {});
        }
        if (submitLabel && fields.length) {
          events.writes = []; const before = events.writes.length;
          const sb = page.locator(`${root} .d-foot button, ${root} .m-foot button`).filter({ hasText: submitLabel }).last();
          await sb.click({ timeout: 3000 }).catch(e => find('FINDING', id, 'CLICK-BLOCKED', `${label}: submit "${submitLabel}" not clickable: ${String(e.message).split('\n')[0].slice(0, 90)}`));
          await page.waitForTimeout(600);
          const st = await page.evaluate(({ root }) => ({ open: !!document.querySelector(root), err: !!document.querySelector(root + ' .form-error.show'), inv: document.querySelectorAll(root + ' .invalid').length }), { root });
          if (events.writes.length > before) find('FINDING', id, 'EMPTY-WRITE', `${label}: empty submit fired ${events.writes.join(', ')}`);
          if (!st.open) find(fields.some(f => f.req) ? 'FINDING' : 'INFO', id, 'EMPTY-ACCEPTED', `${label}: closed on empty submit${fields.some(f => f.req) ? ' although it has required fields (no validation)' : ' (no required fields detected, so this may be valid)'}`);
          else if (!st.err && !st.inv) find('INFO', id, 'EMPTY-NO-MESSAGE', `${label}: stayed open but showed no error/invalid mark`);
          flushErrs(label + ' empty submit');
        }
        // 3) valid submit (opt-in)
        if (SUBMIT && submitLabel && await page.evaluate(OVERLAY)) {
          const locs = page.locator(`${root} input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), ${root} textarea`);
          for (const f of fields.filter(f => f.tag === 'input' || f.type === 'textarea')) if (!f.ro && !f.val) await locs.nth(f.i).fill(SAMPLE[f.type] || SAMPLE.text, { timeout: 2000 }).catch(() => {});
          const sels = page.locator(`${root} select`); const n = await sels.count();
          for (let i = 0; i < n; i++) { const o = await sels.nth(i).evaluate(s => [...s.options].find(o => o.value && !o.disabled)?.value).catch(() => null); if (o) await sels.nth(i).selectOption(o).catch(() => {}); }
          events.writes = [];
          await page.locator(`${root} .d-foot button, ${root} .m-foot button`).filter({ hasText: submitLabel }).last().click({ timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(900);
          const toast = await page.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map(t => t.innerText.replace(/\s+/g, ' ').trim()).join(' | '));
          console.log(`  SUBMIT ${label}: writes=[${events.writes.join(', ')}] toast="${toast}"`);
          stat.skipped.push(`${label}: valid submit -> writes=[${events.writes.join(', ')}] toast="${toast.slice(0, 80)}"`);
          flushErrs(label + ' valid submit');
        }
        // 4) Esc closes
        if (await page.evaluate(OVERLAY)) {
          await page.keyboard.press('Escape'); await page.waitForTimeout(450);
          if (await page.evaluate(OVERLAY)) { find('FINDING', id, 'ESC-NOT-CLOSING', `${label}: Escape does not close it`); await closeOverlays(); }
        }
      }

      while (queue.length && done.size < MAX) {
        const { path: pth, c } = queue.shift();
        const idk = pth.join('>') + '>>' + c.key; if (done.has(idk)) continue; done.add(idk);
        const tag = `${c.tag}${c.type ? ':' + c.type : ''} "${c.text || c.label}"`;
        step = `${id} / ${tag}`;
        // skips (always listed, never silent)
        if (c.disabled) { stat.skipped.push(`${tag} (disabled)`); continue; }
        { const bk = c.key.replace(/\|\d+$/, ''); rep[bk] = (rep[bk] || 0) + 1; if (REPEAT && rep[bk] > REPEAT && c.tag !== 'input' && c.tag !== 'select') { stat.skipped.push(`${tag} (repeat #${rep[bk]} of identical row action, REPEAT=${REPEAT})`); continue; } }
        if (c.region === 'topbar' && SIGNOUT.test(c.text + ' ' + c.label)) { stat.skipped.push(`${tag} (sign out)`); continue; }
        if (SIGNOUT.test(c.text + ' ' + c.label)) { stat.skipped.push(`${tag} (sign out)`); continue; }
        if (c.tag === 'a' && /^(mailto:|tel:|https?:\/\/(?!(127\.0\.0\.1|localhost)))|^blob:/.test(c.href)) { stat.skipped.push(`${tag} -> ${c.href.slice(0, 50)} (external)`); continue; }
        if (DESTR.test(c.text + ' ' + c.label) && !DESTRUCTIVE) { stat.skipped.push(`${tag} (destructive, set DESTRUCTIVE=1)`); continue; }
        if (!(await reach(pth))) { stat.skipped.push(`${tag} (state not reachable)`); continue; }
        const loc = await locate(c.key); if (!loc) { stat.skipped.push(`${tag} (not found in this state)`); continue; }
        // fields on the page: type edge values, no submit
        if (['input', 'textarea'].includes(c.tag) && !['checkbox', 'radio', 'button', 'submit', 'file'].includes(c.type)) {
          const kind = EDGE[c.type] ? c.type : ['date', 'time', 'range', 'color', 'datetime-local', 'month'].includes(c.type) ? null : 'text';
          if (kind) { const before = await loc.inputValue().catch(() => ''); for (const v of EDGE[kind]) { await loc.fill(v, { timeout: 2000 }).catch(() => {}); await page.waitForTimeout(40); stat.edgeTyped++; } await loc.fill(before, { timeout: 2000 }).catch(() => {}); }
          flushErrs(step); stat.exercised++; continue;
        }
        if (c.tag === 'select') {
          const opts = await loc.evaluate(s => [...s.options].map(o => o.value)).catch(() => []);
          const orig = await loc.inputValue().catch(() => '');
          for (const v of opts.slice(0, 12)) { await loc.selectOption(v, { timeout: 2000 }).catch(() => {}); await page.waitForTimeout(250); }
          await loc.selectOption(orig).catch(() => {}); flushErrs(step); stat.exercised++; continue;
        }
        if (c.tag === 'input' && ['checkbox', 'radio'].includes(c.type)) { await loc.click({ timeout: 3000 }).catch(e => find('FINDING', id, 'CLICK-BLOCKED', `${tag}: ${String(e.message).split('\n')[0].slice(0, 90)}`)); await page.waitForTimeout(200); flushErrs(step); stat.exercised++; continue; }
        // click
        const s0 = await page.evaluate(SNAP), r0 = events.req, d0 = events.dl, g0 = events.dlg, u0 = page.url();
        let blocked = false;
        await loc.click({ timeout: 4000 }).catch(e => { blocked = true; find('FINDING', id, 'CLICK-BLOCKED', `${tag}: ${String(e.message).split('\n')[0].slice(0, 100)}`); });
        if (blocked) { stat.exercised++; await closeOverlays(); continue; }
        await page.waitForTimeout(550);
        const s1 = await page.evaluate(SNAP), ov = await page.evaluate(OVERLAY), u1 = page.url();
        const effect = u1 !== u0 || !!ov || s1.c !== s0.c || s1.top !== s0.top || s1.body !== s0.body || s1.toasts > s0.toasts || events.req > r0 || events.dl > d0 || events.dlg > g0 || s1.menus !== s0.menus || s1.opened !== s0.opened;
        if (c.tag === 'a' && c.href.startsWith('/') && u1 === u0 && !c.href.startsWith('#')) find('FINDING', id, 'LINK-NO-NAV', `${tag} href=${c.href} did not navigate`);
        else if (!effect) { stat.noeffect++; const lv = /(^|\.)(on|active|selected)(\.|$)/.test(c.cls) ? 'INFO' : /stat-click/.test(c.cls) ? 'VERIFY' : 'FINDING'; find(lv, id, 'NO-EFFECT', `${tag} .${c.cls} did nothing (no route/drawer/toast/request/DOM change)${lv === 'INFO' ? ' - already the active choice, likely a no-op re-select' : lv === 'VERIFY' ? ' - may re-select the current filter; check the handler in source' : ''}`); }
        stat.exercised++;
        if (u1 !== u0) { flushErrs(step); continue; }
        if (ov) {
          if (DESTR.test(c.text + ' ' + c.label) && ov.kind === 'modal') { // confirm popup: press only No/Cancel
            const no = page.locator('.modal.open button').filter({ hasText: /^(no|cancel|close)\b/i }).first();
            if (await no.count()) await no.click().catch(() => {}); else find('FINDING', id, 'CONFIRM-MISSING', `${tag}: no No/Cancel in the confirm popup`);
            await page.waitForTimeout(350);
          } else await sweepOverlay();
          await closeOverlays();
        }
        // in-page change (tab/filter): queue controls that exist only in this new state
        if (!ov && u1 === u0 && s1.c !== s0.c && pth.length < 2) {
          const now = await page.evaluate(ENUM, { scopes, CTRL }); const fresh = now.filter(n => !known.has(n.key));
          fresh.forEach(n => { known.add(n.key); queue.push({ path: [...pth, c.key], c: n }); }); stat.enumerated += fresh.length;
        }
        await closeOverlays();
        flushErrs(step);
        if (s1.c !== s0.c && !(await page.evaluate(OVERLAY))) { /* state is re-established by reach() on next item */ }
      }
      if (queue.length) find('FINDING', id, 'NOT-COMPLETE', `${queue.length} control(s) not exercised (MAX=${MAX})`);
      flushErrs(id + ' end');
      if (stat.enumerated === 0) find('FINDING', id, 'ENUM-ZERO', 'page enumerated 0 controls: tool or page problem, never a pass (owner found a dead Back button on Settings that was enumerated 0 times)');
      const line = `COUNTS ${key}/${id}: enumerated ${stat.enumerated} · exercised ${stat.exercised} · skipped ${stat.skipped.length} · no-effect ${stat.noeffect} · drawers ${stat.drawers} · drawer fields ${stat.fields} · edge values typed ${stat.edgeTyped}`;
      console.log(line); stat.skipped.forEach(s => console.log('  SKIPPED ' + s));
      report.push({ role: key, page: id, ...stat });
    }
    fs.writeFileSync(path.join(OUT, `controls-${key}.json`), JSON.stringify({ role: key, report, findings: F }, null, 1));
    await browser.close();
  }
  console.log(`SUMMARY roles=${KEYS.join(',')} findings=${findings} json=${OUT}/controls-<role>.json`);
  process.exit(findings ? 1 : 0);
})();
