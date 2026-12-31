// The 30 Dec fixes on staging: refusals by API, School Owner reads, and (School C only) lock, delete, restore, Mark Paid.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d4-dec30'); const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
const todo = (process.argv[2] || 'refuse,owner,school').split(',');
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const open = async (key, slug) => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = key === 'SA' ? await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD) : await L.uiLogin(c, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { c, ...r }; };
  const go = async (p, r) => { await p.goto(g.app + r, { waitUntil: 'networkidle', timeout: 60000 }); await wait(4000); };
  const C = (await s.from('schools').select('id,name,status,next_invoice_date').eq('slug', 'riverside-academy').single()).data;

  if (todo.includes('refuse')) {
    const adm = await open('C_ADMIN1', 'riverside-academy'); const kid = (await s.from('students').select('*').eq('school_id', C.id).eq('is_active', true).order('full_name').limit(1).single()).data;
    const edit = await L.api(adm.c, 'PATCH', '/api/admin/students', { id: kid.id, full_name: kid.full_name, class_name: kid.class_name, guardian_name: kid.guardian_name, guardian_email: kid.guardian_email, guardian_phone: 'abc12' });
    const after = (await s.from('students').select('guardian_phone').eq('id', kid.id).single()).data;
    out(edit.status === 400 && after.guardian_phone === kid.guardian_phone, 'd4-phone-edit', `${edit.status} ${edit.json?.error || ''}`);
    const own = await open('C_OWNER', 'riverside-academy'); const camp = (await s.from('campuses').select('id,name').eq('school_id', C.id).single()).data;
    const long = await L.api(own.c, 'PATCH', '/api/executive/campuses', { campusId: camp.id, name: 'Gulgasht Campus '.repeat(9) });
    out(long.status === 400 && (await s.from('campuses').select('name').eq('id', camp.id).single()).data.name === camp.name, 'd4-campus-length', `${long.status} ${long.json?.error || ''}`);
    const hook = await L.api(own.c, 'POST', '/api/webhooks/brevo', [{ event: 'hard_bounce', email: 'nobody@example.com' }]);
    L.log('INFO', 'd4-brevo', `without the webhook secret: ${hook.status} ${hook.json?.error || ''}`);
  }

  if (todo.includes('owner')) {
    const o = await open('A_OWNER', 'crescent-model'); const p = o.page;
    await go(p, '/owner/staff'); const staff = await p.locator('#content').innerText(); await shot(p, 'd4-owner-staff');
    const row = await p.locator('#content tr', { hasText: 'Amna Rauf' }).first().innerText(); out(/One-A/.test(row), 'd4-staff-assignment', row.replace(/\s+/g, ' '));
    await p.locator('#content button.btn-primary', { hasText: /Add/i }).first().click(); await wait(1500);
    const ph = await p.locator('.drawer.open input').evaluateAll(els => els.map(e => e.placeholder).filter(x => x.includes('@'))); out(ph.length > 0 && !/beacon/i.test(ph.join()), 'd4-staff-placeholder', ph.join(', '));
    await go(p, '/owner/results'); await p.locator('#content button', { hasText: /^\s*Exams/ }).first().click().catch(() => {}); await wait(2500); const t = (await p.locator('#content').innerText()).replace(/\s+/g, ' '); await shot(p, 'd4-owner-results');
    out(/Incomplete/.test(t), 'd4-owner-incomplete', t.slice(0, 400));
    if (o.errs.length) out(false, 'd4-owner-console', o.errs.slice(0, 2).join(' | '));
  }

  if (todo.includes('school')) {
    const sa = await open('SA'); const p = sa.page; const path_ = `/api/super-admin/schools/${C.id}`;
    const status = async () => (await s.from('schools').select('status,deleted_at').eq('id', C.id).single()).data;
    try {
      const lock = await L.api(sa.c, 'PATCH', path_, { status: 'Locked' }); const del = await L.api(sa.c, 'DELETE', path_, { confirmName: C.name, reason: 'Delete and restore check' });
      out(lock.status === 200 && del.status === 200 && !!(await status()).deleted_at, 'd4-delete', `lock ${lock.status}, delete ${del.status} ${del.json?.error || ''}`);
      await go(p, '/super-admin/deleted'); await p.locator('#content button', { hasText: /Restore/ }).first().click(); await wait(1500);
      const yes = p.locator('[role=dialog]:visible button, .drawer.open button, .modal button', { hasText: /Restore/ }); if (await yes.count()) await yes.last().click(); await wait(3000);
      await p.locator('a, button', { hasText: /Schools And Billing/ }).first().click(); await wait(3000);
      const row = (await p.locator('#content tr', { hasText: C.name }).first().innerText()).replace(/\s+/g, ' '); await shot(p, 'd4-restored');
      const st = await status(); out(!st.deleted_at && st.status === 'Locked' && /Locked/.test(row), 'd4-restore-status', `stored ${st.status}; row: ${row}`);
    } finally {
      if ((await status()).deleted_at) await L.api(sa.c, 'POST', path_, { action: 'restore' });
      await L.api(sa.c, 'PATCH', path_, { status: C.status }); L.log('INFO', 'd4-school-back', JSON.stringify(await status()));
    }
    if (!(await s.from('school_payments').select('id').eq('school_id', C.id)).data.length) {
      const body = { action: 'mark_paid', due: C.next_invoice_date, amount_pkr: 18000, method: 'Cash', reference: '', paid_on: new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10) };
      const first = await L.api(sa.c, 'POST', path_, body); const again = await L.api(sa.c, 'POST', path_, body);
      const rows = (await s.from('school_payments').select('amount_pkr,period_due,next_due,method').eq('school_id', C.id)).data;
      out(first.status === 200 && again.status === 409 && rows.length === 1, 'd4-mark-paid', `${first.status} ${first.json?.error || ''} then ${again.status}; ${JSON.stringify(rows)}`);
      await go(p, '/super-admin/payments'); const t = (await p.locator('#content').innerText()).replace(/\s+/g, ' '); await shot(p, 'd4-payment-history'); out(t.includes(C.name) && /18,000/.test(t), 'd4-payment-history', t.slice(0, 300));
    }
    if (sa.errs.length) out(false, 'd4-sa-console', sa.errs.slice(0, 3).join(' | '));
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
