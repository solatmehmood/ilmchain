// Every Accountant drawer: opens with rows present, no sideways scroll at 1440 and 375, screenshot for review. Run after seed + api.
const path = require('path');
const { state, session, go, suite, eq, ok, w, L, sb, must } = require('./lib.cjs');
const S = state(); const T = suite('acc-drawers');
(async () => {
  const { p, log } = await session(S.users.acct.email); p.setDefaultTimeout(12000);
  const btn = (n, scope = '#content') => p.locator(`${scope} button:has-text("${n}")`).first();
  const row = (t) => p.locator(`#content tbody tr:has-text("${t}")`).first();
  const open = async (r) => { await go(p, r); await w(1500); };
  const sheet = async () => { await open('/accountant/challans'); await row('Class One-A').click(); await w(900); };
  const voucher = async () => { await sheet(); await row('Student 1').locator('.btn-link').click(); };
  const rules = async (tab) => { await open('/accountant/challans'); await btn('Fee rules').click(); await w(700); await btn(tab).click(); await w(500); };
  const pr = async (tab) => { await open('/accountant/payroll'); if (tab) { await p.locator(`#content .pg-tabs button:has-text("${tab}")`).click(); await w(900); } };
  const D = [
    ['01', 'Voucher', voucher], ['02', 'Customize voucher', async () => { await sheet(); await row('Student 3').locator('.btn-link').click(); await w(900); await btn('Customize Voucher', 'body').click(); }],
    ['03', 'Generate (class)', async () => { await sheet(); await btn('Generate').click(); }], ['04', 'Edit fee', async () => { await sheet(); await btn('Edit fee').click(); }], ['05', 'Bulk vouchers', async () => { await sheet(); await btn('Bulk vouchers').click(); }],
    ['06', 'Late fine and discounts', async () => { await rules('Discounts'); await btn('Edit').click(); }], ['07', 'Activity charge', async () => { await rules('Activity'); await btn('Add').click(); }],
    ['08', 'Record Payment', async () => { await open('/accountant/collections'); await btn('Record Payment').click(); }], ['09', 'Receipt', async () => { await open('/accountant/collections'); await p.locator('#content tbody .btn-link').first().click(); }],
    ['10', 'Collect from Defaulters', async () => { await open('/accountant/defaulters'); await p.locator('#content tbody button:has-text("Collect")').first().click(); }],
    ['11', 'Salary structure', async () => { await pr('Salary structure'); await p.locator('#content tbody button:has-text("Edit Salary")').first().click(); }],
    ['12', 'Pay salary', async () => { await pr(); await p.locator('#content tbody button:text-is("Pay")').first().click(); }], ['13', 'Generate Payroll', async () => { await pr(); await btn('Generate Payroll').click(); }],
    ['14', 'Payslip', async () => { await pr(); await p.locator('#content tbody [title="View / print payslip"]').first().click(); }],
  ];
  const wide = () => p.evaluate(() => [...document.querySelectorAll('.drawer .d-body, .drawer .d-body *')].filter((e) => !e.closest('.tbl-wrap, table') && e.clientWidth && e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX)).map((e) => e.className).slice(0, 3));
  // Generate shows only while a student has no voucher for the month: set one unpaid voucher aside for case 03, then put it back.
  const setAside = async () => { const r = must(await sb.from('fee_challans').select('*').eq('student_id', S.students['ACC-4']).eq('billing_month', '2026-12').eq('paid_pkr', 0), 'voucher'); if (r.length) must(await sb.from('fee_challans').delete().eq('id', r[0].id), 'set aside'); return r[0]; };
  for (const [n, name, go_] of D.filter((d) => !process.env.ONLY || process.env.ONLY === 'DRW-' + d[0])) {
    const aside = n === '03' ? await setAside() : null;
    try { await T.t('MORE-DRW-' + n, 'Regression', `${name} drawer at 1440 and 375`, 'opens; no sideways scroll', async () => {
    for (const [vw, vh] of [[1440, 900], [375, 800]]) {
      await p.setViewportSize({ width: 1440, height: 900 }); await p.reload(); await w(800); await go_(); await p.locator('.drawer .d-body').last().waitFor(); await w(900);
      await p.setViewportSize({ width: vw, height: vh }); await w(700); await p.screenshot({ path: path.join(L.OUT, `drw-${n}-${vw}.png`) });
      eq((await wide()).join(), '', `${vw} scroll`);
    }
  });
    } finally { if (aside) must(await sb.from('fee_challans').insert(aside), 'put back'); }
  }
  await T.t('MORE-DRW-NET', 'Regression', 'Console during the drawer run', 'no errors', async () => { const c = log.console.filter((x) => !/ERR_NETWORK_CHANGED/.test(x)); ok(!c.length, c[0]); });
  await T.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
