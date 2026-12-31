// Payment proof on a School C receipt: attach, open, refuse a wrong or oversized file.
const fs = require('fs'), path = require('path'); const { L, logins } = require('./common.cjs'); const g = L.guard('d4-proof'); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd4-proof', m);
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient(); const c = await L.newContext(b); await L.uiLogin(c, '/riverside-academy/login', u.C_ACCT1_EMAIL, u.C_ACCT1_PW);
  const C = (await s.from('schools').select('id').eq('slug', 'riverside-academy').single()).data; const st = (await s.from('students').select('id').eq('school_id', C.id).eq('full_name', 'Amna Mirza').limit(1).single()).data; const pay = (await s.from('fee_payments').select('receipt_no,proof_path').eq('student_id', st.id).single()).data;
  const up = async (name, mimeType, buffer) => { const r = await c.request.post(g.app + '/api/storage/upload', { multipart: { bucket: 'receipts', file: { name, mimeType, buffer } } }); return { status: r.status(), json: await r.json().catch(() => null) }; };
  const bad = await up('note.html', 'text/html', Buffer.from('<p>x</p>')); out(bad.status >= 400 && bad.status < 500, `text file: ${bad.status} ${bad.json?.error || ''}`);
  const big = await up('big.png', 'image/png', Buffer.alloc(4 * 1024 * 1024)); out(big.status >= 400 && big.status < 500, `4 MB picture: ${big.status} ${big.json?.error || ''}`);
  const ok = await up('slip.png', 'image/png', fs.readFileSync(path.join(L.OUT, 'logo-riverside-academy.png'))); const file = ok.json?.path || ok.json?.data?.path;
  const att = await L.api(c, 'POST', '/api/accountant/payments/proof', { receipt_no: pay.receipt_no, path: file }); const view = await L.api(c, 'GET', `/api/accountant/payments/proof?receiptNo=${pay.receipt_no}`);
  const url = view.json?.url || view.json?.data?.url; out(ok.status < 300 && att.status === 200 && !!url && (await fetch(url)).status === 200, `picture: upload ${ok.status} ${ok.json?.error || ''}, attach ${att.status} ${att.json?.error || ''}, opens ${!!url}`);
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
