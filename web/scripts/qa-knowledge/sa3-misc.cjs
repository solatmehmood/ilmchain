// SA round-3 misc UI lens (local DB; restores billing_rules + video_guides to their snapshot): billing persistence of every control after save+reload, Guides UI (tabs, search, add/visible after reload/remove),
// Deleted Export with 0 rows, Schools filters/search/reset/sort, Revenue controls, Overview links, bell open/read, cmdk. QA-Test data only; no mail path.
// Usage (from web/): SA_OUT=<dir> APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/sa3-misc.cjs [ONLY=billing,guides,deleted,schools,revenue,overview,bell]
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs'); guard('sa3-misc');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info } = L; const { chromium } = require(L.PW);
const SHOTS = process.env.SHOTS || '/tmp/ilmchain-qa/shots3'; fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = (process.env.ONLY || 'billing,guides,deleted,schools,revenue,overview,bell').split(',');
(async () => {
  const keep = {}; for (const k of ['billing_rules', 'video_guides']) keep[k] = (await sb.from('platform_settings').select('*').eq('key', k).maybeSingle()).data;
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const c = await br.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const p = await c.newPage(); const errs = [];
  p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160))); p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 160))); p.on('response', r => { if (r.status() >= 400 && !/auth\/v1/.test(r.url())) errs.push(`HTTP ${r.status()} ${r.request().method()} ${r.url().replace(L.APP, '')}`); });
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('.toast')].map(e => e.innerText.trim().replace(/\s+/g, ' ')));
  const D = '.drawer.open ';
  const go = async (pth, w = 2500) => { await p.goto(L.APP + pth, { waitUntil: 'networkidle' }); await p.waitForTimeout(w); };
  try {
    await p.goto(L.APP + '/login', { waitUntil: 'networkidle' }); for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === process.env.QA_SUPERADMIN_EMAIL) break; } await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/, { timeout: 30000 });
    if (ONLY.includes('billing')) {
      await go('/super-admin/billing'); const read = () => p.evaluate(() => ({ grace: document.querySelector('#content input[type=number]')?.value, from: document.querySelectorAll('#content input[type=email]')[0]?.value, cc: document.querySelectorAll('#content input[type=email]')[1]?.value, checks: [...document.querySelectorAll('#content input[type=checkbox]')].map(x => +x.checked).join(''), switches: [...document.querySelectorAll('#content [role=switch], #content .switch, #content .sw')].map(x => x.getAttribute('aria-checked') || x.className.includes('on') ? 1 : 0).join(''), sub: document.querySelector('#content input[type=text]')?.value?.slice(0, 30), lock: document.querySelector('#content [class*=selected], #content .opt.on, #content .sel')?.textContent?.slice(0, 20) }));
      const r0 = await read(); info('billing', `loaded: ${JSON.stringify(r0)} savebar=${await p.evaluate(() => document.body.classList.contains('has-savebar'))}`);
      await p.locator('#content input[type=email]').nth(0).fill('qa-test-sender@ilmchain.test'); await p.locator('#content input[type=email]').nth(1).fill('qa-test-cc@ilmchain.test');
      const cbs = p.locator('#content input[type=checkbox]'); const n = await cbs.count(); for (let i = 0; i < n; i++) await cbs.nth(i).click(); await p.locator('#content input[type=number]').first().fill('9');
      await p.locator('#content button:has-text("Automatic Lockout")').click({ timeout: 2000 }).catch(() => {}); await p.locator('#content :text("Force Sign-Out And Block")').first().click().catch(() => {});
      await p.locator('#content input[type=text]').first().fill('QA-Test subject {{school_name}}');
      const r1 = await read(); info('billing', `edited: ${JSON.stringify(r1)}`); await p.locator('button:has-text("Save Billing Rules")').first().click(); await p.waitForTimeout(2500); info('billing', `save toasts: ${JSON.stringify(await toasts())}`);
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000); const r2 = await read(); info('billing', `after reload: ${JSON.stringify(r2)}`);
      const rules = (await sb.from('platform_settings').select('value').eq('key', 'billing_rules').maybeSingle()).data?.value; info('billing', `DB billing_rules keys: ${Object.keys(rules || {}).join(',')} grace=${rules?.graceDays} mode=${rules?.defaultLockoutMode}`);
      for (const k of ['from', 'cc', 'checks', 'switches']) (JSON.stringify(r2[k]) === JSON.stringify(r1[k]) ? ok : bad)('billing', `persists after reload: ${k} (typed ${JSON.stringify(r1[k])} -> reload ${JSON.stringify(r2[k])})`);
      (r2.grace === '9' ? ok : bad)('billing', `grace persisted (${r2.grace})`);
      await sb.from('platform_settings').delete().eq('key', 'billing_rules'); if (keep.billing_rules) await sb.from('platform_settings').upsert(keep.billing_rules); info('billing', `restored: ${JSON.stringify((await sb.from('platform_settings').select('*').eq('key', 'billing_rules')).data[0]) === JSON.stringify(keep.billing_rules)}`);
    }
    if (ONLY.includes('guides')) {
      await go('/super-admin/guides'); const tabs = await p.$$eval('#content button', e => e.map(x => x.textContent.trim()).filter(x => /\(\d+\)/.test(x))); info('guides', `tabs: ${tabs.join(' | ')}`);
      for (const t of tabs) { await p.locator('#content button', { hasText: t }).first().click(); await p.waitForTimeout(500); const n = await p.locator('#content [class*=guide], #content .vcard, #content article').count(); info('guides', `tab ${t}: cards=${n} text-has-All-Guides=${/All Guides/.test(await p.locator('#content').innerText())}`); }
      await p.locator('#content button', { hasText: 'Super Admin' }).first().click(); await p.waitForTimeout(400);
      await p.fill('#content input[type=search]', 'billing'); await p.waitForTimeout(600); info('guides', `search "billing": ${(await p.locator('#content').innerText()).match(/All Guides\s*\d+|No guides[^\n]*/)?.[0]}`); await p.fill('#content input[type=search]', 'zzzzzz'); await p.waitForTimeout(600); info('guides', `search "zzzzzz": ${(await p.locator('#content').innerText()).match(/No [^\n]*/)?.[0] || 'no empty message'}`); await p.fill('#content input[type=search]', '');
      await p.locator('#content button:has-text("Play")').first().click().catch(() => {}); await p.waitForTimeout(800); info('guides', `play click: drawers=${await p.locator('.drawer.open, .modal.open').count()} toasts=${JSON.stringify(await toasts())}`); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
      await p.locator('button:has-text("Add Video Guide")').first().click(); await p.waitForSelector(D + 'input[name=title]'); await p.waitForTimeout(300);
      await p.fill(D + 'input[name=title]', 'QA-Test Guide R3'); await p.fill(D + 'input[name=dur]', '1:30'); await p.fill(D + '[name=summary]', 'QA-Test summary'); await p.fill(D + 'input[name=url]', 'https://youtu.be/dQw4w9WgXcQ'); await p.fill(D + '[name=steps]', 'one\ntwo');
      info('guides', `role select default: ${await p.inputValue(D + 'select[name=role]')}; module default: ${await p.inputValue(D + 'select[name=module]')}`);
      await p.locator(D + 'button:has-text("Add Guide")').click(); await p.waitForTimeout(2500); const tt = await toasts(); info('guides', `add toast: ${JSON.stringify(tt)} (count ${tt.length})`);
      const stored = ((await sb.from('platform_settings').select('value').eq('key', 'video_guides').maybeSingle()).data?.value || []).filter(g => /QA-Test Guide R3/.test(g.title)); info('guides', `stored: ${JSON.stringify(stored.map(g => ({ role: g.role, module: g.module, url: g.videoUrl, dur: g.dur || g.duration })))}`);
      const vis = async () => (await p.locator('#content').innerText()).includes('QA-Test Guide R3'); info('guides', `visible right after add (Super Admin tab): ${await vis()}`);
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000); (await vis() ? ok : bad)('guides', 'guide visible on the Super Admin tab after reload');
      if (await vis()) { await p.screenshot({ path: path.join(SHOTS, 'guides-after-add.png'), fullPage: true }); }
      await sb.from('platform_settings').delete().eq('key', 'video_guides'); if (keep.video_guides) await sb.from('platform_settings').upsert(keep.video_guides); info('guides', `video_guides restored: ${JSON.stringify((await sb.from('platform_settings').select('*').eq('key', 'video_guides')).data[0]) === JSON.stringify(keep.video_guides)}`);
    }
    if (ONLY.includes('deleted')) {
      await go('/super-admin/deleted'); const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.locator('#content button:has-text("Export")').first().click()]); await p.waitForTimeout(800);
      info('deleted', `Export with 0 deleted: download=${dl ? dl.suggestedFilename() : 'none'} toasts=${JSON.stringify(await toasts())}`);
      await p.locator('#content button:has-text("Back To Overview")').first().click(); await p.waitForTimeout(3500); info('deleted', `Back To Overview -> ${p.url().replace(L.APP, '')}`);
    }
    if (ONLY.includes('schools')) {
      await go('/super-admin/schools'); const rows = () => p.locator('#content tbody tr').count(); info('schools', `rows initial ${await rows()}`);
      for (const q of ['apex', 'APEX', '  apex  ', 'zzz', '<b>', "'", '%', 'ilmchain.com/rereer', 'karachi']) { await p.fill('#content input[type=search]', q); await p.waitForTimeout(500); info('schools', `search ${JSON.stringify(q)} -> rows ${await rows()} ${(await rows()) === 0 ? ('empty msg: ' + (await p.locator('#content').innerText()).match(/No [^\n]{0,60}/)?.[0]) : ''}`); }
      await p.fill('#content input[type=search]', ''); await p.keyboard.press('Escape');
      await p.keyboard.press('/'); await p.waitForTimeout(300); info('schools', `"/" focuses search: ${await p.evaluate(() => document.activeElement?.type)}`); await p.keyboard.press('Escape');
      for (const t of ['15-Day Trial', 'Active', 'Grace', 'Locked']) { await p.locator('#content button', { hasText: t }).first().click(); await p.waitForTimeout(400); info('schools', `chip ${t} -> rows ${await rows()} count-text "${(await p.locator('#content').innerText()).match(/\d+ of \d+ schools?/)?.[0]}"`); }
      await p.locator('#content button', { hasText: 'Reset' }).first().click(); await p.waitForTimeout(400); info('schools', `reset -> rows ${await rows()}`);
      const sel = p.locator('#content select'); const nsel = await sel.count(); for (let i = 0; i < nsel; i++) { const opts = await sel.nth(i).locator('option').allInnerTexts(); info('schools', `select ${i} options: ${opts.join(' | ')}`); }
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.locator('#content button:has-text("Export")').first().click()]); info('schools', `Export download: ${dl ? dl.suggestedFilename() : 'none'} toasts=${JSON.stringify(await toasts())}`);
      for (const h of ['School', 'Plan', 'Students', 'Campuses']) { const th = p.locator('#content th', { hasText: h }).first(); if (await th.count()) { const n0 = await p.locator('#content tbody tr:first-child').innerText(); await th.click().catch(() => {}); await p.waitForTimeout(300); const n1 = await p.locator('#content tbody tr:first-child').innerText(); info('schools', `sort by ${h}: first row changed=${n0 !== n1}`); } }
    }
    if (ONLY.includes('revenue')) {
      await go('/super-admin/revenue'); const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 6000 }).catch(() => null), p.locator('#content button:has-text("Export Report")').first().click()]); await p.waitForTimeout(600); info('revenue', `Export Report with no invoices: download=${dl ? dl.suggestedFilename() : 'none'} toasts=${JSON.stringify(await toasts())}`);
      await p.locator('#content button:has-text("Select month")').first().click().catch(() => {}); await p.waitForTimeout(600); info('revenue', `month picker open: ${await p.locator('.cal, .monthpick, [class*=month]').count()} ; text ${(await p.locator('#content').innerText()).match(/Jan[^\n]{0,40}/)?.[0]}`); await p.keyboard.press('Escape');
      const sels = p.locator('#content select'); for (let i = 0; i < await sels.count(); i++) info('revenue', `select ${i}: ${(await sels.nth(i).locator('option').allInnerTexts()).join(' | ')}`);
      await p.locator('#content button:has-text("Reset Filters")').click(); await p.waitForTimeout(300);
    }
    if (ONLY.includes('overview')) {
      await go('/super-admin'); for (const [label, expect] of [['Schools And Billing', '/super-admin/schools'], ['View all registered schools', '/super-admin/schools'], ['Open Revenue', '/super-admin/revenue'], ['View overdue', '/super-admin/billing'], ['Edit Plans', '/super-admin/plans'], ['Manage Billing', '/super-admin/billing'], ['View schools and campuses', '/super-admin/schools']]) { await go('/super-admin', 1500); const el = p.locator(`#content [aria-label^="${label}"], #content button:has-text("${label}"), #content a:has-text("${label}")`).first(); if (!(await el.count())) { info('overview', `no control ${label}`); continue; } await el.click().catch(() => {}); await p.waitForTimeout(3000); const u = p.url().replace(L.APP, ''); (u.startsWith(expect) ? ok : bad)('overview', `"${label}" -> ${u} (expected ${expect})`); }
    }
    if (ONLY.includes('bell')) {
      await go('/super-admin'); const bell = p.locator('.topbar button[aria-label*=otif], .topbar #sg-bell, .topbar .bell, .topbar button:has(svg)').first(); const before = await p.evaluate(() => document.querySelector('.topbar .badge, .topbar .bell-dot, .topbar [class*=count]')?.textContent || 'none'); await bell.click(); await p.waitForTimeout(700);
      info('bell', `badge before: ${before}; panel: ${(await p.evaluate(() => (document.querySelector('[class*=notif],[class*=bell]:not(button)') || {}).innerText || '')).replace(/\s+/g, ' ').slice(0, 200)}`); await p.screenshot({ path: path.join(SHOTS, 'bell-open.png') }); await p.keyboard.press('Escape');
    }
  } catch (e) { bad('sa3-misc', 'HARNESS ' + String(e.message).split('\n')[0]); }
  for (const k of Object.keys(keep)) { const now = (await sb.from('platform_settings').select('*').eq('key', k).maybeSingle()).data; if (JSON.stringify(now) !== JSON.stringify(keep[k])) { await sb.from('platform_settings').delete().eq('key', k); if (keep[k]) await sb.from('platform_settings').upsert(keep[k]); info('cleanup', `restored ${k}`); } }
  info('final', `console/http errors: ${JSON.stringify(errs.slice(0, 12))}`); await br.close();
})();
