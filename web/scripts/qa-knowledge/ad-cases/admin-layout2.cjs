// School Admin Syllabus and Promotion layout. LOCAL DB ONLY. Env: QA_SLUG + QA_PREFIX of a freshly seeded school.
const K = require('./lib.cjs'); const S = K.suite('admin-layout2');
const P = process.env.QA_PREFIX || 'qa-cg';
(async () => {
  const { p } = await K.session(`${P}-admin1@ilmchain.test`);
  const text = async () => (await p.locator('#content').innerText()).replace(/\s+/g, ' ');
  const top = async (sel) => (await p.locator(sel).first().boundingBox()).y;
  await S.t('TC-SYL-LAY-01', 'Regression', 'School Admin Syllabus: switch class', 'No term tabs; order: cards, class dropdown, subject list', async () => {
    await K.go(p, '/admin/syllabus'); await K.w(2500);
    K.ok(!/Term [123]/.test(await text()), 'term tabs shown');
    K.ok(await top('#content .sy-stats') < await top('#content .pg-filters') && await top('#content .pg-filters') < await top('#content .sy-acc'), 'wrong order');
    const box = p.locator('#content .pg-filters input[aria-label="Class"]').first(); const before = await box.inputValue();
    await box.click(); await K.w(500); await p.locator('.ss-list:visible .ss-opt-lbl').nth(1).click(); await K.w(1200);
    K.ok((await box.inputValue()) !== before, 'class not switched');
    await p.screenshot({ path: `${K.OUT}/shots/syl-lay.png`, fullPage: true });
  });
  await S.t('TC-PRM-LAY-01', 'Regression', 'Admin Promotion: open a class, pills, search, Reset, select all, bulk decision, Save Draft', 'Counts and selection follow filters; bulk bar only with a selection; draft saved', async () => {
    await K.go(p, '/admin/promotion'); await p.locator('#content tbody tr').first().waitFor({ timeout: 40000 });
    await p.locator('#content tbody tr').first().getByRole('button', { name: 'Review Students' }).click(); await K.w(900);
    const rows = () => p.locator('#content tbody tr').count();
    const pills = p.locator('#content .segx [role=tab]'); const total = await rows();
    for (let i = 0; i < await pills.count(); i++) { const n = +(await pills.nth(i).innerText()).match(/\((\d+)\)/)[1]; await pills.nth(i).click(); await K.w(500); if (n) K.eq(await rows(), n, 'pill ' + i); else K.eq(await p.locator('#content tbody tr').count(), 0, 'empty pill ' + i); }
    await pills.first().click(); await K.w(400);
    const bar = p.locator('#content .promo-bulk'); K.eq(await bar.count(), 0, 'bulk bar without selection');
    const name = await p.locator('#content tbody tr input[aria-label^="Select "]').first().getAttribute('aria-label');
    await p.fill('input[aria-label="Search student"]', name.replace('Select ', '')); await K.w(700); const found = await rows(); K.ok(found && found < total, `search shows ${found} of ${total}`);
    const all = p.locator('#content input[aria-label^="Select all"]'); await all.evaluate((e) => e.click()); await K.w(400);
    K.ok((await bar.innerText()).includes(`${found} selected`), 'selection does not follow search: ' + await bar.innerText());
    await p.getByRole('button', { name: 'Reset' }).click(); await K.w(600); K.eq(await rows(), total, 'after Reset');
    if (!(await bar.count())) { await all.evaluate((e) => e.click()); await K.w(400); }
    else if (!(await all.isChecked())) { await all.evaluate((e) => e.click()); await K.w(400); }
    K.ok((await bar.innerText()).includes(`${total} selected`), 'select all: ' + await bar.innerText());
    await bar.getByRole('button', { name: 'Promote' }).click(); await K.w(700);
    await p.screenshot({ path: `${K.OUT}/shots/prm-lay.png`, fullPage: true });
    const toast = p.getByText('Draft saved').first().waitFor({ timeout: 40000 }).then(() => true, () => false); const saved = p.waitForResponse((r) => r.url().includes('/api/promotion') && r.request().method() === 'POST', { timeout: 30000 });
    await p.getByRole('button', { name: 'Save Draft' }).click(); K.ok((await saved).ok(), 'save refused'); 
    K.ok(await toast, 'no confirmation: ' + (await p.locator('body').innerText()).slice(-300));
    return `${total} students`;
  });
  await S.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
