// Local, production build on :3012. Temporary school: every page per role, result-card print, video guide, contrast, parent timetable isolation. Removed after.
const fs = require('fs'), path = require('path'); const W = path.resolve(__dirname, '../..');
const env = {}; for (const l of fs.readFileSync(W + '/.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const url = env.NEXT_PUBLIC_SUPABASE_URL; if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('local only');
const app = 'http://127.0.0.1:3012'; const { createClient } = require(W + '/node_modules/@supabase/supabase-js'); const S = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { chromium } = require(require(W + '/scripts/design-qa/roles.cjs').PW);
let failed = 0; const check = (ok, n) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }; const wait = ms => new Promise(z => setTimeout(z, ms));
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const users = [];
(async () => {
  const slug = 'qa-walk-tmp'; let sid;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    sid = must(await S.from('schools').insert({ name: 'QA Walk', slug, status: 'Active', principal_email: 'qa-walk@example.com', monthly_fee_pkr: 1000, enabled_roles: { group: true, teacher: true, accountant: true, parent: true, admin: true } }).select('id').single()).id;
    const ins = async (t, row) => must(await S.from(t).insert(row).select('id').single()).id;
    const campus = await ins('campuses', { school_id: sid, name: 'Main', slug: 'main' }), north = await ins('campuses', { school_id: sid, name: 'North', slug: 'north' });
    const session = await ins('academic_sessions', { school_id: sid, name: '2026-27', term: 'Term 1', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true });
    const person = async (key, role, camp = campus, school = sid) => { const email = `qa-walk-${key}@example.com`, password = 'Tmp-' + Math.random().toString(36).slice(2) + '9!'; const id = must(await S.auth.admin.createUser({ email, password, email_confirm: true })).user.id; users.push(id); must(await S.from('profiles').upsert({ id, role, full_name: 'QA ' + key, email, school_id: school, campus_id: camp, is_active: true })); return { id, email, password }; };
    const who = { superadmin: await person('sa', 'superadmin', null, null), owner: await person('owner', 'group', null), admin: await person('admin', 'admin'), accountant: await person('acct', 'accountant'), teacher: await person('teacher', 'teacher'), parent: await person('parent', 'parent') };
    const mk = async (camp, grade, subject, child, roll, teacher) => {
      const ses2 = session, scope = { school_id: sid, campus_id: camp, session_id: ses2 };
      const cls = await ins('classes_sections', { ...scope, grade, section: 'A', capacity: 30, teacher_id: teacher });
      const cs = await ins('class_subjects', { ...scope, class_id: cls, subject, teacher_id: teacher });
      const per = await ins('timetable_periods', { ...scope, position: roll, start_time: ['08:00', '09:00', '10:00'][roll - 1], end_time: ['08:40', '09:40', '10:40'][roll - 1] });
      for (const day of [1, 2, 3, 4, 5, 6]) await ins('timetable_slots', { ...scope, class_id: cls, day, period_id: per, class_subject_id: cs });
      const st = await ins('students', { ...scope, class_id: cls, class_name: grade + '-A', admission_no: 'QAW-' + roll, full_name: child, roll_no: roll, guardian_name: 'QA Guardian', guardian_phone: '+923001234567' });
      const test = await ins('tests', { ...scope, class_name: grade + '-A', subject, test_date: '2026-12-15', title: subject + ' test', total_marks: 20, status: 'Completed' });
      must(await S.from('test_marks').insert({ test_id: test, student_id: st, school_id: sid, campus_id: camp, obtained: 15 }));
      return st;
    };
    const mine = await mk(campus, 'Class One', 'Mathematics', 'Walk Child', 1, who.teacher.id);
    await mk(campus, 'Class Two', 'Geography', 'Other Class Child', 2, null);
    await mk(north, 'Class Three', 'Chemistry', 'Other Campus Child', 3, null);
    must(await S.from('parent_students').insert({ school_id: sid, parent_id: who.parent.id, student_id: mine }));
    const login = async u => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); await p.goto(`${app}/${u === who.superadmin ? 'login' : slug + '/login'}`, { waitUntil: 'networkidle' }); await p.locator('input[type=email]').fill(u.email); await p.locator('input[type=password]').fill(u.password); await p.locator('form button[type=submit]').first().click(); await wait(6000); return p; };
    const bad = [], pages = {};
    const watch = (p, role) => { p.on('console', (m) => { if (m.type() === 'error') bad.push(role + ' ' + p.url().replace(app, '') + ': ' + m.text().slice(0, 160)); }); p.on('pageerror', (e) => bad.push(role + ' ' + p.url().replace(app, '') + ': ' + e.message.slice(0, 160))); p.on('response', (r) => { if (r.status() >= 500) bad.push(role + ' ' + r.status() + ' ' + r.url().replace(app, '')); }); };
    // Text against the nearest solid background; 4.5:1, or 3:1 for large text.
    const contrast = () => { const rgb = (c) => { const v = (c.match(/[\d.]+/g) || []).map(Number); return c.startsWith('color(srgb') ? v.map((x, i) => (i < 3 ? x * 255 : x)) : v; }; const lum = ([r, g, bl]) => [r, g, bl].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); const out = [];
      for (const el of document.querySelectorAll('body *')) { if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; const r = el.getBoundingClientRect(); if (!r.width || !r.height || el.closest('[aria-hidden=true],[disabled],[aria-disabled=true]')) continue; const cs = getComputedStyle(el); if (cs.visibility !== 'visible' || +cs.opacity < 0.9) continue;
        let n = el, bg = null; while (n) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none') break; const c = rgb(s.backgroundColor); if (c.length === 3 || c[3] > 0.9) { bg = c; break; } if (c.length === 4 && c[3] > 0.02) break; n = n.parentElement; } if (!bg) continue;
        const fg = rgb(cs.color); if (fg.length === 4 && fg[3] < 0.9) continue; const a = lum(fg), c2 = lum(bg), ratio = (Math.max(a, c2) + 0.05) / (Math.min(a, c2) + 0.05); const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && +cs.fontWeight >= 700);
        if (ratio < (big ? 3 : 4.5)) out.push(`${ratio.toFixed(2)} ${cs.color} on rgb(${bg.slice(0, 3)}) ${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${el.textContent.trim().slice(0, 24)}"`); } return out; };
    const routes = JSON.parse(process.env.ROUTES); const low = {};
    for (const role of Object.keys(who)) {
      const p = await login(who[role]); pages[role] = p; watch(p, role); const base = role === 'superadmin' ? 'super-admin' : role; let n = 0, tabs = 0;
      for (const r of ['', ...routes[base]]) {
        await p.goto(`${app}/${base}${r ? '/' + r : ''}`, { waitUntil: 'networkidle' }).catch(() => bad.push(role + ' no load /' + r)); await wait(700); n++;
        const body = await p.locator('body').innerText(); if (/Application error|Something went wrong|could not be found/i.test(body)) bad.push(role + ' error screen /' + r);
        for (const x of await p.evaluate(contrast)) low[x.split(' "')[0]] = x + ' @ ' + role + '/' + r;
        const pills = p.locator('#content .segx button:visible, #content .seg button:visible'); const count = await pills.count();
        for (let i = 0; i < count; i++) { await pills.nth(i).click({ timeout: 3000 }).catch(() => {}); await wait(250); tabs++; }
      }
      console.log(` ${role}: ${n} pages, ${tabs} tabs opened`);
    }
    check(!bad.length, 'no console errors, error screens or server errors' + (bad.length ? ':\n  ' + [...new Set(bad)].slice(0, 20).join('\n  ') : ''));
    const lows = Object.values(low); console.log(`INFO contrast: ${lows.length} colour pairs below the standard` + (lows.length ? ':\n  ' + lows.sort().slice(0, 40).join('\n  ') : ''));

    const pa = pages.parent; const seen = [];
    for (const r of ['/parent/timetable', '/parent/syllabus', '/parent/tests', '/parent']) { await pa.goto(app + r, { waitUntil: 'networkidle' }); await wait(2000); seen.push(await pa.locator('body').innerText()); if (r === '/parent/timetable') await pa.screenshot({ path: process.argv[2] + '/walk-tt.png' }); }
    check(/Mathematics/.test(seen[0]) && !/Geography|Chemistry|09:00|10:00/.test(seen.join(' ')), 'parent sees only the own child class timetable, not another class or campus');

    const ad = pages.admin, csp = []; ad.context().on('page', (pp) => pp.on('console', (m) => { if (/Content Security/i.test(m.text())) csp.push(m.text().slice(0, 160)); }));
    await ad.context().addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints++; }; });
    await ad.goto(app + '/admin/exams', { waitUntil: 'networkidle' }); await wait(2000);
    const [pop] = await Promise.all([ad.context().waitForEvent('page', { timeout: 15000 }), ad.locator('#content button:has-text("Print")').first().click()]);
    await wait(2000); await pop.evaluate(() => { window.__prints = 0; window.print = () => { window.__prints++; }; }); await pop.locator('#rc-print').click(); await wait(500);
    check(await pop.evaluate(() => window.__prints > 0) && /Walk Child/.test(await pop.locator('body').innerText()) && !csp.length, 'result cards open and the Print button works under the content security policy ' + csp.join());

    const sa = pages.superadmin; await sa.goto(app + '/super-admin/guides', { waitUntil: 'networkidle' }); await wait(2000);
    await sa.locator('button:has-text("Add Video Guide")').first().click(); await sa.waitForSelector('#guide-form');
    await sa.locator('#guide-form input[type=file]').setInputFiles(process.argv[2] + '/guide.webm'); await wait(1500); await sa.fill('#guide-form [name=title]', 'QA Walk Guide');
    await sa.locator('button[form=guide-form]').click(); await wait(9000); await sa.screenshot({ path: process.argv[2] + '/walk-upload.png' });
    const guides = async () => must(await S.from('platform_settings').select('value').eq('key', 'video_guides').single()).value;
    const vg = (await guides()).find((g) => g.title === 'QA Walk Guide');
    check(Boolean(vg), 'video guide uploaded' + (vg ? ' for ' + vg.role : ''));
    const viewer = pages.owner; await viewer.goto(app + '/owner/guides', { waitUntil: 'networkidle' }); await wait(2000);
    await viewer.getByText('QA Walk Guide').first().click(); await wait(3000);
    const vid = viewer.locator('video.vp-frame'); const playing = (await vid.count()) ? await vid.evaluate(async (v) => { v.muted = true; await v.play().catch(() => {}); await new Promise((z) => setTimeout(z, 1200)); return v.currentTime; }) : 0;
    check(playing > 0, 'video guide plays for the school owner, at ' + playing.toFixed(1) + ' s');
    await viewer.screenshot({ path: process.argv[2] + '/walk-video.png' });
  } catch (e) { failed++; console.log('CRASH', e.message.split('\n')[0]); } finally {
    await b.close();
    const row = (await S.from('platform_settings').select('value').eq('key', 'video_guides').maybeSingle()).data;
    const mineG = (row?.value || []).filter((g) => g.title === 'QA Walk Guide');
    if (mineG.length) { await S.storage.from('video-guides').remove(mineG.map((g) => g.videoPath).filter(Boolean)); await S.from('platform_settings').update({ value: row.value.filter((g) => g.title !== 'QA Walk Guide') }).eq('key', 'video_guides'); }
    if (sid) for (const t of ['test_marks', 'tests', 'timetable_slots', 'timetable_periods', 'class_subjects', 'parent_students', 'students', 'classes_sections', 'notification_logs']) await S.from(t).delete().eq('school_id', sid);
    for (const id of users) { await S.from('profiles').delete().eq('id', id); await S.auth.admin.deleteUser(id); }
    if (sid) { for (const t of ['academic_sessions', 'campuses']) await S.from(t).delete().eq('school_id', sid); const d = await S.from('schools').delete().eq('id', sid); console.log('cleanup', d.error?.message || 'ok'); }
  }
  console.log(failed ? failed + ' FAILED' : 'ALL PASS');
})();
