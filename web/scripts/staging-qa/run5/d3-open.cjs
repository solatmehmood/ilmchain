// Day 3 follow-up: remove the doubled School A bill (through the app API) and set the three positive feedback notes to Appreciation.
const { L, logins } = require('./common.cjs'); const g = L.guard('d3-open'); const s = L.serviceClient(); const fs = require('fs'), path = require('path');
const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd3-open', m);
(async () => {
  const u = logins(); const b = await L.launch(); const ctx = await L.newContext(b);
  await L.uiLogin(ctx, '/crescent-model/login', u.A_ADMIN1_EMAIL, u.A_ADMIN1_PW);
  const bills = async () => (await s.from('expenses').select('*').eq('title', 'Electricity bill for December').order('created_at')).data;
  const all = await bills(); const mine = all.filter(r => r.vendor === 'LESCO');
  if (mine.length === 2) {
    fs.writeFileSync(path.join(L.OUT, 'd3-removed-bill.json'), JSON.stringify(mine[1], null, 1));
    const r = await L.api(ctx, 'DELETE', `/api/admin/expenses-assets?kind=expense&id=${mine[1].id}`);
    const left = (await bills()).filter(x => x.vendor === 'LESCO'); out(r.status === 200 && left.length === 1, `duplicate bill removed: ${r.status}, LESCO rows left ${left.length}`);
  }
  const fb = await s.from('student_feedback').update({ type: 'Appreciation' }).like('note', 'Participates well in class%').eq('type', 'Needs Improvement').select('id');
  out(!fb.error, `feedback set to Appreciation: ${fb.data?.length}`);
  await b.close();
})();
