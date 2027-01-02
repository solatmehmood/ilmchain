// Billing status by due date on one small school (GRID: riverside-academy, C_* logins): on time, overdue, signed out, Super Admin lock. Restores the row.
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('billing-state'); const S = L.serviceClient();
const day = n => new Date(Date.now() + 5 * 3600e3 + n * 86400e3).toISOString().slice(0, 10); // Pakistan date
const slug = 'riverside-academy';
(async () => {
  const b = await L.launch(); const roles = [['owner', 'C_OWNER', '/api/executive/overview'], ['admin', 'C_ADMIN1', '/api/admin/students'], ['accountant', 'C_ACCT1', '/api/accountant/challans'], ['teacher', 'C1_T1', '/api/teacher/attendance'], ['parent', 'C1_P1', '/api/parent/children']];
  const was = (await S.from('schools').select('status,next_invoice_date,trial_ends_at').eq('slug', slug).single()).data;
  L.log('INFO', 'billing', `before ${JSON.stringify(was)}`);
  const ctx = {}; for (const [r, k] of roles) { try { ctx[r] = await U.session(b, slug, k); } catch (e) { L.log('FAIL', 'billing', `${r} sign-in: ${e.message.split('\n')[0]}`); } }
  const set = async row => { const { error } = await S.from('schools').update(row).eq('slug', slug); if (error) throw new Error(error.message); await new Promise(z => setTimeout(z, 20000)); };
  const look = async (label, want) => {
    for (const [r, , url] of roles) {
      if (!ctx[r]) continue; const a = await L.api(ctx[r], 'GET', url);
      const p = await ctx[r].newPage(); await p.goto(L.guard('p').app + '/' + r.replace(/^owner$/, 'owner'), { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await p.waitForTimeout(3000);
      const path = new URL(p.url()).pathname, text = await p.locator('body').innerText(); const banner = (text.match(/[^\n]*(Payment overdue|payment is due|will be signed out)[^\n]*/i) || [''])[0].slice(0, 120); await p.close();
      const inside = !path.endsWith('/login'); const ok = want === 'out' ? [401, 403].includes(a.status) && !inside : a.status === 200 && inside && (want === 'overdue' ? !!banner : !banner);
      L.log(ok ? 'PASS' : 'FAIL', 'billing', `${label} ${r}: api ${a.status}, page ${path}, banner "${banner}"`);
    }
  };
  try {
    await set({ status: 'Active', next_invoice_date: day(0) }); await look('due today', 'in');
    await set({ next_invoice_date: day(-1) }); await look('1 day late', 'overdue');
    await set({ next_invoice_date: day(-5) }); await look('5 days late', 'overdue');
    await set({ next_invoice_date: day(-6) }); await look('6 days late', 'out');
    await set({ next_invoice_date: was.next_invoice_date, status: 'Locked' }); await look('locked by Super Admin', 'out');
  } finally {
    await S.from('schools').update(was).eq('slug', slug);
    L.log('INFO', 'billing', `restored ${JSON.stringify((await S.from('schools').select('status,next_invoice_date,trial_ends_at').eq('slug', slug).single()).data)}`);
    await b.close();
  }
})().catch(e => { console.error(e.message.split('\n')[0]); process.exit(1); });
