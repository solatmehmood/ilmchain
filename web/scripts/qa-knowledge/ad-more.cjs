// School Admin follow-up checks: attendance save + absence alerts, CSV import/export, exams + print, staff edit, password, forgot password (no delivery), XSS, offline, deep link.
// Usage: SA_OUT=<scratch with ad.json> APP_URL=http://localhost:3013 [STEPS=<regex>] node scripts/qa-knowledge/ad-more.cjs   (fresh ad-setup.cjs fixture; restore the DB afterwards)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const L = require('./sa-lib.cjs'); const { sb } = L;
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ad.json'), 'utf8'));
const { chromium } = require(L.PW);
const [C1] = X.A.campuses, S = X.A.id;
let br, p;
const obs = m => console.log('  OBS ' + m);
const watch = c => c.addInitScript(() => { window.__t = []; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1 && (n.matches('.toast, .form-error') || n.closest?.('#toasts'))) { const t = (n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim(); if (t) window.__t.push(t); } }))).observe(document, { childList: true, subtree: true }); });
async function attempt(q, email, pw) {
  await q.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await q.fill('input[type=email]', email); await q.waitForTimeout(300); if (await q.inputValue('input[type=email]') === email) break; }
  await q.fill('input[type=password]', pw); await q.evaluate(() => { window.__t = []; }); await q.keyboard.press('Enter');
}
async function login(who) {
  const c = await br.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true }); await watch(c);
  const q = await c.newPage(); q.setDefaultTimeout(10000);
  await attempt(q, X.U[who].email, X.password);
  await q.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 });
  return q;
}
const go = async s => { await p.goto(`${L.APP}/admin${s ? '/' + s : ''}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1900); };
const clearT = () => p.evaluate(() => { window.__t = []; });
const toasts = async () => JSON.stringify(await p.evaluate(() => window.__t));
const submit = async t => { await clearT(); await p.locator('button:visible', { hasText: t }).last().click(); await p.waitForTimeout(3200); obs('toasts ' + await toasts()); };
const text = async () => (await p.locator('#content').innerText()).replace(/\s+/g, ' ');
const around = (t, re, n = 260) => { const i = t.search(re); return i < 0 ? `(no match for ${re})` : t.slice(Math.max(0, i - 40), i + n); };
const logs = async () => (await sb.from('notification_logs').select('id', { count: 'exact', head: true })).count;
const step = async (name, fn) => { if (process.env.STEPS && !new RegExp(process.env.STEPS).test(name)) return; console.log(`\n----- ${name}`); try { await fn(); } catch (e) { console.log('  NOT-RUN ' + String(e.message).split('\n').slice(0, 5).join(' | ')); } await p.keyboard.press('Escape').catch(() => {}); };
(async () => {
  br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  p = await login('admin');
  await step('attendance save + alerts', async () => {
    await go('attendance');
    await p.locator('#content input[placeholder^="Select"]').first().click(); await p.waitForTimeout(500);
    await p.getByText('Class Two-A', { exact: true }).last().click(); await p.waitForTimeout(2500);
    obs('before any save by anyone in the UI: ' + around(await text(), /Attendance saved for|Not yet marked/, 110));
    const n0 = await logs();
    const row = p.locator('#content tr', { hasText: 'QA-Test Student 09' });
    await row.getByText('Absent', { exact: true }).click(); await p.waitForTimeout(600);
    const calls = []; const h = r => { if (r.url().includes('/api/') && r.request().method() !== 'GET') calls.push(`${r.request().method()} ${r.url().replace(L.APP, '')} ${r.status()}`); }; p.on('response', h);
    await submit('Save Attendance'); p.off('response', h);
    obs('writes: ' + JSON.stringify(calls));
    obs('DB Student 09 today: ' + JSON.stringify((await sb.from('attendance').select('status').eq('student_id', X.students[8].id).eq('att_date', X.today)).data));
    obs('footer: ' + around(await text(), /Attendance saved for/, 110));
    obs(`notification_logs rows before ${n0}, after ${await logs()}`);
    await go('attendance');
    await p.locator('#content input[placeholder^="Select"]').first().click(); await p.waitForTimeout(500);
    await p.getByText('Class Two-A', { exact: true }).last().click(); await p.waitForTimeout(2500);
    obs('after reload: ' + around(await text(), /Unmarked/, 520));
    await p.locator('#content button', { hasText: 'Monthly Track' }).click(); await p.waitForTimeout(2500);
    obs('monthly track: ' + (await text()).slice(0, 900));
  });
  await step('import CSV', async () => {
    await go('students');
    await p.locator('#content button', { hasText: 'Import Students' }).click(); await p.waitForTimeout(800);
    const csv = ['Name,Class,Guardian,Phone,Email', 'QA-Test Imported One,Class One-A,QA-Test IG,+92 300 5556677,qa-test-import1@ilmchain.test', '=1+2 QA-Test Formula,Class One-A,QA-Test IG2,+92 300 5556678,qa-test-import2@ilmchain.test', 'QA-Test Bad Class,Nope-Z,QA-Test IG3,+92 300 5556679,'].join('\n');
    await p.locator('input[type=file]').last().setInputFiles({ name: 'qa.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
    await p.waitForTimeout(1500);
    obs('preview: ' + (await p.locator('.drawer:visible, .modal:visible').last().innerText()).replace(/\s+/g, ' ').slice(0, 900));
    await submit(/Import/);
    obs('DB imported: ' + JSON.stringify((await sb.from('students').select('full_name,class_name,roll_no').eq('school_id', S).or('full_name.ilike.*Imported One*,full_name.ilike.*Formula*,full_name.ilike.*Bad Class*')).data));
  });
  await step('students CSV export', async () => {
    await go('students');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#content button', { hasText: /^\s*CSV\s*$/ }).first().click()]);
    const f = path.join(L.OUT, dl.suggestedFilename()); await dl.saveAs(f);
    const body = f.endsWith('.zip') ? execFileSync('unzip', ['-p', f]).toString() : fs.readFileSync(f, 'utf8');
    obs(`${dl.suggestedFilename()} lines=${body.trim().split('\n').length} has WESTONLY=${body.includes('WESTONLY')}`);
    obs('header+2: ' + body.split('\n').slice(0, 3).join(' || '));
    obs('formula row: ' + (body.split('\n').find(l => l.includes('Formula')) || 'none'));
  });
  await step('exams + result card print', async () => {
    const subj = ['English', 'Mathematics', 'Science', 'Urdu', 'Social Studies', 'Computer Science'];
    await sb.from('exam_marks').delete().eq('school_id', S);
    const r = await sb.from('exam_marks').insert(subj.map((s, i) => ({ school_id: S, campus_id: C1, session_id: X.A.session, student_id: X.students[0].id, term: 'First Term', subject: s, obtained_marks: 80, total_marks: 100 })));
    if (r.error) throw new Error(r.error.message);
    await go('exams'); obs('exams: ' + (await text()).slice(0, 900));
    await p.context().addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
    const pop = p.context().waitForEvent('page', { timeout: 6000 }).catch(() => null);
    await clearT();
    await p.locator('#content button', { hasText: /Bulk Print Cards/ }).click();
    const w = await pop; await p.waitForTimeout(2500);
    if (w) { obs('print window: ' + (await w.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 800)); await w.close(); }
    else obs('no popup; toasts ' + await toasts() + ' iframes: ' + JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('iframe')].map(f => (f.contentDocument?.body?.innerText || '').replace(/\s+/g, ' ').slice(0, 800)))));
  });
  await step('test reports', async () => {
    await go('test-reports');
    await p.locator('#content input[placeholder^="Select"], #content select').first().click(); await p.waitForTimeout(500);
    await p.getByText('Class Two-A', { exact: true }).last().click(); await p.waitForTimeout(1500);
    obs('Two-A has 1 completed test in DB (avg 20/25, pass 75%): ' + (await text()).slice(0, 900));
  });
  await step('online class drawer', async () => {
    await go('online');
    await p.locator('#content tr', { hasText: 'QA-Test Started 10 min ago' }).locator('button').last().click(); await p.waitForTimeout(1200);
    obs('drawer: ' + (await p.locator('.drawer:visible').last().innerText()).replace(/\s+/g, ' ').slice(0, 900));
  });
  await step('staff edit: deactivate + self', async () => {
    await go('setup');
    await p.locator('button[aria-label="Edit QA-Test Accountant"], button[title="Edit QA-Test Accountant"]').first().click(); await p.waitForTimeout(900);
    const d = p.locator('.drawer:visible').last();
    obs('edit drawer: ' + (await d.innerText()).replace(/\s+/g, ' ').slice(0, 900));
    obs('fields: ' + JSON.stringify(await d.locator('input').evaluateAll(es => es.map(e => `${e.name || '-'}:${e.type}:${e.value}${e.readOnly ? ':readonly' : ''}${e.disabled ? ':disabled' : ''}`))));
    const em = d.locator('input[name=email]:not([type=hidden])');
    if (await em.count() && await em.isEditable()) {
      await em.fill('qa-test-ad-acct-changed@ilmchain.test'); await submit(/Save/);
      obs('DB after email edit: ' + JSON.stringify((await sb.from('profiles').select('email').eq('id', X.U.accountant.id).single()).data));
    } else obs('email not editable');
    await go('setup');
    obs('own row controls: ' + JSON.stringify(await p.locator('#content tr', { hasText: 'QA-Test Admin East' }).last().locator('button').evaluateAll(bs => bs.map(b => (b.getAttribute('aria-label') || b.title || b.innerText) + (b.disabled ? ' [disabled]' : '')))));
  });
  await step('stored XSS', async () => {
    const bad = '<img src=x onerror="window.__xss=1">QA-Test XSS';
    await sb.from('students').update({ full_name: bad }).eq('id', X.students[4].id);
    await sb.from('issues').update({ subject: bad, detail: bad }).eq('id', X.issues[1].id);
    for (const s of ['', 'students', 'siblings', 'complaints', 'reports', 'exams', 'ptm']) { await go(s); obs(`/admin/${s} executed=${await p.evaluate(() => !!window.__xss)} injected <img>=${await p.locator('#content img[src="x"]').count()}`); }
  });
  await step('offline write', async () => {
    await go('expenses');
    await p.locator('#content button', { hasText: 'Record Expense' }).click(); await p.waitForTimeout(800);
    await p.locator('[name=desc]:visible').last().fill('QA-Test offline'); await p.locator('[name=amount]:visible').last().fill('500');
    await p.context().setOffline(true);
    await submit('Save record');
    obs('list shows the row while offline: ' + (await text()).includes('QA-Test offline'));
    await p.context().setOffline(false);
    obs('DB rows: ' + (await sb.from('expenses').select('id').eq('title', 'QA-Test offline')).data.length);
  });
  await step('login errors', async () => {
    for (const [label, e, pw] of [['wrong password', X.U.admin.email, 'wrong-Pass123'], ['unknown email', 'qa-test-nobody@ilmchain.test', 'wrong-Pass123'], ['inactive', X.U.inactive.email, X.password], ['other school', X.U.adminB.email, X.password]]) {
      const c = await br.newContext(); await watch(c); const q = await c.newPage();
      await attempt(q, e, pw); await q.waitForTimeout(3500);
      obs(`${label}: ${new URL(q.url()).pathname} ${JSON.stringify(await q.evaluate(() => window.__t))}`); await c.close();
    }
  });
  await step('forgot password, no delivery', async () => {
    for (const e of [X.U.admin2.email, 'qa-test-nobody@ilmchain.test']) {
      const c = await br.newContext(); await watch(c); const q = await c.newPage();
      await q.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
      await q.getByText('Forgot password?').click(); await q.waitForTimeout(700);
      await q.locator('input[type=email]:visible').last().fill(e);
      const res = q.waitForResponse(r => r.url().includes('forgot-password'), { timeout: 10000 }).catch(() => null);
      await q.locator('input[type=email]:visible').last().press('Enter');
      const r = await res; await q.waitForTimeout(1500);
      obs(`${e.includes('nobody') ? 'unknown' : 'known'}: ${r ? r.status() + ' ' + (await r.text()).slice(0, 220) : 'no request'}`); await c.close();
    }
  });
  await step('deep link after logout', async () => {
    const c = await br.newContext(); await watch(c); const q = await c.newPage();
    await attempt(q, X.U.admin.email, X.password);
    await q.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 });
    const keep = (await c.cookies()).filter(k => k.name === 'ilm_school');
    await c.clearCookies(); await c.addCookies(keep); await q.evaluate(() => localStorage.clear());
    await q.goto(L.APP + '/admin/expenses', { waitUntil: 'networkidle' }); await q.waitForTimeout(1500);
    const u = new URL(q.url()); obs('session lost on /admin/expenses -> ' + u.pathname + u.search);
    await q.fill('input[type=email]', X.U.admin.email).catch(() => {}); await q.waitForTimeout(800);
    await q.fill('input[type=email]', X.U.admin.email); await q.fill('input[type=password]', X.password); await q.keyboard.press('Enter');
    await q.waitForTimeout(8000); obs('after sign-in -> ' + new URL(q.url()).pathname); await c.close();
  });
  await step('password change', async () => {
    await go('settings');
    const f = p.locator('#content input[type=password]');
    for (const [label, a, b, c] of [['wrong current', 'nope-Pass123', 'QaNew!Pass2027', 'QaNew!Pass2027'], ['weak', X.password, 'abc', 'abc'], ['mismatch', X.password, 'QaNew!Pass2027', 'QaNew!Pass2028'], ['valid', X.password, 'QaNew!Pass2027', 'QaNew!Pass2027']]) {
      await f.nth(0).fill(a); await f.nth(1).fill(b); await f.nth(2).fill(c);
      console.log('  -- ' + label); await submit('Update Password');
    }
    for (const [label, pw] of [['old password', X.password], ['new password', 'QaNew!Pass2027']]) {
      const c = await br.newContext(); await watch(c); const q = await c.newPage();
      await attempt(q, X.U.admin.email, pw); await q.waitForTimeout(6000);
      obs(`${label} -> ${new URL(q.url()).pathname}`); await c.close();
    }
  });
  await br.close();
})().catch(e => { console.error('MORE FAIL', e.message); process.exit(1); });
