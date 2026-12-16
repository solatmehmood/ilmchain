// Status pill height on Schools across laptop widths (R4-06 neighbours). Writes a throwaway SA user + a Trial status: run only via QA_EXTRA_ONLY=sa6-pill.cjs npm run qa:run -- --no-build
const { guard } = require('./_guard.cjs'); guard('sa6-pill');
const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW); const SH = L.OUT + '/../r5';
(async () => {
  const email = 'qa-test-r6-pill@ilmchain.test';
  const { data, error } = await L.sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true }); if (error) throw error;
  const id = data.user.id, b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  try {
    await L.sb.from('profiles').upsert({ id, role: 'superadmin', full_name: 'QA-Test pill', email, title: 'sa', must_change_password: false, is_active: true });
    const { data: sc } = await L.sb.from('schools').select('id').is('deleted_at', null);
    for (const s of sc) await L.sb.from('schools').update({ status: 'Trial' }).eq('id', s.id);
    const p = await b.newPage();
    await p.goto(L.APP + '/login', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    await p.fill('input[type=email]', email); await p.fill('input[type=password]', L.TP); await p.keyboard.press('Enter');
    await p.waitForURL(u => !/login/.test(u.pathname), { timeout: 30000 });
    for (const w of [1101, 1200, 1280, 1281, 1300, 1340, 1341, 1366, 1399, 1400, 1440, 1500, 1501, 1536, 1600, 1920]) {
      await p.setViewportSize({ width: w, height: 520 }); await p.goto(L.APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await p.waitForTimeout(1800);
      const m = await p.evaluate(() => [...document.querySelectorAll('#content table .badge')].filter(e => /trial/i.test(e.innerText) && e.offsetParent).map(e => `${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
      console.log(`${w}: trial pills (w x h) ${m.join(', ')}`);
      const o = await p.evaluate(() => { const t = document.querySelector('#content table.sa-schools'); return t ? t.scrollWidth - t.parentElement.clientWidth : null; });
      console.log(`${w}: table overflow px ${o}`);
      if (w === 1280 || w === 1366) await p.screenshot({ path: `${SH}/r06-schools-${w}.png` });
    }
  } finally { await L.sb.from('profiles').delete().eq('id', id); await L.sb.auth.admin.deleteUser(id); await b.close(); }
  console.log('SUMMARY sa6-pill: done');
})();
