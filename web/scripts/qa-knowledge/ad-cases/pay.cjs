// School Admin QA run 2 seed: one realistic school (two campuses) plus a small second school for isolation. LOCAL DB ONLY (sa-lib guard).
// Base (tenant, users, classes, students, fee structures) = service-client inserts. Money + attendance = REAL role APIs through logged-in sessions.
// Usage: APP_URL=http://127.0.0.1:3012 SA_OUT=<dir> node scripts/qa-knowledge/ad-cases/seed.cjs   -> /tmp/qa-launch/seed.json (ids + expected figures for reconcile)
const fs = require('fs'), path = require('path');
const L = require('../sa-lib.cjs'); const { sb } = L;
const { chromium } = require(L.PW);
const must = (r, w) => { if (r.error) throw new Error(w + ': ' + r.error.message); return r.data; };
const pad = n => String(n).padStart(2, '0');
let seed = 20261218; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; const pick = a => a[Math.floor(rnd() * a.length)];
const FIRST_M = ['Ahmed', 'Ali', 'Hamza', 'Usman', 'Bilal', 'Hassan', 'Zain', 'Abdullah', 'Faisal', 'Omar', 'Saad', 'Talha', 'Daniyal', 'Huzaifa', 'Arham', 'Rayyan'];
const FIRST_F = ['Ayesha', 'Fatima', 'Zainab', 'Maryam', 'Hira', 'Sana', 'Areeba', 'Noor', 'Iqra', 'Laiba', 'Amna', 'Eman', 'Mahnoor', 'Hoorain', 'Alina', 'Rida'];
const LAST = ['Khan', 'Malik', 'Butt', 'Sheikh', 'Chaudhry', 'Qureshi', 'Siddiqui', 'Raza', 'Ansari', 'Mirza', 'Bhatti', 'Awan', 'Javed', 'Iqbal', 'Hussain', 'Rana'];
const FATHER = ['Muhammad', 'Tariq', 'Imran', 'Khalid', 'Shahid', 'Nadeem', 'Asif', 'Kamran', 'Rashid', 'Naveed', 'Zahid', 'Aamir'];
const GRADES = ['Class One', 'Class Two', 'Class Three', 'Class Four', 'Class Five', 'Class Six', 'Class Seven', 'Class Eight'];
const FEATURES = { campuses: true, students: true, attendance: true, fees: true, expenses: true, ptm: true, complaints: true, guides: true, online: true, diary: true, testsched: true, testreports: true, exams: true, siblings: true, timetable: true, syllabus: true, assistant: true };
const APP = L.APP, now = new Date();
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(now);
const OUT = L.OUT; fs.mkdirSync(OUT, { recursive: true });

async function login(browser, email) {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(APP + '/qa-citygrammar/login', { waitUntil: 'networkidle', timeout: 90000 });
  for (let i = 0; i < 8; i++) { await page.fill('input[type=email]', email); await page.waitForTimeout(200); if ((await page.inputValue('input[type=email]')) === email) break; }
  await page.fill('input[type=password]', L.TP); await page.keyboard.press('Enter');
  await page.waitForURL(u => !new URL(u).pathname.endsWith('/login'), { timeout: 30000 }); await page.close(); return ctx;
}
const api = async (ctx, method, p, body) => { const r = await ctx.request.fetch(APP + p, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, data: body ? JSON.stringify(body) : undefined }); return { status: r.status(), json: await r.json().catch(() => null) }; };
async function pool(items, n, fn) { let i = 0; const out = []; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }
const isoDay = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(d);

(async () => {
  const sid = must(await sb.from('schools').select('id').eq('slug', 'qa-citygrammar').single(), 'school').id;
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const profs = must(await sb.from('profiles').select('email,campus_id').eq('school_id', sid).eq('role', 'accountant'), 'acct');
  const A = {}; for (const p of profs) A[p.campus_id] = await login(browser, p.email);
  const ch = []; for (let from = 0; ; from += 1000) { const r = must(await sb.from('fee_challans').select('*').eq('school_id', sid).eq('paid_pkr', 0).order('challan_no').range(from, from + 999), 'challans'); ch.push(...r); if (r.length < 1000) break; }
  const rate = { '2026-10': [0.92, 0.04], '2026-11': [0.7, 0.1], '2026-12': [0.35, 0.1] }, jobs = [];
  for (const c of ch) { const tot = c.tuition_pkr + c.activity_pkr + c.computer_pkr + (c.fine_pkr || 0) - (c.discount_amount_pkr || 0); const [f, p] = rate[c.billing_month] || [0, 0]; const x = rnd(); if (x < f) jobs.push({ c, amt: tot }); else if (x < f + p) jobs.push({ c, amt: Math.round(tot * (0.3 + rnd() * 0.4) / 50) * 50 }); }
  let ok = 0; const bad = []; await pool(jobs, 8, async (j) => { const d = j.c.billing_month + '-' + pad(10 + Math.floor(rnd() * 10)); const r = await api(A[j.c.campus_id], 'POST', '/api/accountant/payments', { challan_id: j.c.id, amount_pkr: j.amt, method: pick(['Cash', 'Bank Transfer']), paid_date: d > today ? today : d }); if (r.status < 300) ok++; else bad.push([r.status, JSON.stringify(r.json).slice(0, 120)]); });
  console.log('unpaid challans', ch.length, 'payments ok', ok, 'of', jobs.length, 'failed', bad.length, bad.slice(0, 2));
  await browser.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
