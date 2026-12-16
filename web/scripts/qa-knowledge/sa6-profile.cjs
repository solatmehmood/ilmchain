// Non-SA profile save via the UI (R4-03 ripple) + SA MRR value wrap at 360/375 + collapsed sidebar at 768. Run only via QA_EXTRA_ONLY=sa6-profile.cjs npm run qa:run -- --no-build
const { guard } = require('./_guard.cjs'); guard('sa6-profile');
const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW); const SH = L.OUT + '/../r5'; const ids = [];
const mk = async (role, school, campus) => { const email = `qa-test-r6p-${role}@ilmchain.test`; const { data, error } = await L.sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true }); if (error) throw error; ids.push(data.user.id);
  const r = await L.sb.from('profiles').upsert({ id: data.user.id, school_id: school, campus_id: campus, role, full_name: 'QA-Test ' + role, email, title: role, must_change_password: false, is_active: true }); if (r.error) throw r.error; return { email, id: data.user.id }; };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const login = async (path, email) => { const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await p.goto(L.APP + path, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === email) break; }
    await p.fill('input[type=password]', L.TP); await p.keyboard.press('Enter'); await p.waitForURL(u => !/login/.test(u.pathname), { timeout: 30000 }); await p.waitForTimeout(4000); return p; };
  try {
    const { data: schools } = await L.sb.from('schools').select('id,slug,campuses(id)').is('deleted_at', null);
    const S = schools.find(s => s.campuses.length);
    await L.sb.from('schools').update({ status: 'Active', enabled_roles: null }).eq('id', S.id);
    const u = await mk('admin', S.id, S.campuses[0].id);
    let p = await login(`/${S.slug}/login`, u.email);
    const go = async () => { await p.goto(L.APP + '/admin/settings', { waitUntil: 'networkidle' }); await p.waitForTimeout(3500); };
    const ph = () => p.locator('#content input[placeholder^="+92"]').first();
    await go();
    for (const v of ['+92 301 7654321', '']) {
      await ph().fill(v); await p.locator('#content button:has-text("Save Changes")').first().click(); await p.waitForTimeout(2500);
      const ts = await p.evaluate(() => [...document.querySelectorAll('.toast')].map(e => e.innerText.trim().replace(/\s+/g, ' ')));
      const err = await p.evaluate(() => [...document.querySelectorAll('#content .form-error.show, #content .form-error')].map(e => e.innerText.trim()).filter(Boolean));
      const now = await ph().inputValue();
      await go();
      const { data } = await L.sb.from('profiles').select('phone').eq('id', u.id).single();
      console.log(`admin UI typed ${JSON.stringify(v)}: toasts=${JSON.stringify(ts)} errors=${JSON.stringify(err)} field before reload=${JSON.stringify(now)} after reload=${JSON.stringify(await ph().inputValue())} db=${JSON.stringify(data.phone)}`);
    }
    await p.context().close();
    const sa = await mk('superadmin', null, null);
    p = await login('/login', sa.email);
    for (const w of [360, 375]) {
      await p.setViewportSize({ width: w, height: 812 }); await p.goto(L.APP + '/super-admin', { waitUntil: 'networkidle' }); await p.waitForTimeout(3500);
      const m = await p.evaluate(() => [...document.querySelectorAll('#content .stats > *')].slice(0, 4).map(c => { const v = [...c.querySelectorAll('*')].filter(e => e.children.length <= 3 && parseFloat(getComputedStyle(e).fontSize) >= 18 && e.innerText.trim())[0]; if (!v) return 'n/a'; return `${v.innerText.trim().replace(/\s+/g, ' ')} h=${Math.round(v.getBoundingClientRect().height)} line=${getComputedStyle(v).lineHeight}`; }));
      console.log(`SA overview ${w}: ${JSON.stringify(m)}`);
      // SA-OV-R5-01: force the long money value (local data may be PKR 0) and measure the fit.
      const fit = await p.evaluate(() => [...document.querySelectorAll('#content .stats .stat-value')].slice(0, 4).map(v => { v.textContent = 'PKR 48,000'; const r = document.createRange(); r.selectNodeContents(v); const c = v.closest('.stat'); return `spare=${Math.round(c.getBoundingClientRect().right - parseFloat(getComputedStyle(c).paddingRight) - r.getBoundingClientRect().right)}px h=${Math.round(v.getBoundingClientRect().height)} font=${getComputedStyle(v).fontSize}`; }));
      console.log(`SA overview ${w} with PKR 48,000: ${JSON.stringify(fit)}`);
    }
    await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(L.APP + '/super-admin', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    await p.locator('.topbar button').first().click(); await p.waitForTimeout(700);
    const st = () => p.evaluate(() => { const e = document.querySelector('.sidebar').getBoundingClientRect(); return `body="${document.body.className}" sb ${Math.round(e.left)}..${Math.round(e.right)} pad ${getComputedStyle(document.querySelector('.main')).paddingLeft}`; });
    console.log('collapsed at 1440: ' + await st());
    await p.setViewportSize({ width: 768, height: 900 }); await p.waitForTimeout(900);
    console.log('then 768 closed: ' + await st());
    await p.locator('.menu-toggle').click(); await p.waitForTimeout(900);
    console.log('then 768 Menu: ' + await st());
    await p.screenshot({ path: SH + '/r05-collapsed-768-open.png' });
  } catch (e) { console.log('HARNESS ' + String(e.message).slice(0, 500)); }
  finally { for (const id of ids) { await L.sb.from('profiles').delete().eq('id', id); await L.sb.auth.admin.deleteUser(id); } await b.close(); }
  console.log('SUMMARY sa6-profile: done');
})();
