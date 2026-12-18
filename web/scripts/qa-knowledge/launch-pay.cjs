// Phase 2 of launch-seed: record payments through the real accountant API (extra_charges is a JSON array). LOCAL DB only.
const fs = require('fs'); const L = require('./sa-lib.cjs'); const { sb } = L; const { chromium } = require(L.PW);
const S = JSON.parse(fs.readFileSync('/tmp/qa-launch/seed.json', 'utf8')); const APP = L.APP;
let seed = 777; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; const pick = a => a[Math.floor(rnd() * a.length)];
const iso = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(d);
async function login(b, email) { const c = await b.newContext(), p = await c.newPage(); await p.goto(APP + '/qa-alnoor/login', { waitUntil: 'networkidle' });
  for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(200); if ((await p.inputValue('input[type=email]')) === email) break; }
  await p.fill('input[type=password]', L.TP); await p.keyboard.press('Enter'); await p.waitForURL(u => !new URL(u).pathname.endsWith('/login'), { timeout: 30000 }); await p.close(); return c; }
const api = async (c, body) => { const r = await c.request.fetch(APP + '/api/accountant/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, data: JSON.stringify(body) }); return { status: r.status(), json: await r.json().catch(() => null) }; };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const A = [await login(b, S.U.acct1.email), await login(b, S.U.acct2.email)];
  const ch = []; for (let f = 0; ; f += 1000) { const r = (await sb.from('fee_challans').select('id,campus_id,billing_month,tuition_pkr,activity_pkr,computer_pkr,extra_charges,fine_pkr,discount_amount_pkr,paid_pkr').eq('school_id', S.school).range(f, f + 999)).data; ch.push(...r); if (r.length < 1000) break; }
  const sumX = x => Array.isArray(x) ? x.reduce((a, e) => a + Number(e.amount ?? e.amount_pkr ?? 0), 0) : 0;
  const rate = { '2026-10': [0.9, 0.05], '2026-11': [0.8, 0.1], '2026-12': [0.5, 0.1] }, METH = ['Cash', 'Bank Transfer', 'Online (1Link)', 'Cash', 'Cash'], jobs = [];
  for (const c of ch) { const tot0 = c.tuition_pkr + c.activity_pkr + c.computer_pkr + sumX(c.extra_charges) + c.fine_pkr - c.discount_amount_pkr; const tot = tot0 - c.paid_pkr; if (tot <= 0) continue; const [f, p] = rate[c.billing_month]; const x = rnd();
    if (x < f) jobs.push({ c, amt: tot }); else if (x < f + p) jobs.push({ c, amt: Math.round(tot * (0.3 + rnd() * 0.4) / 50) * 50 }); }
  let ok = 0, c409 = 0; const bad = []; let i = 0; const today = iso(new Date());
  await Promise.all(Array.from({ length: 8 }, async () => { while (i < jobs.length) { const j = jobs[i++]; const d = new Date(j.c.billing_month + '-10T12:00:00Z'); d.setUTCDate(d.getUTCDate() + Math.floor(rnd() * 10)); const pd = iso(d) > today ? today : iso(d);
    const r = await api(A[S.CAMP.indexOf(j.c.campus_id)], { challan_id: j.c.id, amount_pkr: j.amt, method: pick(METH), paid_date: pd }); if (r.status === 409) c409++; if (r.status < 300) ok++; else bad.push([r.status, JSON.stringify(r.json).slice(0, 120)]); } }));
  console.log('409 receipt collisions', c409); console.log('payments ok', ok, 'of', jobs.length, 'bad', bad.length, bad.slice(0, 3)); await b.close();
})();
