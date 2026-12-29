// New layout cases: Staff Directory (SO-STAFF-14/15/16), drawers use pills (no tray), raw ids in drawers, upload icons (SO-UI-03).
const K = require('./lib.cjs'); const { sb, must, ok, eq, state, step, w } = K;
(async () => {
  const sc = state.school; const st = Object.fromEntries(state.staff.map((s) => [s.key, s]));
  const O = await K.open('owner', `/${sc.slug}/login`, sc.owner, sc.ownerPassword); const p = O.p;
  const y = async (sel) => (await p.locator(sel).first().boundingBox()).y;
  await step('SO-STAFF-14', 'One add button in the head, none on campus cards', O, async () => { await O.go('/owner/staff'); eq(await p.locator('#content button', { hasText: /add staff/i }).count(), 1, 'buttons'); });
  await step('SO-STAFF-15', 'Order: head, cards, pills with search and campus, tables', O, async () => { const a = await y('#content h1'), b = await y('#content .stats'), c = await y('#content input[type=search]'), d = await y('#content table'); ok(a < b && b < c && c < d, [a, b, c, d].join()); });
  await step('SO-STAFF-16', 'No Replace on the row; Replace Campus Admin inside Edit opens the drawer', O, async () => { eq(await p.locator('#content tbody button', { hasText: /replace/i }).count(), 0, 'row Replace'); const row = p.locator('#content tbody tr', { hasText: st.admin2.name }); await row.locator('button[aria-label^="Edit"], button[title^="Edit"], button:has-text("Edit")').first().click(); await w(1200); await p.locator('.drawer.open button', { hasText: /replace campus admin/i }).click(); await w(1500); const t = await p.locator('.drawer.open').innerText(); ok(/replace/i.test(t), t.slice(0, 200)); await p.keyboard.press('Escape'); });
  const trays = () => [...document.querySelectorAll('.drawer.open .segx, .drawer.open .seg, .drawer.open .dtabs')].filter((s) => s.getClientRects().length && !s.matches('[data-st]') && !s.closest('.pay-method')).filter((s) => getComputedStyle(s).backgroundColor !== 'rgba(0, 0, 0, 0)').map((s) => s.className);
  const drawers = async (who, U, route, pickers) => { for (const [n, open] of pickers) await step(`UI-04-${who}-${n}`, `Drawer ${n}: pills only, no raw ids`, U, async () => { await U.go(route(n)); await open(U.p); await w(1500); const d = U.p.locator('.drawer.open').first(); ok(await d.count(), 'no drawer'); eq((await U.p.evaluate(trays)).join(), '', 'tray tabs'); const t = await d.innerText(); ok(!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i.test(t), 'raw id: ' + t.slice(0, 160)); await U.p.screenshot({ path: `${K.OUT}/drawer-${who}-${n}.png` }); await U.p.keyboard.press('Escape'); }); };
  const first = (p) => p.locator('#content tbody tr').first().click();
  await drawers('owner', O, () => '/owner/staff', [['staff', (p) => p.locator('#content button', { hasText: /add staff/i }).click()]]);
  const A = await K.open('admin1', `/${sc.slug}/login`, st.admin1.email, st.admin1.password);
  await drawers('admin', A, (n) => ({ student: '/admin/students', exam: '/admin/test-schedule', add: '/admin/students' })[n], [['student', first], ['add', (p) => p.locator('#content button', { hasText: /add student/i }).click()]]);
  const C = await K.open('accountant', `/${sc.slug}/login`, st.acct1.email, st.acct1.password);
  await drawers('accountant', C, (n) => ({ sheet: '/accountant/challans', receipt: '/accountant/collections', salary: '/accountant/payroll' })[n], [['sheet', first], ['receipt', (p) => p.locator('#content tbody .btn-link').first().click()], ['salary', async (p) => { await p.locator('#content .pg-tabs button', { hasText: /salary structure/i }).click(); await w(800); await p.locator('#content tbody tr button').first().click(); }]]);
  const T = await K.open('teacher', `/${sc.slug}/login`, st.t1.email, st.t1.password);
  await drawers('teacher', T, (n) => ({ diary: '/teacher/diary', online: '/teacher/online' })[n], [['diary', (p) => p.locator('#content button', { hasText: /post diary/i }).first().click()], ['online', (p) => p.locator('#content button', { hasText: /schedule online/i }).first().click()]]);
  await K.done();
})().catch((e) => { console.log('STOP', e.message.split('\n')[0]); process.exit(1); });
