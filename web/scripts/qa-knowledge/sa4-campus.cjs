// Run 4: R3-13 campus delete through the real UI (QA-Test School One only): student campus is blocked, staff-only warns and re-points the admin (never NULL), empty campus deletes, last campus cannot be deleted.
// Writes QA-Test rows (campus, student); removes them at the end. Run under `QA_EXTRA_ONLY=sa4-campus.cjs npm run qa:run -- --no-build` (snapshot + restore). Local DB only.
const { guard } = require('./_guard.cjs'); guard('sa4-campus');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info } = L; const { chromium } = require(L.PW);
(async () => {
  const { data: sch } = await sb.from('schools').select('id,name').eq('name', 'QA-Test School One').single(); const A = sch.id;
  const { data: camps } = await sb.from('campuses').select('id,name,slug').eq('school_id', A); const c1 = camps.find(c => c.slug === 'campus-1') || camps[0];
  const { data: adm } = await sb.from('profiles').select('id,campus_id,email').eq('school_id', A).eq('role', 'admin').limit(1).single();
  const mk = async (name, slug) => (await sb.from('campuses').insert({ school_id: A, name, slug }).select('id').single());
  const cs = await mk('QA-Test Campus Students', 'qa-test-students'); const cf = await mk('QA-Test Campus Staff', 'qa-test-staff'); const ce = await mk('QA-Test Campus Empty', 'qa-test-empty');
  if (cs.error || cf.error || ce.error) { bad('setup', JSON.stringify([cs.error, cf.error, ce.error])); return; }
  let sess = (await sb.from('academic_sessions').select('id').eq('school_id', A).limit(1)).data?.[0]?.id; if (!sess) sess = (await sb.from('academic_sessions').insert({ school_id: A, name: 'QA-Test 2026' }).select('id').single()).data?.id;
  const st = await sb.from('students').insert({ admission_no: 'QA-T-1', school_id: A, campus_id: cs.data.id, session_id: sess, class_name: 'QA', full_name: 'QA-Test Student', guardian_name: 'QA-Test Guardian' }).select('id').single(); info('setup', `student ${st.error ? JSON.stringify(st.error) : 'ok'} session ${sess}`);
  await sb.from('profiles').update({ campus_id: cf.data.id }).eq('id', adm.id);
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true }); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('response', r => r.status() >= 400 && errs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(L.APP, '')));
  try {
    await p.goto(L.APP + '/login', { waitUntil: 'networkidle' }); await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/, { timeout: 30000 });
    const open = async () => { await p.goto(L.APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500); await p.locator('tr:has-text("QA-Test School One")').first().click(); await p.waitForTimeout(800); await p.locator('button:has-text("Campuses")').first().click(); await p.waitForTimeout(1000); };
    const dlg = async () => { const t = (await p.locator('body').innerText()).replace(/\s+/g, ' '); const k = t.indexOf('Delete Campus?'); const y = p.locator('button:has-text("Yes, Delete")').last(); return { text: k < 0 ? '' : t.slice(k, k + 330), btns: [(await y.count()) ? 'Yes, Delete' + ((await y.isDisabled()) ? '[disabled]' : '') : 'none'] }; };
    await open(); info('ui', `campus rows: ${(await p.locator('button[title^="Delete QA-Test Campus"]').count())}`);
    // 1 students
    await p.locator('button[title="Delete QA-Test Campus Students"]').click(); await p.waitForTimeout(1500); let d = await dlg(); info('students', JSON.stringify(d)); await p.screenshot({ path: `${process.env.SA_OUT}/campus-students.png` });
    (/cannot be deleted/i.test(d.text) && d.btns.some(x => /Yes.*\[disabled\]/i.test(x)) ? ok : bad)('students', 'campus with students: blocked with explanation and disabled confirm');
    await p.locator('button:has-text("Close")').filter({ hasText: /^\s*Close\s*$/ }).last().click(); await p.waitForTimeout(600);
    // 2 staff
    await p.locator('button[title="Delete QA-Test Campus Staff"]').click(); await p.waitForTimeout(1500); d = await dlg(); info('staff', JSON.stringify(d)); await p.screenshot({ path: `${process.env.SA_OUT}/campus-staff.png` });
    (/staff/i.test(d.text) ? ok : bad)('staff', 'staff-only campus: confirm warns about staff'); await p.locator('button:has-text("Yes, Delete")').last().click(); await p.waitForTimeout(2000);
    const after = (await sb.from('profiles').select('campus_id').eq('id', adm.id).single()).data; (after.campus_id && after.campus_id !== cf.data.id ? ok : bad)('staff', `admin campus after delete: ${after.campus_id} (not null, not deleted campus)`);
    info('staff', `toasts: ${JSON.stringify(await p.locator('.toast').allInnerTexts())}`);
    // 3 empty
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2500); await p.locator('button:has-text("Campuses")').first().click().catch(() => {}); await p.waitForTimeout(800);
    if (!(await p.locator('button[title="Delete QA-Test Campus Empty"]').count())) await open();
    await p.locator('button[title="Delete QA-Test Campus Empty"]').click(); await p.waitForTimeout(1500); d = await dlg(); info('empty', JSON.stringify(d)); await p.locator('button:has-text("Yes, Delete")').last().click(); await p.waitForTimeout(2000);
    const gone = (await sb.from('campuses').select('id').eq('id', ce.data.id)).data.length === 0; (gone ? ok : bad)('empty', 'empty campus deleted'); info('empty', `toasts: ${JSON.stringify(await p.locator('.toast').allInnerTexts())}`);
    // 4 last campus: remove student campus content then check only-campus control state
    await sb.from('students').delete().eq('id', st.data?.id); await sb.from('campuses').delete().eq('id', cs.data.id);
    await open(); const lastBtn = p.locator('button[title*="at least one campus"]'); info('last', `last-campus delete controls: ${await lastBtn.count()} disabled=${await lastBtn.first().isDisabled().catch(() => 'n/a')}`); (await lastBtn.count() ? ok : bad)('last', 'last campus delete control disabled with reason');
  } catch (e) { bad('harness', e.message.slice(0, 250)); } finally {
    await sb.from('students').delete().eq('school_id', A).eq('admission_no', 'QA-T-1'); await sb.from('campuses').delete().eq('school_id', A).like('slug', 'qa-test-%'); await sb.from('profiles').update({ campus_id: adm.campus_id || c1.id }).eq('id', adm.id);
    info('final', `errors ${JSON.stringify(errs)}`); await b.close();
  }
})();
