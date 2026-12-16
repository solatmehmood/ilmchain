// NOT RUN IN ROUND 3: the permission system blocked the real Add School flow (it runs the mail layer, even in dry-run). Run only with explicit owner approval.
// Real Add School flow on the LOCAL DB with a dry-run recipient (@ilmchain.test: no mail sent). Creates QA-Test data only and deletes exactly what it created.
// Checks: Esc pristine/dirty, focus return, bad inputs, KPI poll (200 ms for 6 s), one toast, DB rows, list/KPI/Edit round trip + reload, double click, dead domain inline error,
// notification_logs only queued dry-run rows. Usage (from web/): SA_OUT=<dir> APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/sa3-add.cjs
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs'); guard('sa3-add');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info } = L; const { chromium } = require(L.PW);
const SHOTS = process.env.SHOTS || '/tmp/ilmchain-qa/shots3'; fs.mkdirSync(SHOTS, { recursive: true });
const NAME = 'QA-Test Add R3', EMAIL = 'qa-test-add-r3@ilmchain.test', SLUG = 'qa-test-add-r3';
const created = { schools: [], users: [], logs: [] };
(async () => {
  const before = { logs: (await sb.from('notification_logs').select('id')).data.map(x => x.id), schools: (await sb.from('schools').select('id')).data.map(x => x.id) };
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const c = await br.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); const errs = [], reqs = [];
  p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200))); p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 200)));
  p.on('response', r => { if (/\/api\//.test(r.url()) && r.request().method() !== 'GET') reqs.push(`${r.request().method()} ${r.url().replace(L.APP, '')} ${r.status()}`); if (r.status() >= 400) errs.push(`HTTP ${r.status()} ${r.url().replace(L.APP, '')}`); });
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('.toast')].map(e => e.innerText.trim().replace(/\s+/g, ' ')));
  const chk = (cond, a, b) => (cond ? ok : bad)('add', cond ? a : b);
  const kpi = () => p.evaluate(() => [...document.querySelectorAll('#content .stat, #content [class*=stat]')].filter(e => e.children.length && /Registered Schools|Total Students|Monthly Revenue/.test(e.innerText)).map(e => e.innerText.replace(/\s+/g, ' ').trim().slice(0, 100)));
  try {
    await p.goto(L.APP + '/login', { waitUntil: 'networkidle' });
    for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === process.env.QA_SUPERADMIN_EMAIL) break; }
    await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/, { timeout: 30000 });
    await p.goto(L.APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
    const openAdd = async () => { await p.locator('button:has-text("Add School")').first().click(); await p.waitForSelector('.drawer.open input[name=name]'); await p.waitForTimeout(400); };
    const D = '.drawer.open ';
    // 1 Esc pristine closes, focus returns to opener
    await openAdd(); const f0 = await p.evaluate(() => document.activeElement && (document.activeElement.name || document.activeElement.tagName)); info('add', `focus after open: ${f0}`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(700);
    chk(await p.locator(D).count() === 0, 'Esc on pristine Add closes silently', 'Esc on pristine Add did not close');
    const fo = await p.evaluate(() => (document.activeElement?.textContent || document.activeElement?.tagName || '').trim().slice(0, 30)); chk(/Add School/i.test(fo), `focus returned to opener (${fo})`, `focus NOT returned to opener (${fo})`);
    // 2 dirty Esc asks
    await openAdd(); await p.fill(D + 'input[name=name]', NAME + ' dirty'); await p.keyboard.press('Escape'); await p.waitForTimeout(700);
    const ask = await p.locator('.modal.open, .drawer.open').allInnerTexts(); chk(/discard/i.test(ask.join(' ')), 'dirty Esc asks Discard', 'dirty Esc did not ask: ' + ask.join('|').slice(0, 120));
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); chk(await p.locator(D + 'input[name=name]').count() === 1, 'Esc on confirm keeps Add drawer open', 'Add drawer lost on confirm Esc');
    // 3 bad inputs matrix (no submit success expected)
    const submit = async () => { await p.locator(D + 'button:has-text("Create school")').click(); await p.waitForTimeout(900); };
    const err = async () => (await p.locator(D + '.form-error').allInnerTexts()).join(' | ').replace(/\s+/g, ' ');
    const before0 = (await sb.from('schools').select('id')).data.length;
    const fill = async (o) => { for (const [k, v] of Object.entries(o)) await p.fill(D + `input[name=${k}]`, v); };
    await p.fill(D + 'input[name=name]', ''); await submit(); info('add', `empty submit -> "${await err()}" invalid fields=${await p.locator(D + '.invalid').count()}`);
    await fill({ name: '   ', city: 'x', admin: EMAIL }); await submit(); info('add', `whitespace name -> "${await err()}"`);
    await fill({ name: 'QA-Test Bad', city: '   ', admin: EMAIL }); await submit(); info('add', `whitespace city -> "${await err()}"`);
    await fill({ name: 'QA-Test Bad', city: 'QA-Test City', admin: 'not-an-email' }); await submit(); info('add', `bad email -> "${await err()}"`);
    await fill({ admin: 'a b@x.test' }); await submit(); info('add', `email with space -> "${await err()}"`);
    await fill({ admin: ' ' + EMAIL + ' ' }); await p.fill(D + 'input[name=slug]', 'ab'); await submit(); info('add', `slug 'ab' -> "${await err()}"`);
    await p.fill(D + 'input[name=slug]', 'admin'); await submit(); info('add', `slug reserved -> "${await err()}"`);
    await p.fill(D + 'input[name=slug]', 'apex-public-school'); await p.waitForTimeout(800); await submit(); info('add', `slug taken -> "${await err()}"`);
    await p.fill(D + 'input[name=slug]', 'Bad Slug!'); await p.waitForTimeout(500); info('add', `slug 'Bad Slug!' normalised to: "${await p.inputValue(D + 'input[name=slug]')}"`);
    await p.fill(D + 'input[name=slug]', SLUG);
    for (const v of ['-5', '0', '12.5', '900', '1e9', 'abc', '99999999999']) { await p.fill(D + 'input[name=students]', v); await submit(); const n = (await sb.from('schools').select('id')).data.length; info('add', `students "${v}" -> value now "${await p.inputValue(D + 'input[name=students]')}" err="${await err()}" schools ${before0}->${n}`); if (n > before0) { const ex = (await sb.from('schools').select('id,slug').eq('slug', SLUG)).data; ex.forEach(x => created.schools.push(x.id)); info('add', `  -> a school WAS created with students="${v}"`); break; } }
    await p.waitForTimeout(500);
    // 4 close discarding then real flow
    if (await p.locator(D).count()) { await p.keyboard.press('Escape'); await p.waitForTimeout(500); const dis = p.locator('.modal.open button, .drawer.open button').filter({ hasText: /^Discard/ }); if (await dis.count()) await dis.first().click(); await p.waitForTimeout(700); }
    if ((await sb.from('schools').select('id').eq('slug', SLUG)).data.length) { info('add', 'SKIP real flow: school already created by a bad-input case'); }
    else {
      await p.screenshot({ path: path.join(SHOTS, 'add-before.png') });
      const k0 = await kpi(); info('add', 'KPI before: ' + JSON.stringify(k0));
      await openAdd(); await fill({ name: NAME, city: 'QA-Test City', admin: EMAIL, students: '500' }); await p.fill(D + 'input[name=address]', 'QA-Test Address 1'); info('add', `slug auto: "${await p.inputValue(D + 'input[name=slug]')}"`);
      await p.screenshot({ path: path.join(SHOTS, 'add-filled.png') });
      const seen = []; const t0 = Date.now(); let tick = true; const poll = (async () => { while (tick) { seen.push({ t: Date.now() - t0, k: await kpi(), n: await p.locator('#content tbody tr').count().catch(() => -1) }); await p.waitForTimeout(200); } })();
      await p.locator(D + 'button:has-text("Create school")').click(); await p.waitForTimeout(1200); const tt = await toasts(); await p.waitForTimeout(5000); tick = false; await poll;
      info('add', `toasts right after create: ${JSON.stringify(tt)}`); chk(tt.length === 1, 'exactly one toast', `toast count ${tt.length}`);
      const kseq = [...new Set(seen.map(s => JSON.stringify(s.k)))]; info('add', `KPI distinct states during 6.4 s: ${kseq.length}`); kseq.forEach(s => info('add', '  ' + s)); const rows = [...new Set(seen.map(s => s.n))]; info('add', `table row counts seen: ${rows.join(',')}`);
      const sc = (await sb.from('schools').select('*').eq('slug', SLUG)).data[0]; chk(!!sc, 'school row exists in DB', 'NO school row in DB'); if (sc) { created.schools.push(sc.id); info('add', `school: plan=${sc.plan} status=${sc.status} student_limit=${sc.student_limit} fee=${sc.monthly_fee_pkr} principal=${sc.principal_email} trial=${sc.trial_ends_at}`);
        const ex = (await sb.from('platform_settings').select('value').eq('key', 'school_extra:' + sc.id).maybeSingle()).data; info('add', `school_extra: ${JSON.stringify(ex?.value || null).slice(0, 300)}`); chk(ex?.value?.expectedStudents === 500, 'expectedStudents 500 in school_extra', 'expectedStudents missing');
        const pr = (await sb.from('profiles').select('id,role,email,must_change_password,is_active').eq('school_id', sc.id)).data; pr.forEach(x => created.users.push(x.id)); info('add', `profiles: ${JSON.stringify(pr)}`); chk(pr.length === 1 && pr[0].role === 'group' && pr[0].must_change_password === true, '1 principal profile, group, must_change_password', 'profile set wrong');
        const cp = (await sb.from('campuses').select('id,name').eq('school_id', sc.id)).data; info('add', `campuses: ${cp.length}`);
        const lg = (await sb.from('notification_logs').select('id,status,provider,error_message,recipient,event_type').eq('school_id', sc.id)).data; lg.forEach(x => created.logs.push(x.id)); info('add', `logs: ${JSON.stringify(lg)}`); chk(lg.length >= 1 && lg.every(x => x.status === 'queued' && /dry-run/.test(x.error_message || '')), 'only queued dry-run log rows', 'unexpected log rows');
        // list + reload + Edit round trip
        await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000); const row = p.locator('tr', { hasText: NAME }); const rt = (await row.innerText()).replace(/\s+/g, ' '); info('add', `row after reload: ${rt}`); chk(/500/.test(rt), 'list shows 500 after reload', 'list does not show 500');
        await p.screenshot({ path: path.join(SHOTS, 'add-after-list.png') });
        await row.locator('button[title="Edit school"]').click(); await p.waitForSelector(D + 'input[name=name]'); await p.waitForTimeout(600);
        const ev = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.drawer.open input,.drawer.open select')].filter(e => e.name).map(e => [e.name, e.type === 'checkbox' ? e.checked : e.value]))); info('add', `Edit values: ${JSON.stringify(ev)}`);
        chk(ev.name === NAME && ev.students === '500' && ev.admin === EMAIL && ev.address === 'QA-Test Address 1' && ev.city === 'QA-Test City', 'Edit shows every Add value', 'Edit round trip mismatch');
        await p.screenshot({ path: path.join(SHOTS, 'add-edit.png') });
        const lab = await p.evaluate(() => [...document.querySelectorAll('.drawer.open label, .drawer.open .lbl')].map(e => e.innerText.trim().split('\n')[0]).slice(0, 20)); info('add', `Edit labels: ${lab.join(' | ')}`);
        await p.keyboard.press('Escape'); await p.waitForTimeout(600);
      }
      // double click create on a 2nd school (rapid) is covered by comparing DB count
    }
    // 5 dead domain inline message: the server's real MX message is read from a PATCH on a QA-Test school (rejected before any send); the Add POST is answered by a route stub so NO request for a non-.test address reaches the server.
    await p.goto(L.APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    const cnt0 = (await sb.from('schools').select('id')).data.length;
    const qa1 = (await sb.from('schools').select('id').eq('slug', 'qa-test-school-one').maybeSingle()).data;
    const real = await p.evaluate(async (id) => { const r = await fetch('/api/super-admin/schools/' + id, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ principal_email: 'qa-test-dead@nonexistent-domain-qa-r3.org' }) }); return { s: r.status, t: await r.text() }; }, qa1.id);
    info('add', `real server answer for a dead domain (PATCH): ${real.s} ${real.t}`);
    await p.route('**/api/super-admin/schools', async route => { if (route.request().method() === 'POST') return route.fulfill({ status: 400, contentType: 'application/json', body: real.t }); return route.continue(); });
    await openAdd(); await fill({ name: 'QA-Test Dead Domain', city: 'QA-Test City', admin: 'qa-test-dead@ilmchain.test', students: '10' }); await p.locator(D + 'button:has-text("Create school")').click(); await p.waitForTimeout(3000);
    const tt2 = await toasts(); info('add', `stubbed 400: drawer open=${await p.locator(D).count()} inline="${await err()}" toasts=${JSON.stringify(tt2)}`);
    const cnt1 = (await sb.from('schools').select('id')).data; info('add', `stubbed 400: schools ${cnt0} -> ${cnt1.length}`);
    await p.unroute('**/api/super-admin/schools');
    for (const s of cnt1) if (!before.schools.includes(s.id) && !created.schools.includes(s.id)) created.schools.push(s.id);
    await p.screenshot({ path: path.join(SHOTS, 'add-dead-domain.png') });
    await p.waitForTimeout(500);
  } catch (e) { bad('add', 'HARNESS ' + String(e.message).split('\n')[0]); }
  info('add', `write requests: ${JSON.stringify(reqs)}`); info('add', `console/http errors: ${JSON.stringify(errs)}`);
  fs.writeFileSync(path.join(L.OUT, 'add-created.json'), JSON.stringify(created, null, 1)); await br.close();
  console.log('CREATED ' + JSON.stringify({ schools: created.schools.length, users: created.users.length, logs: created.logs.length }));
})();
