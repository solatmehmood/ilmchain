// On green-valley (adds data): hostile uploads, stored script injection seen by every role, notice bells and cross-school.
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('untested-sec'); const S = L.serviceClient();
const slug = 'green-valley', wait = ms => new Promise(z => setTimeout(z, ms));
const P = n => `QA-XSS-${n} <img src=x onerror="window.__xss=1">`;
const ok = (c, n, t) => L.log(c ? 'PASS' : 'FAIL', n, t);
(async () => {
  const b = await L.launch(); const c = {};
  for (const [k, tag] of [['owner', 'D_OWNER'], ['admin', 'D_ADMIN1'], ['accountant', 'D_ACCT1'], ['teacher', 'D1_T1'], ['parent', 'D1_P1']]) c[k] = await U.session(b, slug, tag);
  const up = async (role, bucket, name, mimeType, buffer) => { const r = await c[role].request.post(g.app + '/api/storage/upload', { multipart: { bucket, file: { name, mimeType, buffer } }, timeout: 60000 }); return { s: r.status(), t: (await r.text()).slice(0, 120) }; };
  const html = Buffer.from('<html><script>alert(1)</script></html>'), png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  for (const [n, role, bucket, mime, buf, want] of process.env.SKIP_UP ? [] : [['html as png', 'admin', 'logos', 'image/png', html, 400], ['svg', 'admin', 'logos', 'image/svg+xml', Buffer.from('<svg onload="x()"/>'), 400], ['html type', 'accountant', 'receipts', 'text/html', html, 400],
    ['html as pdf', 'accountant', 'receipts', 'application/pdf', html, 400], ['too large', 'admin', 'logos', 'image/png', Buffer.concat([png, Buffer.alloc(400 * 1024)]), 400], ['teacher to receipts', 'teacher', 'receipts', 'image/png', png, 403], ['parent to logos', 'parent', 'logos', 'image/png', png, 403], ['unknown bucket', 'admin', 'video-guides', 'image/png', png, 400]]) {
    const r = await up(role, bucket, 'f.png', mime, buf); ok(r.s === want, 'upload', `${n}: ${r.s} ${r.t}`);
  }
  let r;

  const school = (await S.from('schools').select('id').eq('slug', slug).single()).data.id;
  const kid = (await S.from('students').select('id,class_name').eq('school_id', school).eq('full_name', 'Ahmad Khan').single()).data;
  const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  r = await L.api(c.owner, 'POST', '/api/executive/notices', { title: P('NOTICE'), summary: P('SUMMARY'), audience: 'Parents & Staff', event_date: today }); ok(r.status < 300, 'notice', `owner posts: ${r.status} ${r.json?.error || ''}`);
  r = await L.api(c.teacher, 'POST', '/api/teacher/diary', { class_name: kid.class_name, subject: 'English', title: P('DIARY'), instructions: P('DBODY'), entry_type: 'Homework', due_date: today }); ok(r.status < 300, 'xss-write', `diary: ${r.status} ${r.json?.error || ''}`);
  r = await L.api(c.parent, 'POST', '/api/parent/feedback', { type: 'Complaint', category: 'Academic', subject: P('COMPLAINT'), detail: P('CBODY') }); ok(r.status < 300, 'xss-write', `complaint: ${r.status} ${r.json?.error || ''}`);
  await wait(9000);
  for (const [k, pages] of Object.entries({ owner: ['/owner', '/owner/notices', '/owner/complaints', '/owner/issues'], admin: ['/admin', '/admin/complaints', '/admin/setup'], teacher: ['/teacher', '/teacher/diary'], parent: ['/parent', '/parent/diary', '/parent/complaints'], accountant: ['/accountant'] })) {
    const p = await c[k].newPage(); let dialog = 0; p.on('dialog', d => { dialog++; d.dismiss(); });
    const seen = new Set(); let ran = false;
    for (const u of pages) {
      await p.goto(g.app + u, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await wait(3000);
      const bell = p.locator('#topbar [aria-label*="otification" i], header button[aria-label*="otification" i], #bell-btn').first(); if (await bell.count()) await bell.click().catch(() => {}); await wait(800);
      const x = await p.evaluate(() => ({ run: !!window.__xss || !!document.querySelector('img[src="x"]'), text: document.body.innerText })); ran = ran || x.run; for (const m of x.text.match(/QA-XSS-[A-Z]+/g) || []) seen.add(m);
    }
    ok(!ran && !dialog, 'xss', `${k}: payload text seen ${[...seen].join(',') || 'none'}; script ran or element created: ${ran}`); await p.close();
  }
  const other = await U.session(b, 'crescent-model', 'A_ADMIN1'); const o = await L.api(other, 'GET', '/api/executive/notices'); ok(!JSON.stringify(o.json).includes('QA-XSS'), 'notice-scope', `other school does not see it: ${o.status}`);
  await b.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
