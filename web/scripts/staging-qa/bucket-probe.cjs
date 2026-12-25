// Each storage bucket: size and type limits, private files unreachable without a signature, signed URLs expire. Adds tiny tagged files, removes nothing.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'); const g = L.guard('bucket-probe');
(async () => {
  const S = L.serviceClient(), out = []; const check = (bucket, n, ok, info = '') => { out.push({ bucket, n, ok: !!ok, info: String(info).slice(0, 120) }); console.log(ok ? 'PASS' : 'FAIL', bucket, '|', n, '|', String(info).slice(0, 100)); };
  const sizes = { avatars: 204800, logos: 307200, receipts: 512000, 'student-photos': 204800, 'video-guides': 52428800 };
  for (const [b, max] of Object.entries(sizes)) {
    const video = b === 'video-guides', type = video ? 'video/mp4' : 'image/png', name = `qa-probe/${Date.now()}.${video ? 'mp4' : 'png'}`;
    const up = await S.storage.from(b).upload(name, Buffer.alloc(64, 1), { contentType: type }); check(b, 'allowed type accepted', !up.error, up.error?.message);
    const big = await S.storage.from(b).upload(name + '.big', Buffer.alloc(max + 1024, 1), { contentType: type }); check(b, 'oversize refused', !!big.error, big.error?.message);
    const bad = await S.storage.from(b).upload(name + '.html', Buffer.from('<script>'), { contentType: 'text/html' }); check(b, 'other type refused', !!bad.error, bad.error?.message);
    const plain = `${g.supa}/storage/v1/object/public/${b}/${name}`; const p = await fetch(plain);
    const isPublic = b === 'avatars' || b === 'logos'; check(b, isPublic ? 'public by design' : 'no unsigned access', isPublic ? p.status === 200 : p.status >= 400, p.status);
    if (!isPublic) { const s = await S.storage.from(b).createSignedUrl(name, 3); const a = await fetch(s.data.signedUrl); await new Promise(z => setTimeout(z, 8000)); const x = await fetch(s.data.signedUrl, { cache: 'no-store' }); check(b, 'signed URL works then expires', a.status === 200 && x.status >= 400, `${a.status} then ${x.status}`); }
  }
  fs.writeFileSync(path.join(L.OUT, 'logs', 'bucket-probe.json'), JSON.stringify(out, null, 1)); console.log(`checks ${out.length}, failed ${out.filter(x => !x.ok).length}`);
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
