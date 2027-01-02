// Staging, adds one tagged proof row: a parent uploads a small QA-STG picture, the accountant rejects it, the parent sees why. No money changes.
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('proof-stg');
const ok = (c, n, t) => L.log(c ? 'PASS' : 'FAIL', n, t);
(async () => {
  const b = await L.launch(); const parent = await U.session(b, 'crescent-model', 'A1_P3'), acct = await U.session(b, 'crescent-model', 'A_ACCT1'); // a parent with an unpaid month and that campus's accountant
  const p = await parent.newPage(); await p.goto(g.app + '/parent/fees', { waitUntil: 'networkidle', timeout: 90000 }); await p.waitForTimeout(4000);
  const input = p.locator('main input[type=file]').first();
  if (!(await input.count())) { L.log('FAIL', 'proof', 'no unpaid month for this parent'); await b.close(); return; }
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await input.setInputFiles({ name: 'QA-STG-slip.png', mimeType: 'image/png', buffer: png }); await p.waitForTimeout(8000);
  ok(/school office is checking it/.test(await p.locator('body').innerText()), 'proof', 'parent uploaded; shows waiting');
  let r = await L.api(acct, 'GET', '/api/accountant/payment-proofs'); const mine = r.json?.proofs?.[0];
  const file = mine?.url ? await fetch(mine.url) : null; ok(Boolean(mine) && file?.status === 200, 'proof', `accountant sees it and can open the file (${file?.status})`);
  r = await L.api(acct, 'PATCH', '/api/accountant/payment-proofs', { id: mine?.id, reason: 'QA-STG test, please ignore' }); ok(r.status === 200, 'proof', `rejected ${r.status}`);
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(4000); ok(/QA-STG test, please ignore/.test(await p.locator('body').innerText()), 'proof', 'parent sees the reason');
  await b.close();
})().catch((e) => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
