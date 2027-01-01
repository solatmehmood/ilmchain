// School C only: Lock, reload, the drawer's Activity keeps the entry; then Unlock and put the school row back.
const { L, wait, shot } = require('./common.cjs'); const g = L.guard('d6-log'); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd6-log', m);
(async () => {
  const b = await L.launch(); const s = L.serviceClient(); const row = async () => (await s.from('schools').select('id,status,next_invoice_date,trial_ends_at').eq('slug', 'riverside-academy').single()).data; const was = await row();
  const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const { page: p } = await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  const drawer = async () => { await p.goto(g.app + '/super-admin/schools', { waitUntil: 'networkidle' }); await wait(5000); await p.locator('#content tbody tr', { hasText: 'Riverside Learning Academy' }).first().click(); await wait(2500); return p.locator('.drawer.open').last(); };
  const press = async (d, re) => { await d.getByRole('button', { name: re }).click(); await wait(1200); const yes = p.locator('button:visible', { hasText: /^\s*(Yes|Confirm|Lock|Unlock|Lock School|Unlock School)/ }).last(); console.log('popup button', await yes.innerText().catch(() => 'none')); await yes.click().catch(() => {}); await wait(3500); };
  try {
    await press(await drawer(), /^Lock School$/); const locked = (await row()).status;
    let d = await drawer(); const t = (await d.innerText()).replace(/\s+/g, ' '); await shot(p, 'd6-log-locked');
    const i = t.search(/Activity/i); out(locked === 'Locked' && i >= 0 && /lock/i.test(t.slice(i)), `status ${locked}; after reload: ${t.slice(i, i + 220)}`);
    await press(d, /^Unlock/); console.log('after unlock', JSON.stringify(await row()));
  } finally {
    await s.from('schools').update({ status: was.status, next_invoice_date: was.next_invoice_date, trial_ends_at: was.trial_ends_at }).eq('id', was.id); console.log('restored', JSON.stringify(await row()));
    await b.close();
  }
})().catch(e => { console.error(e.message.slice(0, 300)); process.exit(1); });
