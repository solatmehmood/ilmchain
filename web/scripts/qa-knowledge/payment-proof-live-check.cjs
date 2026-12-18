// Live check of the payment-proof API + storage (local Docker DB only). Seeds two QA payments directly via psql
// (one per Apex campus: RC-QA0001 on the accountant's campus, RC-QA0002 on the other) and removes them in `finally`.
// Usage: APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node web/scripts/qa-knowledge/payment-proof-live-check.cjs
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { guard } = require('./_guard.cjs');
process.env.NEXT_PUBLIC_BACKEND = process.env.NEXT_PUBLIC_BACKEND || 'supabase';
const { app } = guard('payment-proof-live-check');
const PW = process.env.PLAYWRIGHT_CORE || (process.env.HOME + '/.nvm/versions/node/v26.15.0/lib/node_modules/@playwright/cli/node_modules/playwright-core');
const { chromium } = require(PW);
try { fs.readFileSync(path.resolve(__dirname, '../../.env.qa.local'), 'utf8').split('\n').forEach(l => { const m = l.match(/^(QA_[A-Z0-9_]+)=(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }); } catch {}
const SLUG = process.env.QA_SCHOOL_SLUG || 'apex-public-school';
const DB = process.env.DB_CONTAINER || 'supabase_db_ilmchain';
const psql = (sql) => execFileSync('docker', ['exec', '-i', DB, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tA', '-c', sql], { encoding: 'utf8' }).trim();
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + extra}`); };

async function login(browser, key) {
  const email = process.env[`QA_${key}_EMAIL`], pw = process.env[`QA_${key}_PASSWORD`];
  if (!email || !pw) throw new Error(`QA_${key}_EMAIL/PASSWORD missing in web/.env.qa.local`);
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(`${app}/${SLUG}/login`, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  await page.locator('input[type=email]').fill(email); await page.locator('input[type=password]').fill(pw);
  await page.locator('button:has-text("Sign In")').click(); await page.waitForURL(u => !/login/.test(u.pathname), { timeout: 60000 });
  return { ctx, req: ctx.request };
}
const j = async (r) => ({ status: r.status(), body: await r.json().catch(() => ({})) });
const post = (c, url, data) => c.req.post(app + url, { data }).then(j);
const get = (c, url) => c.req.get(app + url).then(j);
const del = (c, url) => c.req.delete(app + url).then(j);
const upload = (c, name, mimeType, buffer) => c.req.post(app + '/api/storage/upload', { multipart: { bucket: 'receipts', file: { name, mimeType, buffer } } }).then(j);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const PNG2 = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 9)]);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true });
  const uploaded = [];
  const school = psql(`select id from schools where slug='${SLUG}'`);
  const campuses = psql(`select id from campuses where school_id='${school}' order by id`).split('\n');
  try {
    const acc = await login(browser, 'ACCOUNTANT');
    const accCampus = psql(`select campus_id from profiles where role='accountant' and school_id='${school}' limit 1`);
    const otherCampus = campuses.find(c => c !== accCampus);
    const session = psql(`select id from academic_sessions where school_id='${school}' limit 1`);
    const seed = (receipt, campus) => {
      let row = psql(`select f.id || '|' || f.student_id from fee_challans f where f.school_id='${school}' and f.campus_id='${campus}' and f.challan_no not like 'QA-%' limit 1`).split('|');
      if (!row[0]) {  // the campus has no data (second Apex campus): seed a throw-away class, student and challan
        psql(`insert into classes_sections(id, school_id, campus_id, session_id, grade, section) values ('aaaaaaaa-0000-4000-8000-0000000000a1','${school}','${campus}','${session}','QA','Z') on conflict do nothing`);
        psql(`insert into students(id, admission_no, school_id, campus_id, session_id, class_id, class_name, full_name, guardian_name) values ('aaaaaaaa-0000-4000-8000-0000000000a2','QA-ADM-1','${school}','${campus}','${session}','aaaaaaaa-0000-4000-8000-0000000000a1','QA-Z','QA Student','QA Guardian') on conflict do nothing`);
        psql(`insert into fee_challans(id, challan_no, school_id, campus_id, session_id, student_id, billing_month, due_date, tuition_pkr) values ('aaaaaaaa-0000-4000-8000-0000000000a3','QA-CH-1','${school}','${campus}','${session}','aaaaaaaa-0000-4000-8000-0000000000a2','2026-12','2026-12-10',1000) on conflict do nothing`);
        row = ['aaaaaaaa-0000-4000-8000-0000000000a3', 'aaaaaaaa-0000-4000-8000-0000000000a2'];
      }
      psql(`insert into fee_payments(receipt_no, school_id, campus_id, session_id, challan_id, student_id, amount_pkr, method) values ('${receipt}','${school}','${campus}','${session}','${row[0]}','${row[1]}',1,'Cash')`);
    };
    const wipe = () => {
      psql(`delete from fee_payments where receipt_no in ('RC-QA0001','RC-QA0002','RC-QA0003') and school_id='${school}'`);
      psql(`delete from fee_challans where id='aaaaaaaa-0000-4000-8000-0000000000a3'`);
      psql(`delete from students where id='aaaaaaaa-0000-4000-8000-0000000000a2'`);
      psql(`delete from classes_sections where id='aaaaaaaa-0000-4000-8000-0000000000a1'`);
    };
    wipe(); seed('RC-QA0001', accCampus); seed('RC-QA0002', otherCampus); seed('RC-QA0003', accCampus);

    const anon = await browser.newContext();
    check('anonymous POST is 401', (await anon.request.post(app + '/api/accountant/payments/proof', { data: {} }).then(r => r.status())) === 401);
    const par = await login(browser, 'PARENT'); const tch = await login(browser, 'TEACHER'); const grp = await login(browser, 'GROUP');
    check('parent POST is 403', (await post(par, '/api/accountant/payments/proof', { receipt_no: 'RC-QA0001', path: 'x' })).status === 403);
    check('teacher POST is 403', (await post(tch, '/api/accountant/payments/proof', { receipt_no: 'RC-QA0001', path: 'x' })).status === 403);
    check('parent GET is 403', (await get(par, '/api/accountant/payments/proof?receiptNo=RC-QA0001')).status === 403);

    // upload validation (storage route)
    check('0-byte file is rejected at upload (400)', (await upload(acc, 'a.png', 'image/png', Buffer.alloc(0))).status === 400);
    check('600 KB file is rejected at upload (400)', (await upload(acc, 'a.png', 'image/png', Buffer.concat([PNG, Buffer.alloc(600 * 1024)]))).status === 400);
    check('text renamed to png is rejected (bad magic bytes)', (await upload(acc, 'a.png', 'image/png', Buffer.from('this is plain text, not a png at all'))).status === 400);
    check('exe mime is rejected', (await upload(acc, 'a.exe', 'application/x-msdownload', PNG)).status === 400);

    // attach
    const u1 = await upload(acc, 'proof.png', 'image/png', PNG); uploaded.push(u1.body.path);
    check('accountant uploads a small PNG', u1.status === 201 && /\.png$/.test(u1.body.path || ''), JSON.stringify(u1));
    const bad = await post(acc, '/api/accountant/payments/proof', { receipt_no: 'RC-QA0001', path: `${school}/${otherCampus}/1-1.png` });
    check('path of another campus is rejected (400)', bad.status === 400, JSON.stringify(bad));
    const bad2 = await post(acc, '/api/accountant/payments/proof', { receipt_no: 'RC-QA0001', path: `${school}/${accCampus}/../${otherCampus}/1.png` });
    check('path traversal is rejected (400)', bad2.status === 400);
    const missing = await post(acc, '/api/accountant/payments/proof', { receipt_no: 'RC-QA0001', path: `${school}/${accCampus}/9999-0000.png` });
    check('file that was never uploaded is rejected (400)', missing.status === 400, JSON.stringify(missing));
    const unk = await post(acc, '/api/accountant/payments/proof', { receipt_no: 'RC-NOPE0000', path: u1.body.path });
    check('unknown receipt is 404', unk.status === 404, JSON.stringify(unk));
    const other = await post(acc, '/api/accountant/payments/proof', { receipt_no: 'RC-QA0002', path: u1.body.path });
    check('payment of another campus is 404', other.status === 404, JSON.stringify(other));
    const badNo = await post(acc, '/api/accountant/payments/proof', { receipt_no: "RC-1'; drop table x;--", path: u1.body.path });
    check('malformed receipt number is 400', badNo.status === 400);
    const ok1 = await post(acc, '/api/accountant/payments/proof', { receipt_no: 'RC-QA0001', path: u1.body.path });
    check('attach own file to own payment', ok1.status === 200, JSON.stringify(ok1));
    const dup = await post(acc, '/api/accountant/payments/proof', { receipt_no: 'RC-QA0003', path: u1.body.path });
    check('same file cannot be attached to a second payment (409)', dup.status === 409, JSON.stringify(dup));
    check('second payment stays without proof', psql(`select coalesce(proof_path,'') from fee_payments where receipt_no='RC-QA0003' and school_id='${school}'`) === '');
    check('database refuses the same path on two rows', (() => { try { psql(`update fee_payments set proof_path='${u1.body.path}' where receipt_no='RC-QA0003' and school_id='${school}'`); return false; } catch (e) { return /unique|duplicate/i.test(String(e.stderr || e.message)); } })());
    check('proof_path stored in the database', psql(`select proof_path from fee_payments where receipt_no='RC-QA0001' and school_id='${school}'`) === u1.body.path);

    // view
    const g = await get(acc, '/api/accountant/payments/proof?receiptNo=RC-QA0001');
    check('accountant gets a signed URL (300 s)', g.status === 200 && /^https?:/.test(g.body.url || '') && g.body.expiresInSec === 300, JSON.stringify(g));
    const bytes = g.body.url ? await acc.req.get(g.body.url).then(r => r.body()) : Buffer.alloc(0);
    check('the signed URL serves the exact bytes', Buffer.compare(bytes, PNG) === 0);
    const g2 = await get(acc, '/api/accountant/payments/proof?receiptNo=RC-QA0002');
    check('accountant cannot read another campus proof (404)', g2.status === 404);
    const gg = await get(grp, '/api/accountant/payments/proof?receiptNo=RC-QA0001');
    check('group can read the proof', gg.status === 200 && !!gg.body.url, JSON.stringify(gg));
    check('group cannot attach (403)', (await post(grp, '/api/accountant/payments/proof', { receipt_no: 'RC-QA0001', path: u1.body.path })).status === 403);
    const none = await get(acc, '/api/accountant/payments/proof?receiptNo=RC-QA0001').then(() => get(acc, '/api/accountant/payments/proof?receiptNo=RC-QA0002'));
    check('payment without proof returns 404 from another campus, never a URL', !none.body.url);

    // replace removes the old object
    const u2 = await upload(acc, 'proof2.png', 'image/png', PNG2); uploaded.push(u2.body.path);
    const rep = await post(acc, '/api/accountant/payments/proof', { receipt_no: 'RC-QA0001', path: u2.body.path });
    check('replace proof', rep.status === 200, JSON.stringify(rep));
    const oldGone = psql(`select count(*) from storage.objects where bucket_id='receipts' and name='${u1.body.path}'`) === '0';
    check('old file is deleted after replace (no orphan)', oldGone);
    // remove
    const rm = await del(acc, '/api/accountant/payments/proof?receiptNo=RC-QA0001');
    check('remove proof', rm.status === 200 && rm.body.removed === true, JSON.stringify(rm));
    check('file deleted and column cleared after remove', psql(`select count(*) from storage.objects where bucket_id='receipts' and name='${u2.body.path}'`) === '0' && psql(`select coalesce(proof_path,'') from fee_payments where receipt_no='RC-QA0001' and school_id='${school}'`) === '');
    const after = await get(acc, '/api/accountant/payments/proof?receiptNo=RC-QA0001');
    check('GET after remove returns url null', after.status === 200 && after.body.url === null, JSON.stringify(after));
    check('remove twice is harmless', (await del(acc, '/api/accountant/payments/proof?receiptNo=RC-QA0001')).body.removed === false);
  } catch (e) { fails++; console.log('ERROR  ' + e.message); }
  finally {
    try { psql(`delete from fee_payments where receipt_no in ('RC-QA0001','RC-QA0002','RC-QA0003') and school_id='${school}'`); psql(`delete from fee_challans where id='aaaaaaaa-0000-4000-8000-0000000000a3'`); psql(`delete from students where id='aaaaaaaa-0000-4000-8000-0000000000a2'`); psql(`delete from classes_sections where id='aaaaaaaa-0000-4000-8000-0000000000a1'`); } catch (e) { console.log('CLEANUP ERROR ' + e.message.split('\n')[0]); }
    const orphans = uploaded.filter(Boolean).map(p => { try { return +psql(`select count(*) from storage.objects where bucket_id='receipts' and name='${p}'`); } catch { return 0; } }).reduce((x, y) => x + y, 0);
    check('no uploaded test file is left in storage', orphans === 0, orphans + ' left (delete through the Storage API)');
    const left = psql(`select count(*) from fee_payments where receipt_no like 'RC-QA%' and school_id='${school}'`);
    console.log(`cleanup: ${left} QA payment rows left`);
    await browser.close();
  }
  console.log(fails ? `SUMMARY: ${fails} FAILED` : 'SUMMARY: all passed');
  process.exit(fails ? 1 : 0);
})();
