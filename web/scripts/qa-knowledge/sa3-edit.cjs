// Element-matrix bad-input run for the SA Edit School drawer + Add Exception + Add Video Guide + Plans + Billing + Settings fields (local DB, QA-Test School One only; no mail path; no Add School submit).
// For each case: value typed, drawer still open?, inline error, toasts (count + text), PATCH count + status, DB value. Restores the school at the end.
// Usage (from web/): SA_OUT=<dir> APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/sa3-edit.cjs [only=edit,exc,guide,plans,billing,settings]
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs'); guard('sa3-edit');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info } = L; const { chromium } = require(L.PW);
const SHOTS = process.env.SHOTS || '/tmp/ilmchain-qa/shots3'; fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = (process.env.ONLY || 'edit,exc,guide,plans,billing,settings').split(',');
const SLUG1 = 'qa-test-school-one';
(async () => {
  const sch = (await sb.from('schools').select('*').eq('slug', SLUG1).single()).data; const ID = sch.id;
  const extra0 = (await sb.from('platform_settings').select('*').eq('key', 'school_extra:' + ID).maybeSingle()).data;
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const c = await br.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); const errs = [], writes = [];
  p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200))); p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 200)));
  p.on('response', r => { if (r.request().method() !== 'GET' && /\/api\//.test(r.url())) writes.push(`${r.request().method()} ${r.url().replace(L.APP, '').replace(/[0-9a-f-]{36}/, ':id')} ${r.status()}`); if (r.status() >= 400 && !/auth\/v1/.test(r.url())) errs.push(`HTTP ${r.status()} ${r.url().replace(L.APP, '')}`); });
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('.toast')].map(e => e.innerText.trim().replace(/\s+/g, ' ')));
  const D = '.drawer.open ';
  const err = async (sel = D) => (await p.locator(sel + '.form-error').allInnerTexts()).join(' | ').replace(/\s+/g, ' ').trim();
  const login = async () => { await p.goto(L.APP + '/login', { waitUntil: 'networkidle' }); for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === process.env.QA_SUPERADMIN_EMAIL) break; } await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/, { timeout: 30000 }); };
  const db = async () => { const s = (await sb.from('schools').select('name,slug,city,country,principal_email,plan,status,student_limit').eq('id', ID).single()).data; const e = (await sb.from('platform_settings').select('value').eq('key', 'school_extra:' + ID).maybeSingle()).data?.value || {}; return { ...s, extra: { expectedStudents: e.expectedStudents, address: (e.address || '').slice(0, 30), paymentMethod: e.paymentMethod } }; };
  const openEdit = async () => { await p.goto(L.APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500); await p.locator('tr', { hasText: 'QA-Test School One' }).locator('button[title="Edit school"]').click(); await p.waitForSelector(D + 'input[name=name]'); await p.waitForTimeout(500); };
  const save = () => p.locator(D + 'button:has-text("Save changes"), ' + D + 'button:has-text("Save Changes")').first();
  try {
    await login();
    if (ONLY.includes('edit')) {
      const cases = [['name', ''], ['name', '   '], ['name', 'x'], ['name', 'N'.repeat(121)], ['name', '<img src=x onerror=alert(1)>QA-Test'], ['name', 'QA-Test 😀 مدرسة النور'], ['name', '  QA-Test Padded  '],
        ['city', ''], ['city', '   '], ['city', 'C'.repeat(81)], ['city', "'; DROP TABLE schools;--"],
        ['slug', 'ab'], ['slug', 'AB-Case'], ['slug', 'a--b'], ['slug', 'a b'], ['slug', 's'.repeat(49)], ['slug', 'apex-public-school'], ['slug', 'admin'],
        ['address', 'A'.repeat(600)], ['address', '<script>window.__x=1</script>'],
        ['students', ''], ['students', '0'], ['students', '-5'], ['students', '12.5'], ['students', '1e3'], ['students', '1000000'], ['students', '1000001'], ['students', '99999'], ['students', '50']];
      for (const [f, v] of cases) {
        await openEdit(); const sel = D + `input[name=${f}]`; if (!(await p.locator(sel).count())) { bad('edit', `no field ${f}`); continue; }
        const w0 = writes.length; await p.fill(sel, v); await p.waitForTimeout(500); const dis = await save().isDisabled().catch(() => 'n/a'); const aria = await save().getAttribute('aria-disabled').catch(() => null);
        const ph = await p.locator(sel).getAttribute('maxlength'); let t = [], e1 = '', still = true;
        if (!dis || aria !== 'true') { await save().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(1800); t = await toasts(); e1 = await err(); still = (await p.locator(D + 'input[name=name]').count()) > 0; }
        const hint = await p.locator(D).first().innerText().then(x => (x.match(/(taken|available|lowercase|reserved|in use)[^\n]{0,60}/i) || [''])[0]).catch(() => '');
        const d = await db(); info('edit', `${f}=${JSON.stringify(v.length > 40 ? v.slice(0, 20) + '…(' + v.length + ')' : v)} maxlen=${ph} saveDisabled=${dis}/${aria} open=${still} err="${e1}" hint="${hint}" toasts=${JSON.stringify(t)} writes=[${writes.slice(w0).join(',')}] db=${JSON.stringify({ [f]: f === 'students' ? d.extra.expectedStudents : f === 'address' ? d.extra.address : d[f] })} ${/<|'/.test(String(d[f] || '')) ? '(stored raw, rendered escaped?)' : ''}`);
        // restore
        await sb.from('schools').update({ name: sch.name, city: sch.city, slug: sch.slug, principal_email: sch.principal_email }).eq('id', ID);
        if (extra0) await sb.from('platform_settings').upsert({ key: extra0.key, value: extra0.value }); else await sb.from('platform_settings').delete().eq('key', 'school_extra:' + ID);
      }
      // Stored XSS in list: set name via DB, view list / drawer / toast
      info('edit', `console/http errors so far: ${JSON.stringify(errs.slice(0, 10))}`);
    }
    if (ONLY.includes('exc')) {
      await p.goto(L.APP + '/super-admin/billing', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
      await p.locator('button:has-text("Add Exception")').first().click(); await p.waitForSelector(D + 'select'); await p.waitForTimeout(400);
      info('exc', `fields: ${await p.$$eval(D + 'input,select', e => e.map(x => x.name + ':' + x.type + ':' + (x.value || '').slice(0, 12)).join(' ; '))}`);
      const sv = p.locator(D + 'button:has-text("Save Exception")');
      await sv.click(); await p.waitForTimeout(800); info('exc', `empty submit err="${await err()}" toasts=${JSON.stringify(await toasts())}`);
      await p.fill(D + 'input[name=reason]', '   '); await sv.click(); await p.waitForTimeout(800); info('exc', `whitespace reason err="${await err()}"`);
      await p.fill(D + 'input[name=reason]', 'R'.repeat(600)); info('exc', `600-char reason maxlength attr=${await p.locator(D + 'input[name=reason]').getAttribute('maxlength')}`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(600); info('exc', `Esc dirty -> text=${(await p.locator('.modal.open, .drawer.open').allInnerTexts()).join('|').slice(0, 100)}`);
      await p.screenshot({ path: path.join(SHOTS, 'exc-esc.png') });
    }
    if (ONLY.includes('guide')) {
      await p.goto(L.APP + '/super-admin/guides', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
      await p.locator('button:has-text("Add Video Guide")').first().click(); await p.waitForSelector(D + 'input[name=title]'); await p.waitForTimeout(400);
      const add = p.locator(D + 'button:has-text("Add Guide")'); const gcases = [['title', ''], ['title', '   '], ['dur', 'abc'], ['dur', '99:99'], ['dur', '0:00'], ['url', 'ftp://x'], ['url', 'http://insecure.test/v'], ['url', 'javascript:alert(1)'], ['summary', '']];
      await p.fill(D + 'input[name=title]', 'QA-Test G'); await p.fill(D + '[name=summary]', 'QA-Test summary'); await p.fill(D + 'input[name=dur]', '1:30');
      for (const [f, v] of gcases) { const sel = D + (f === 'summary' ? '[name=summary]' : `input[name=${f}]`); const old = await p.inputValue(sel); await p.fill(sel, v); await add.click(); await p.waitForTimeout(900); info('guide', `${f}=${JSON.stringify(v)} err="${await err()}" toasts=${JSON.stringify(await toasts())} open=${await p.locator(D).count()}`); await p.fill(sel, old); if (!(await p.locator(D).count())) break; }
      const g = (await sb.from('platform_settings').select('value').eq('key', 'video_guides').maybeSingle()).data?.value || []; info('guide', `video_guides in DB: ${g.length} (QA-Test: ${g.filter(x => /QA-Test/.test(x.title)).length})`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(500); const dis = p.locator('.modal.open button, .drawer.open button').filter({ hasText: /^Discard/ }); if (await dis.count()) await dis.first().click();
    }
    if (ONLY.includes('plans')) {
      const pc0 = (await sb.from('plan_configs').select('*')).data;
      await p.goto(L.APP + '/super-admin/plans', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
      info('plans', `fields: ${await p.$$eval('#content input,#content select,#content textarea', e => e.map(x => (x.name || x.id || x.placeholder) + ':' + x.type + ':' + (x.value || '').slice(0, 14) + ':min=' + x.min + ':max=' + x.max + ':ml=' + x.maxLength).join(' ; '))}`);
      const price = p.locator('#content input[type=number]').first(), lim = p.locator('#content input[type=number]').nth(1), tag = p.locator('#content input[type=text]').first();
      for (const [lbl, loc, v] of [['price', price, '-5'], ['price', price, '12.5'], ['price', price, '1e15'], ['price', price, ''], ['limit', lim, '0'], ['limit', lim, '-1'], ['limit', lim, '1000001'], ['limit', lim, '12.5'], ['tagline', tag, 'T'.repeat(500)], ['tagline', tag, '']]) {
        const old = await loc.inputValue(); await loc.fill(v); await p.waitForTimeout(300); const w0 = writes.length; await p.locator('button:has-text("Save Starter Plan")').click(); await p.waitForTimeout(1600);
        info('plans', `${lbl}=${JSON.stringify(v.length > 30 ? v.slice(0, 10) + '…' : v)} toasts=${JSON.stringify(await toasts())} err="${await err('#content ')}" writes=[${writes.slice(w0).join(',')}] input now="${(await loc.inputValue()).slice(0, 20)}"`);
        await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2200);
        const pcn = (await sb.from('plan_configs').select('*')).data; if (JSON.stringify(pcn) !== JSON.stringify(pc0)) { info('plans', 'plan_configs CHANGED -> restoring'); for (const r of pc0) await sb.from('plan_configs').upsert(r); }
      }
      const pcn = (await sb.from('plan_configs').select('*')).data; info('plans', `plan_configs identical to snapshot: ${JSON.stringify(pcn) === JSON.stringify(pc0)}`);
    }
    if (ONLY.includes('billing')) {
      const bs0 = (await sb.from('platform_settings').select('*').eq('key', 'billing_rules')).data;
      await p.goto(L.APP + '/super-admin/billing', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
      const grace = p.locator('#content input[type=number]').first(); info('billing', `grace input: min=${await grace.getAttribute('min')} max=${await grace.getAttribute('max')} value=${await grace.inputValue()}`);
      for (const v of ['0', '-3', '12.5', '999', '']) { await grace.fill(v); await p.waitForTimeout(300); await p.locator('button:has-text("Save Billing Rules")').click(); await p.waitForTimeout(1500); info('billing', `grace=${JSON.stringify(v)} toasts=${JSON.stringify(await toasts())} err="${await err('#content ')}" now="${await grace.inputValue()}"`); }
      const em = p.locator('#content input[type=email]').first(); for (const v of ['bad', '', 'a@b']) { await em.fill(v); await p.locator('button:has-text("Save Billing Rules")').click(); await p.waitForTimeout(1300); info('billing', `sender=${JSON.stringify(v)} toasts=${JSON.stringify(await toasts())} err="${await err('#content ')}"`); }
      await sb.from('platform_settings').delete().eq('key', 'billing_rules'); for (const r of bs0) await sb.from('platform_settings').upsert(r);
      info('billing', `billing_rules restored: ${JSON.stringify((await sb.from('platform_settings').select('*').eq('key', 'billing_rules')).data) === JSON.stringify(bs0)}`);
    }
  } catch (e) { bad('sa3-edit', 'HARNESS ' + String(e.message).split('\n')[0]); }
  info('final', `console/http errors: ${JSON.stringify(errs)}`);
  await sb.from('schools').update({ name: sch.name, city: sch.city, slug: sch.slug, principal_email: sch.principal_email }).eq('id', ID);
  if (extra0) await sb.from('platform_settings').upsert({ key: extra0.key, value: extra0.value }); else await sb.from('platform_settings').delete().eq('key', 'school_extra:' + ID);
  await br.close();
})();
