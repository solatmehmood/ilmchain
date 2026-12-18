// Parent write flows with DB read-back: server refusal after the UI already said "Submitted", settings save, bell read state. LOCAL DB, needs pa-setup fixture.
// The school is locked mid-run and put back in finally. Usage: SA_OUT=<dir with pa.json> APP_URL=http://localhost:3014 node scripts/qa-knowledge/pa-more.cjs
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW);
const F = JSON.parse(fs.readFileSync(path.join(L.OUT, 'pa.json'), 'utf8'));
const obs = (s, m) => console.log(`OBS [${s}] ${m}`);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { window.__toasts = []; const seen = new WeakSet(); setInterval(() => document.querySelectorAll('#toasts .toast').forEach(t => { if (!seen.has(t)) { seen.add(t); window.__toasts.push(t.innerText.replace(/\n+/g, ' | ')); } }), 50); });
  const p = await ctx.newPage();
  const toasts = () => p.evaluate(() => window.__toasts.splice(0));
  await p.goto(`${L.APP}/${F.A.slug}/login`); await p.fill('input[type=email]', F.U.p1.email); await p.fill('input[type=password]', F.password); await p.getByRole('button', { name: /sign in/i }).click(); await p.waitForURL(/\/parent/);
  if (!process.env.SKIP_LOCK) try {
    // 1. server refuses after the UI shows success
    await p.goto(`${L.APP}/parent/complaints`, { waitUntil: 'networkidle' }); await p.waitForTimeout(600); await toasts();
    const before = (await L.sb.from('issues').select('id', { count: 'exact' }).eq('reporter_id', F.U.p1.id)).data.length;
    await L.sb.from('schools').update({ status: 'Locked', lockout_mode: 'blur' }).eq('id', F.A.id);
    await p.getByRole('button', { name: /Submit Complaint/ }).first().click(); await p.locator('.d-body').waitFor();
    await p.locator('input[name=subject]').fill('QA-Test refused by server'); await p.locator('textarea[name=body]').fill('QA-Test body'); await p.getByRole('button', { name: /^Submit$/ }).click();
    await p.waitForTimeout(500); const early = await toasts(); const listEarly = (await p.locator('#content').innerText()).includes('QA-Test refused by server');
    await p.waitForTimeout(4000); const late = await toasts(); const listLate = (await p.locator('#content').innerText()).includes('QA-Test refused by server');
    const after = (await L.sb.from('issues').select('id', { count: 'exact' }).eq('reporter_id', F.U.p1.id)).data.length;
    obs('refused-submit', `toasts@0.5s=${JSON.stringify(early)} toasts@4s=${JSON.stringify(late)} inListAt0.5s=${listEarly} inListAt4s=${listLate} dbRows ${before}->${after}`);
    await p.screenshot({ path: path.join(L.OUT, 'shots', 'refused.png') });
  } finally { await L.sb.from('schools').update({ status: 'Active' }).eq('id', F.A.id); obs('restore', 'school A status back to Active'); }
  // 2. settings
  await p.goto(`${L.APP}/parent/settings`, { waitUntil: 'networkidle' }); await p.waitForTimeout(500); await toasts();
  const phone = p.locator('input[type=tel], input[placeholder*="+92"]').first();
  await phone.fill('abc'); await p.getByRole('button', { name: /Save Changes/ }).click(); await p.waitForTimeout(1200);
  obs('settings-phone-abc', `toasts=${JSON.stringify(await toasts())} formerr=${JSON.stringify(await p.locator('.form-error.show, .field-err').allInnerTexts())} db=${JSON.stringify((await L.sb.from('profiles').select('phone').eq('id', F.U.p1.id).single()).data.phone)}`);
  await phone.fill('+92 300 1234567'); await p.getByRole('button', { name: /Save Changes/ }).click(); await p.waitForTimeout(1500);
  obs('settings-phone-valid', `toasts=${JSON.stringify(await toasts())} db=${(await L.sb.from('profiles').select('phone').eq('id', F.U.p1.id).single()).data.phone}`);
  await phone.fill(''); await p.getByRole('button', { name: /Save Changes/ }).click(); await p.waitForTimeout(1500);
  obs('settings-phone-clear', `toasts=${JSON.stringify(await toasts())} db=${JSON.stringify((await L.sb.from('profiles').select('phone').eq('id', F.U.p1.id).single()).data.phone)}`);
  const nm = p.locator('input[value="QA-Test Parent One"]').first(); await nm.fill(''); await p.getByRole('button', { name: /Save Changes/ }).click(); await p.waitForTimeout(1000);
  obs('settings-name-empty', `toasts=${JSON.stringify(await toasts())} formerr=${JSON.stringify(await p.locator('.form-error.show').allInnerTexts())} db=${(await L.sb.from('profiles').select('full_name').eq('id', F.U.p1.id).single()).data.full_name}`);
  await p.getByRole('button', { name: /Back To Overview/ }).click(); await p.waitForTimeout(800); obs('settings-back', new URL(p.url()).pathname);
  // 3. bell
  await p.goto(`${L.APP}/parent`, { waitUntil: 'networkidle' }); await p.waitForTimeout(600);
  const badge = async () => (await p.locator('.topbar .bell-dot, .topbar .badge, .topbar [class*=bell] [class*=count], .topbar .notif-count').allInnerTexts().catch(() => [])).join(',');
  obs('bell-before', `badge=${await badge()}`);
  await p.locator('.topbar button').filter({ has: p.locator('svg') }).nth(1).click().catch(() => {}); await p.waitForTimeout(500);
  const op = await p.evaluate(() => [...document.querySelectorAll('#bell-menu .menu-item, #bell-menu > *, #bell-menu li')].map(e => getComputedStyle(e).opacity).slice(0, 8).join(','));
  obs('bell-open', `head=${(await p.locator('#bell-menu').innerText().catch(() => '')).split('\n')[0]} opacities=${op}`);
  await p.mouse.click(700, 400); await p.waitForTimeout(500); obs('bell-after-close', `badge=${await badge()} toasts=${JSON.stringify(await toasts())}`);
  await p.locator('.topbar button').filter({ has: p.locator('svg') }).nth(1).click().catch(() => {}); await p.waitForTimeout(400);
  obs('bell-reopen', `${(await p.locator('#bell-menu').innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 300)} opacities=${await p.evaluate(() => [...document.querySelectorAll('#bell-menu .menu-item, #bell-menu > *, #bell-menu li')].map(e => getComputedStyle(e).opacity).slice(0, 8).join(','))}`);
  await L.sb.from('profiles').update({ phone: null, full_name: 'QA-Test Parent One' }).eq('id', F.U.p1.id);
  await b.close();
})().catch(async e => { await L.sb.from('schools').update({ status: 'Active' }).eq('id', F.A.id); console.error('MORE FAIL', e.stack); process.exit(1); });
