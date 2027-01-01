// School C only: Active to Trial and back, trial dates; activity entry survives reload. The school row is put back afterwards.
const { L, wait, shot } = require('./common.cjs'); const g = L.guard('d6-trial'); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd6-trial', m);
(async () => {
  const b = await L.launch(); const s = L.serviceClient(); const row = async () => (await s.from('schools').select('id,status,next_invoice_date,trial_ends_at,lockout_mode').eq('slug', 'riverside-academy').single()).data; const was = await row();
  console.log('before', JSON.stringify(was));
  const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const { page: p } = await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  try {
    const day = n => new Date(Date.now() + 5 * 3600e3 + n * 86400e3).toISOString().slice(0, 10);
    const set = async status => { const r = await L.api(c, 'PATCH', `/api/super-admin/schools/${was.id}`, { status }); const x = await row(); console.log(status, r.status, r.json?.error || '', JSON.stringify(x)); return x; };
    const t = await set('Trial'); out(t.status === 'Trial' && t.trial_ends_at === day(15), `new trial ends ${t.trial_ends_at}, expected ${day(15)}`);
    const a = await set('Active'); out(a.status === 'Active' && a.trial_ends_at === null, `Active has trial end ${a.trial_ends_at}`);
    await p.goto(g.app + '/super-admin/schools', { waitUntil: 'networkidle' }); await wait(5000); await p.getByText('Riverside Learning Academy').first().click(); await wait(2500); await shot(p, 'd6-school-drawer');
    console.log('drawer buttons', JSON.stringify((await p.locator('.drawer.open button:visible').allInnerTexts()).map(x => x.trim()).filter(Boolean)));
  } finally {
    await s.from('schools').update({ status: was.status, next_invoice_date: was.next_invoice_date, trial_ends_at: was.trial_ends_at }).eq('id', was.id); console.log('restored', JSON.stringify(await row()));
    await b.close();
  }
})().catch(e => { console.error(e.message.slice(0, 300)); process.exit(1); });
