// Old minor items on staging: cleared phone, toast count, deep link, bell unread after reload.
const R = p => require('./' + p);
R('run5/common.cjs'); const L = R('lib.cjs'), U = R('users.cjs'); const g = L.guard('old-minor'); const wait = ms => new Promise(z => setTimeout(z, ms));
const base = { D_OWNER: '/owner', D_ADMIN1: '/admin', D_ACCT1: '/accountant', D1_T1: '/teacher', D1_P1: '/parent' };
(async () => {
  const b = await L.launch();
  for (const [tag, home] of Object.entries(base)) {
    const c = await U.session(b, 'green-valley', tag); const p = await c.newPage();
    await p.goto(g.app + home + '/settings', { waitUntil: 'networkidle' }); await wait(3000);
    const ph = p.locator('input[type=tel], #sg-prof-phone').first();
    if (!await ph.count()) { L.log('FAIL', 'phone', `${tag}: no phone field at ${p.url()}`); continue; }
    const was = await ph.inputValue();
    const save = async v => { await ph.fill(v); await p.getByRole('button', { name: /save (changes|profile)/i }).first().click(); await wait(2500); return (await p.locator('#toasts > *, .toasts > *, .toast').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').slice(0, 60)); };
    const toasts = await save(''); await p.reload({ waitUntil: 'networkidle' }); await wait(3000);
    const after = await ph.inputValue(); L.log(after === '' ? 'PASS' : 'FAIL', 'phone', `${tag}: cleared phone after reload = "${after}"`);
    L.log(toasts.length === 1 ? 'PASS' : 'FAIL', 'toast', `${tag}: ${toasts.length} toast(s) ${JSON.stringify(toasts)}`);
    if (was) await save(was);
    const bell = p.locator('#bell-btn, [aria-label*="otification" i]').first(); const dot = async () => p.evaluate(() => { const e = document.querySelector('#bell-btn, [aria-label*="otification" i]'); return e ? e.innerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '').trim().slice(0, 90) : 'none'; });
    const d0 = await dot(); await bell.click().catch(() => {}); await wait(1000);
    const mark = p.getByText(/mark all( as)? read/i).first(); const had = await mark.isVisible().catch(() => false); if (had) await mark.click(); await wait(2000);
    const d1 = await dot(); await p.reload({ waitUntil: 'networkidle' }); await wait(5000); const d2 = await dot();
    L.log(had && d1 !== d2 ? 'FAIL' : 'PASS', 'bell', `${tag}: before ${JSON.stringify(d0)} marked ${had} then ${JSON.stringify(d1)} reload ${JSON.stringify(d2)}`);
    await c.close();
  }
  const c = await L.newContext(b, { viewport: { width: 1280, height: 800 } }); const p = await c.newPage(); const u = U.get('D_ADMIN1');
  await p.goto(g.app + '/admin/students'); await wait(5000); L.log('INFO', 'deeplink', 'signed out lands on ' + p.url().replace(g.app, ''));
  await p.locator('input[type=email]').fill(u.email); await p.locator('input[type=password]').fill(u.pw); await p.locator('button[type=submit]').first().click(); await wait(9000);
  L.log(p.url().endsWith('/admin/students') ? 'PASS' : 'FAIL', 'deeplink', 'after sign-in ' + p.url().replace(g.app, '') + ' | ' + (await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300));
  await b.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
