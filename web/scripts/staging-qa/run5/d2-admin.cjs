// Day 2, School Admin: change the two mistyped guardian e-mails (parent signs in with the new one), add a holiday and
// an event, fill the campus profile and discount rules, admit a mid-session student, edit one, import one with a voucher.
const fs = require('fs'), path = require('path');
const { L, mail, save, logins, wait, shot, choose } = require('./common.cjs'); const g = L.guard('d2-admin');
const todo = process.argv[2] || 'email,calendar,profile,rules,admit,edit,import';
const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
(async () => {
  const b = await L.launch(); const s = L.serviceClient(); const u = logins();
  let last; const login = async (slug, key) => { const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(ctx, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); last = r.page; return { ctx, p: r.page, errs: r.errs }; };
  const go = async (p, route) => { L.log('INFO', 'd2-step', route); await p.goto(g.app + route, { waitUntil: 'domcontentloaded', timeout: 60000 }); await p.locator('#content button:visible').first().waitFor({ timeout: 60000 }); await wait(1500); };
  const submit = async (p, d, name, api) => { const res = p.waitForResponse(r => r.url().includes(api) && r.request().method() !== 'GET', { timeout: 30000 }).catch(() => null); await d.getByRole('button', { name }).last().click(); const r = await res; await wait(2000); return r ? { status: r.status(), body: await r.json().catch(() => null) } : { status: 'no request' }; };
  const drawer = p => p.locator('[role=dialog]:visible').last();
  const student = async (p, name) => { await go(p, '/admin/students'); await p.locator('input[placeholder*="earch"]:visible').last().fill(name); await wait(1200); await p.getByText(name, { exact: true }).filter({ visible: true }).first().click(); await wait(1500); await drawer(p).getByRole('button', { name: /Edit Details/i }).click(); await wait(1500); };
  const pick = async (p, box, iso) => { const [y, m, d] = iso.split('-').map(Number); await box.click(); await wait(400); await p.selectOption('[aria-label="Select year"]', String(y)); await p.selectOption('[aria-label="Select month"]', String(m)); await p.locator('[aria-label="Select month"]').locator('xpath=ancestor::div[.//span[text()="Su"]][1]').getByRole('button', { name: String(d), exact: true }).click(); await wait(400); };
  const run = async (name, fn) => { if (!todo.split(',').includes(name)) return; try { for (let i = 1; ; i++) { try { await fn(); break; } catch (e) { if (i === 3) throw e; await wait(8000); } } } catch (e) { L.log('FAIL', 'd2-' + name, e.message.replace(/\s+/g, ' ').slice(0, 450)); await shot(last, 'd2-fail-' + name); } };

  await run('email', async () => {
    for (const [tag, slug, admin, child, other] of [['A1', 'crescent-model', 'A_ADMIN1', 'Ayesha Malik', 'Fahad Malik'], ['B1', 'margalla-heights', 'B_ADMIN1', 'Hamza Butt', 'Hassan Butt']]) {
      const row = (await s.from('students').select('*').eq('full_name', child)).data[0]; const { p, ctx } = await login(slug, admin);
      await student(p, child); const d = drawer(p); const old = await d.locator('input[name=email]').inputValue();
      const guardian = await d.locator('input[name=guardian]').inputValue(); const fresh = mail(`p.${guardian.toLowerCase().replace(/\s+/g, '.')}.${tag.toLowerCase()}sib`);
      if (old === fresh) { await ctx.close(); continue; }
      await d.locator('input[name=email]').fill(fresh); const r = await submit(p, d, /Save changes/i, '/api/admin/students');
      await shot(p, `d2-${tag}-guardian-email`); await ctx.close();
      const pw = r.body?.guardian?.tempPassword || u[tag + '_PSIB_PW'];
      const par = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
      const ok = await L.uiLogin(par, `/${slug}/login`, fresh, pw).then(async x => { await wait(3000); return (await x.page.locator('body').innerText()); }).catch(() => '');
      const oldRefused = await L.anonClient().auth.signInWithPassword({ email: old, password: u[tag + '_PSIB_PW'] }).then(x => !!x.error);
      const both = ok.includes(child.split(' ')[0]) && ok.includes(other.split(' ')[0]);
      if (both) save(`${tag}_PSIB`, fresh, pw);
      out(r.status === 200 && both && oldRefused, 'd2-guardian-email', `${tag}: save ${r.status}, new login ${ok ? 'works' : 'FAILED'}, both children ${both}, old refused ${oldRefused}`);
      await par.close();
    }
  });
  await run('calendar', async () => {
    for (const [slug, admin] of [['crescent-model', 'A_ADMIN1'], ['margalla-heights', 'B_ADMIN1'], ['riverside-academy', 'C_ADMIN1']]) {
      const { p, ctx } = await login(slug, admin);
      for (const [title, type, date] of [['Quaid-e-Azam Day', 'Holiday', '2026-12-25'], ['Annual Sports Day', 'Event', '2027-02-18']]) {
        await go(p, '/admin/setup'); if ((await p.locator('body').innerText()).includes(title)) continue;
        await p.locator('button:visible', { hasText: /Add Event/i }).first().click(); await wait(900); const d = drawer(p);
        await d.locator('input[name=title]').fill(title); await choose(p, d.locator('.ss-wrap:has([name=type])'), type); await pick(p, d.locator('[name=date]').first(), date);
        const r = await submit(p, d, /Add To Calendar/i, '/api/'); out(r.status < 300, 'd2-calendar', `${slug} ${type} ${date}: ${r.status}`);
      }
      await go(p, '/admin/setup'); await shot(p, `d2-${admin}-calendar`); await ctx.close();
    }
  });
  await run('profile', async () => {
    for (const [slug, admin, meta] of [['crescent-model', 'A_ADMIN1', { motto: 'Learn with care', address: '14-B Gulberg III, Lahore', phone: '+92 42 3571 6400', website: 'crescentmodel.edu.pk' }], ['margalla-heights', 'B_ADMIN1', { motto: 'Aim higher', address: 'Street 12, F-8/3, Islamabad', phone: '+92 51 225 4180', website: 'margallaheights.edu.pk' }], ['riverside-academy', 'C_ADMIN1', { motto: 'Every child counts', address: 'Bosan Road, Multan', phone: '+92 61 652 3071', website: 'riversideacademy.edu.pk' }]]) {
      const { p, ctx } = await login(slug, admin); await go(p, '/admin/setup'); if ((await p.locator('body').innerText()).includes(meta.address)) { await ctx.close(); continue; } await p.locator('button:visible', { hasText: /Edit Profile/i }).click(); await wait(1000); const d = drawer(p);
      for (const [k, v] of Object.entries(meta)) await d.locator(`input[name=${k}]`).fill(v);
      const r = await submit(p, d, /Save changes/i, '/api/'); await go(p, '/admin/setup'); const t = await p.locator('body').innerText();
      out(t.includes(meta.address), 'd2-profile', `${slug}: ${r.status}, address shown after reload ${t.includes(meta.address)}`); await shot(p, `d2-${admin}-profile`); await ctx.close();
    }
  });
  await run('rules', async () => {
    const { p, ctx } = await login('crescent-model', 'A_ADMIN1'); await go(p, '/admin/setup?tab=discounts'); await p.locator('button:visible', { hasText: /Edit|Rules/i }).first().click(); await wait(900); const d = drawer(p);
    const before = await d.locator('input[name=reference]').inputValue(); const next = before === '5' ? '8' : '5';
    await d.locator('input[name=reference]').fill(next); const r = await submit(p, d, /Save rules/i, '/api/admin/discount-rules');
    await go(p, '/admin/setup?tab=discounts'); const t = await p.locator('body').innerText(); await shot(p, 'd2-discount-rules');
    out(r.status < 300 && t.includes(next + '%'), 'd2-rules', `reference discount ${before} to ${next}: ${r.status}, shown ${t.includes(next + '%')}`); await ctx.close();
  });
  await run('admit', async () => {
    if ((await s.from('students').select('id').eq('full_name', 'Hira Shafiq')).data.length) return;
    const { p, ctx } = await login('riverside-academy', 'C_ADMIN1'); await go(p, '/admin/students'); await p.locator('button', { hasText: /Add Student/i }).first().click(); await wait(1000); const d = drawer(p);
    await d.locator('input[name=name]').fill('Hira Shafiq'); await choose(p, d.locator('.ss-wrap:has([name=gender])'), 'Female'); await choose(p, d.locator('.ss-wrap:has([name=cls])'), 'Class Two-A');
    await d.locator('input[name=guardian]').fill('Shafiq Ahmed'); await d.locator('input[name=phone]').fill('+92 300 6352817'); await d.locator('input[name=email]').fill(mail('p.shafiq.ahmed.c1'));
    const r = await submit(p, d, /Add Student/i, '/api/admin/students'); const gd = r.body?.guardian; if (gd?.tempPassword) save('C1_P4', gd.email, gd.tempPassword);
    const due = r.body?.challan?.challan_no ? (await s.from('fee_challans').select('due_date').eq('challan_no', r.body.challan.challan_no)).data?.[0]?.due_date : null;
    out(r.status < 300, 'd2-admit', `Hira Shafiq ${r.status}, voucher due ${due ?? 'none'}, parent login ${!!gd?.tempPassword}`); await ctx.close();
  });
  await run('edit', async () => {
    const { p, ctx } = await login('riverside-academy', 'C_ADMIN1'); await student(p, 'Hira Shafiq'); const d = drawer(p);
    await d.locator('[name=address]').fill('House 21, Shah Rukn-e-Alam Colony, Multan'); const r = await submit(p, d, /Save changes/i, '/api/admin/students');
    const got = (await s.from('students').select('*').eq('full_name', 'Hira Shafiq')).data[0];
    out(r.status === 200 && /Shah Rukn/.test(JSON.stringify(got)), 'd2-edit', `address saved: ${r.status}`); await ctx.close();
  });
  await run('import', async () => {
    if ((await s.from('students').select('id').eq('full_name', 'Saad Mehmood')).data.length) return;
    const { p, ctx } = await login('riverside-academy', 'C_ADMIN1'); const csv = path.join(L.OUT, 'd2-import.csv');
    fs.writeFileSync(csv, 'Name,Class,Guardian,Gender,Phone,Email\nSaad Mehmood,Class Two-A,Mehmood Akram,Male,+92 301 7408812,\n');
    await go(p, '/admin/students'); await p.locator('button', { hasText: /Import Students/i }).first().click(); await wait(1000); const d = p.locator('[role=dialog]').last();
    await d.locator('input[type=file]').setInputFiles(csv); await wait(2000); await d.locator('input[type=checkbox]').check();
    const r = await submit(p, d, /^\s*Import \d+ Student/i, '/api/admin/students/import');
    const st = (await s.from('students').select('admission_no').eq('full_name', 'Saad Mehmood')).data[0];
    const due = st ? (await s.from('fee_challans').select('due_date').like('challan_no', '%' + st.admission_no)).data?.[0]?.due_date : null;
    out(r.status < 300 && due === '2027-01-06', 'd2-import', `import with voucher box ticked: ${r.status}, voucher due ${due}`); await ctx.close();
  });
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
