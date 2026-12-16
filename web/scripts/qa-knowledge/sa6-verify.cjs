// Independent verify of Super Admin fix round 4 (R4-01..R4-09) + ripple. WRITES to the local DB: run only under qa:run's snapshot/restore:
//   QA_EXTRA_ONLY=sa6-verify.cjs ROLE=superadmin npm run qa:run
// Throwaway @ilmchain.test users only. No mail path: Add School POST is intercepted, the change-password POST is intercepted.
const { guard } = require('./_guard.cjs'); guard('sa6-verify');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info, chk } = L; const { chromium } = require(L.PW);
const fs = require('fs'); const SH = L.OUT + '/../r5'; fs.mkdirSync(SH, { recursive: true }); fs.mkdirSync(L.OUT, { recursive: true });
const mk = [];
async function mkUser(role, school, campus, forced) {
  const email = `qa-test-r6-${role}${forced ? '-forced' : ''}@ilmchain.test`;
  const { data, error } = await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: 'QA-Test ' + role, role } }); if (error) throw new Error(error.message);
  mk.push(data.user.id);
  const r = await sb.from('profiles').upsert({ id: data.user.id, school_id: school, campus_id: campus, role, full_name: 'QA-Test ' + role, email, title: role, must_change_password: forced, is_active: true }); if (r.error) throw new Error(role + ': ' + r.error.message);
  return { email, id: data.user.id, role };
}
const HOME = { superadmin: '/super-admin', group: '/executive', admin: '/admin', accountant: '/accountant', teacher: '/teacher', parent: '/parent' };
const INNER = { superadmin: '/super-admin/schools', group: '/executive/staff', admin: '/admin/students', accountant: '/accountant/payroll', teacher: '/teacher/students', parent: '/parent/tests' };
const api = (p, method, path, body) => p.evaluate(async ([m, u, x]) => { const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json' }, body: x }); return `${r.status} ${(await r.text()).slice(0, 200)}`; }, [method, path, body === null ? 'not json' : JSON.stringify(body)]);
const toasts = p => p.evaluate(() => [...document.querySelectorAll('.toast')].map(e => e.innerText.trim().replace(/\s+/g, ' ')));
const step = async (name, f) => { try { await f(); } catch (e) { bad(name, 'HARNESS ' + String(e.message).split('\n').slice(0, 4).join(' | ')); } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const session = async (loginPath, email, vp = { width: 1440, height: 900 }) => {
    const c = await b.newContext({ viewport: vp }); const p = await c.newPage(); const errs = [], http = [], seen = [];
    p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160))); p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 160)));
    p.on('response', r => { const x = r.url().replace(L.APP, ''); if (x.startsWith('/api/')) seen.push(`${r.status()} ${x}`); if (r.status() >= 400) http.push(`${r.status()} ${r.request().method()} ${x}`); });
    await p.goto(L.APP + loginPath, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === email) break; }
    await p.fill('input[type=password]', L.TP); await p.keyboard.press('Enter');
    await p.waitForURL(u => !/login/.test(u.pathname), { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(4500);
    return { c, p, errs, http, seen };
  };
  const go = async (p, path, wait = 2300) => { await p.goto(L.APP + path, { waitUntil: 'networkidle' }); await p.waitForTimeout(wait); };
  try {
    const { data: schools } = await sb.from('schools').select('id,slug,status,campuses(id)').is('deleted_at', null);
    const S = schools.find(s => s.status === 'Active' && s.campuses.length) || schools.find(s => s.campuses.length);
    const campus = S.campuses[0].id, login = `/${S.slug}/login`;
    await sb.from('schools').update({ status: 'Active', enabled_roles: null }).eq('id', S.id);
    const U = {};
    // ---- R4-01: forced admin + group; forced accountant/teacher/parent observed for the developer's claim ----
    for (const role of ['admin', 'group', 'accountant', 'teacher', 'parent']) await step('R4-01 ' + role, async () => {
      const u = U[role] = await mkUser(role, S.id, role === 'group' ? null : campus, true);
      const s = await session(login, u.email);
      const sum = `url=${s.p.url().replace(L.APP, '')} http>=400 x${s.http.length} ${JSON.stringify(s.http)} console x${s.errs.length}`;
      const owned = role === 'admin' || role === 'group';
      if (owned) chk(/forcePasswordChange=1/.test(s.p.url()) && !s.http.length && !s.errs.length, 'R4-01', `${role} forced sign-in clean: ${sum}`, `${role} forced sign-in: ${sum} ${JSON.stringify(s.errs)}`);
      else info('CLAIM', `${role} forced sign-in: ${sum}`);
      s.http.length = 0; s.errs.length = 0;
      await s.p.reload({ waitUntil: 'networkidle' }); await s.p.waitForTimeout(4000);
      if (owned) chk(!s.http.length && !s.errs.length, 'R4-01', `${role} forced hard reload clean`, `${role} forced reload: http=${JSON.stringify(s.http)} console=${JSON.stringify(s.errs)}`);
      else info('CLAIM', `${role} forced reload: http>=400 x${s.http.length} ${JSON.stringify(s.http)} console x${s.errs.length}`);
      if (owned) {
        await s.p.screenshot({ path: `${SH}/r01-${role}-forced.png` });
        // in-app transition: fill the card, intercept the POST (no real password change), clear the flag server-side
        await s.p.route('**/api/auth/password', async route => { await sb.from('profiles').update({ must_change_password: false }).eq('id', u.id); await s.c.clearCookies({ name: 'ilm_mw_v' }); await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
        const pw = s.p.locator('#content input[type=password]'), n = await pw.count();
        info('R4-01', `${role} change-password card inputs: ${n}`);
        for (let i = 0; i < n; i++) await pw.nth(i).fill(n >= 3 && i === 0 ? L.TP : 'QaTest!Pass2026y');
        s.seen.length = 0;
        await s.p.locator('#content button:has-text("Password")').last().click(); await s.p.waitForTimeout(8000);
        info('R4-01', `${role} after in-app change, no manual reload: url=${s.p.url().replace(L.APP, '')} api=${JSON.stringify(s.seen)}`);
        s.seen.length = 0; s.http.length = 0; s.errs.length = 0;
        await go(s.p, HOME[role], 6000);
        const re = role === 'admin' ? /^200 \/api\/admin\/students/ : /^200 \/api\/executive\/staff/;
        chk(s.seen.some(x => re.test(x)) && s.seen.some(x => /^200 \/api\/ui-state/.test(x)) && !s.http.length, 'R4-01', `${role} non-forced: data + ui-state load 200, 0 errors (${s.seen.length} api calls)`, `${role} non-forced: api=${JSON.stringify(s.seen)} http=${JSON.stringify(s.http)} console=${JSON.stringify(s.errs)}`);
      } else await sb.from('profiles').update({ must_change_password: false }).eq('id', u.id);
      await s.c.close();
    });
    // ---- R4-07 anonymous ----
    await step('R4-07 anon', async () => {
      const c = await b.newContext(); const p = await c.newPage(); await p.goto(L.APP + '/login');
      for (const [n, body] of [['not json', null], ['empty', {}], ['wrong types', { newPassword: 5, currentPassword: [] }], ['short', { newPassword: 'x' }], ['oversize', { newPassword: 'a1'.repeat(5000) }]]) {
        const r = await api(p, 'POST', '/api/auth/password', body);
        chk(r.startsWith('401'), 'R4-07', `anonymous ${n}: ${r}`, `anonymous ${n}: ${r}`);
      }
      const r = await api(p, 'PATCH', '/api/auth/me', { phone: 'abc' });
      chk(r.startsWith('401'), 'R4-03', `anonymous PATCH me: ${r}`, `anonymous PATCH me: ${r}`);
      await c.close();
    });
    U.superadmin = await mkUser('superadmin', null, null, false);
    // ---- Super Admin items ----
    await step('SA', async () => {
      const s = await session('/login', U.superadmin.email); const p = s.p;
      for (const [n, body] of [['not json', null], ['empty', {}], ['short', { newPassword: 'x' }], ['letters only', { newPassword: 'abcdefghij' }]]) {
        const r = await api(p, 'POST', '/api/auth/password', body);
        chk(r.startsWith('400'), 'R4-07', `signed-in ${n}: ${r}`, `signed-in ${n}: ${r}`);
      }
      // R4-02 UI add + edit
      await step('R4-02', async () => {
        await go(p, '/super-admin/guides');
        await p.locator('#content button:has-text("Add Video Guide")').first().click(); await p.waitForTimeout(900);
        let d = p.locator('.drawer.open');
        await d.locator('input[type=text], input:not([type])').first().fill('QA-Test r6 guide');
        const dur = d.locator('input[placeholder*=":"]').first(); if (await dur.count()) await dur.fill('1:30');
        await d.locator('textarea').first().fill('QA-Test summary');
        const url = d.locator('input[placeholder*="youtu"]');
        const posts = []; p.on('request', q => ['POST', 'PATCH'].includes(q.method()) && q.url().includes('/guides') && posts.push(q.method()));
        for (const v of ['http://example.com/v', 'HTTP://example.com/v', 'ftp://example.com/v', 'javascript:alert(1)', 'www.youtube.com/watch?v=x']) {
          await url.fill(v); await d.locator('.btn-primary').last().click(); await p.waitForTimeout(700);
          chk((await d.innerText()).includes('must start with https://') && !posts.length, 'R4-02', `UI add ${v}: inline error, no request`, `UI add ${v}: requests=${posts} text=${(await d.innerText()).replace(/\s+/g, ' ').slice(-250)}`);
          if (v === 'http://example.com/v') await p.screenshot({ path: `${SH}/r02-http-error.png` });
        }
        await url.fill('https://youtu.be/dQw4w9WgXcQ'); await d.locator('.btn-primary').last().click(); await p.waitForTimeout(3000);
        const { data: rows } = await sb.from('platform_settings').select('*');
        chk(posts.length === 1 && !(await p.locator('.drawer.open').count()), 'R4-02', `UI add https: saved, drawer closed, toasts ${JSON.stringify(await toasts(p))}`, `UI add https: requests=${posts} drawers=${await p.locator('.drawer.open').count()}`);
        const id = 'vg-qa-test-r6';
        let r = await api(p, 'POST', '/api/super-admin/guides', { guide: { id, role: 'admin', title: 'QA-Test r6 api', summary: 'QA-Test', duration: '1:00', videoUrl: 'https://youtu.be/abc123' } });
        chk(r.startsWith('201'), 'R4-02', `API POST https: ${r}`, `API POST https: ${r}`);
        for (const [v, code] of [['http://example.com/v', '400'], ['HTTP://x.com/v', '400'], ['https://vimeo.com/12345', '200']]) {
          r = await api(p, 'PATCH', '/api/super-admin/guides', { id, guide: { videoUrl: v } });
          chk(r.startsWith(code), 'R4-02', `API PATCH ${v}: ${r}`, `API PATCH ${v} expected ${code}: ${r}`);
        }
      });
      // R4-03
      await step('R4-03', async () => {
        await go(p, '/super-admin/settings');
        const ph = p.locator('#sg-prof-phone'), save = p.locator('#content button:has-text("Save Changes")');
        const stored = async () => (await sb.from('profiles').select('phone').eq('id', U.superadmin.id).single()).data.phone;
        for (const v of ['abc', '123456', '+92 300 abc 4567', '-------', '0300.1234567']) {
          const before = await stored();
          await ph.fill(v); await save.click(); await p.waitForTimeout(900);
          const t = await p.locator('#content').innerText(), ts = await toasts(p);
          chk(t.includes('Enter a valid phone number') && !ts.length && (await stored()) === before, 'R4-03', `UI "${v}": inline error, no toast, DB unchanged`, `UI "${v}": error=${t.includes('Enter a valid phone number')} toasts=${JSON.stringify(ts)} stored=${await stored()}`);
          if (v === 'abc') await p.screenshot({ path: `${SH}/r03-phone-error.png` });
        }
        for (const v of ['abc', '123456', '1'.repeat(21), '<b>1234567</b>']) {
          const r = await api(p, 'PATCH', '/api/auth/me', { phone: v });
          chk(r.startsWith('400'), 'R4-03', `API phone ${JSON.stringify(v)}: ${r}`, `API phone ${JSON.stringify(v)} expected 400: ${r}`);
        }
        for (const v of ['+92 (300) 123-4567', '1234567', '12345678901234567890', '']) {
          await ph.fill(v); await save.click(); await p.waitForTimeout(2500);
          const ts = await toasts(p);
          await go(p, '/super-admin/settings');
          const shown = await ph.inputValue(), db = (await stored()) || '';
          chk(shown === v && db === v && ts.length === 1, 'R4-03', `UI ${JSON.stringify(v)} saved, shown after reload, 1 toast`, `UI ${JSON.stringify(v)}: db=${JSON.stringify(db)} shown=${JSON.stringify(shown)} toasts=${JSON.stringify(ts)}`);
        }
      });
      // R4-04
      await step('R4-04', async () => {
        for (const w of [360, 375, 640, 641, 768, 1440]) {
          await p.setViewportSize({ width: w, height: 812 }); await go(p, '/super-admin/settings', 1500);
          const m = await p.evaluate(() => { const h = document.querySelector('.sg-account-col .page-head') || document.querySelector('#content .page-head'); const t = h.firstElementChild.getBoundingClientRect(), hb = h.getBoundingClientRect(); return { text: Math.round(t.width), head: Math.round(hb.width), h: Math.round(hb.height), spill: document.documentElement.scrollWidth - innerWidth }; });
          chk(m.spill <= 1 && (w > 640 || m.text >= m.head - 4), 'R4-04', `${w}: text column ${m.text}px of header ${m.head}px, height ${m.h}`, `${w}: ${JSON.stringify(m)}`);
          if ([375, 1440].includes(w)) await p.screenshot({ path: `${SH}/r04-settings-${w}.png` });
        }
      });
      // R4-06
      await step('R4-06', async () => {
        const { data: sc } = await sb.from('schools').select('id').is('deleted_at', null).neq('id', S.id).limit(1);
        if (sc && sc[0]) { const r = await sb.from('schools').update({ status: 'Trial' }).eq('id', sc[0].id); if (r.error) info('R4-06', 'trial seed: ' + r.error.message); }
        for (const w of [375, 900, 901, 1024, 1100, 1101, 1180, 1280, 1440]) {
          await p.setViewportSize({ width: w, height: 900 }); await go(p, '/super-admin/schools', 2000);
          const m = await p.evaluate(() => [...document.querySelectorAll('#content .badge')].filter(e => /trial/i.test(e.innerText) && e.offsetParent).map(e => `${e.innerText.trim().replace(/\s+/g, ' ')}|${Math.round(e.getBoundingClientRect().height)}`));
          const hs = m.map(x => +x.split('|').pop());
          if (!m.length) bad('R4-06', `${w}: no Trial pill found (cannot judge)`);
          else chk(Math.max(...hs) <= 26, 'R4-06', `${w}: ${[...new Set(m)].join(', ')}`, `${w}: pill taller than one line: ${m.join(', ')}`);
          if (w === 1024) await p.screenshot({ path: `${SH}/r06-schools-1024.png` });
        }
      });
      // R4-08
      await step('R4-08', async () => {
        for (const path of ['/super-admin', '/super-admin/revenue']) for (const w of [375, 640, 641, 768, 900, 901, 1024, 1100, 1180, 1181, 1280, 1440, 1920]) {
          await p.setViewportSize({ width: w, height: 900 }); await go(p, path, 1500);
          const rows = await p.evaluate(() => [...document.querySelectorAll('#content .stats')].filter(e => e.children.length === 4).map(e => { const t = {}; [...e.children].forEach(c => { const y = Math.round(c.getBoundingClientRect().top / 8); t[y] = (t[y] || 0) + 1; }); return Object.values(t).join('+'); }));
          const good = rows.length && rows.every(r => ['4', '2+2'].includes(r) || (w <= 640 && r === '1+1+1+1'));
          chk(good, 'R4-08', `${path} ${w}: ${rows.join(' ')}`, `${path} ${w}: ${JSON.stringify(rows)}`);
          if (path === '/super-admin' && w === 1024) await p.screenshot({ path: `${SH}/r08-overview-1024.png` });
        }
      });
      // R4-09 (POST intercepted: nothing is created, nothing is mailed)
      await step('R4-09', async () => {
        await p.setViewportSize({ width: 1440, height: 900 }); await go(p, '/super-admin/schools');
        const posts = [];
        await p.route('**/api/super-admin/schools', route => { if (route.request().method() !== 'POST') return route.continue(); posts.push(route.request().postData()); return route.fulfill({ status: 400, contentType: 'application/json', body: '{"ok":false,"error":"QA intercepted"}' }); });
        await p.locator('#content button:has-text("Add School")').first().click(); await p.waitForTimeout(900);
        const a = p.locator('.drawer.open');
        await a.locator('button:has-text("Multi-Campus Network")').click(); await p.waitForTimeout(400);
        const cc = a.locator('input[name=campCount]');
        chk((await cc.inputValue()) === '' && (await cc.getAttribute('placeholder')) === 'e.g. 5', 'R4-09', 'opens empty with placeholder "e.g. 5"', `value=${await cc.inputValue()} placeholder=${await cc.getAttribute('placeholder')}`);
        await cc.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${SH}/r09-empty.png` });
        await a.locator('input[type=text]').first().fill('QA-Test r6 school');
        await a.locator('input[name=city]').fill('Karachi');
        await a.locator('input[type=email]').first().fill('qa-test-r6-principal@ilmchain.test');
        const sub = a.locator('button.btn-primary').last();
        for (const v of ['', '0', '31', '2.5', '-3']) {
          await cc.fill(v); await sub.click(); await p.waitForTimeout(900);
          const t = await a.innerText(), msg = v === '' ? 'Enter the number of campuses, from 1 to 30.' : 'Number of campuses must be a whole number from 1 to 30.';
          chk(t.includes(msg) && !posts.length, 'R4-09', `campuses ${JSON.stringify(v)}: "${msg}", no POST`, `campuses ${JSON.stringify(v)}: posts=${posts.length} text=${t.replace(/\s+/g, ' ').slice(-300)}`);
        }
        await cc.fill('3'); await p.waitForTimeout(600);
        await sub.click(); await p.waitForTimeout(2500);
        const t = (await a.innerText().catch(() => '')).replace(/\s+/g, ' ');
        if (posts.length) ok('R4-09', `valid 3: passes campus validation, POST attempted (intercepted): ${posts[0].slice(0, 500)}`);
        else info('R4-09', `valid 3: no POST; campus message present=${/number of campuses, from|Number of campuses must/.test(t)}; drawer tail: ${t.slice(-500)}`);
        await p.screenshot({ path: `${SH}/r09-valid.png` });
      });
      await s.c.close();
    });
    // ---- R4-05 every role: fresh context at 768, then 641/900, 1440, 375; shared API ripple ----
    for (const role of Object.keys(HOME)) await step('R4-05 ' + role, async () => {
      const x = await session(role === 'superadmin' ? '/login' : login, U[role].email, { width: 768, height: 900 }); const q = x.p;
      if (!new URL(q.url()).pathname.startsWith(HOME[role])) { bad('R4-05', `${role}: did not reach its portal (${q.url().replace(L.APP, '')})`); await x.c.close(); return; }
      const state = () => q.evaluate(() => { const e = document.querySelector('.sidebar').getBoundingClientRect(); return `sb ${Math.round(e.left)}..${Math.round(e.right)} pad ${getComputedStyle(document.querySelector('.main')).paddingLeft} scrim ${getComputedStyle(document.querySelector('.scrim')).display}`; });
      const off = v => /sb -\d+\.\.0 pad 0px scrim none/.test(v);
      await go(q, INNER[role], 3000);
      await q.screenshot({ path: `${SH}/r05-${role}-768-inner.png` });
      for (const w of [768, 641, 900]) {
        await q.setViewportSize({ width: w, height: 900 }); await go(q, HOME[role], 2500);
        const closed = await state();
        const spill = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (w === 768) await q.screenshot({ path: `${SH}/r05-${role}-768-closed.png` });
        const open = async () => { await q.locator('.menu-toggle').click(); await q.waitForTimeout(700); return state(); };
        const opened = await open();
        if (w === 768) await q.screenshot({ path: `${SH}/r05-${role}-768-open.png` });
        await q.keyboard.press('Escape'); await q.waitForTimeout(700); const esc = await state();
        await open(); await q.mouse.click(w - 20, 500); await q.waitForTimeout(700); const scrim = await state();
        await open(); await q.locator('.sidebar a.nav-item, .sidebar .nav-item').nth(1).click(); await q.waitForTimeout(2500); const nav = await state();
        chk(spill <= 1 && off(closed) && /sb 0\.\.\d+ pad 0px scrim block/.test(opened) && off(esc) && off(scrim) && off(nav), 'R4-05', `${role} ${w}: closed[${closed}] open[${opened}], Esc/scrim/nav close, overflow ${spill}`, `${role} ${w}: closed[${closed}] open[${opened}] esc[${esc}] scrim[${scrim}] nav[${nav}] overflow ${spill}`);
      }
      await q.setViewportSize({ width: 1440, height: 900 }); await go(q, HOME[role], 2500);
      let v = await state();
      chk(/^sb 0\.\.\d+ pad (?!0px)\d+px scrim none/.test(v), 'R4-05', `${role} 1440: ${v}`, `${role} 1440: ${v}`);
      await q.screenshot({ path: `${SH}/r05-${role}-1440.png` });
      await q.setViewportSize({ width: 375, height: 812 }); await go(q, HOME[role], 2500);
      v = await state();
      chk(off(v), 'R4-05', `${role} 375: ${v}`, `${role} 375: ${v}`);
      await q.screenshot({ path: `${SH}/r05-${role}-375.png` });
      // shared endpoints, signed in as this role, invalid bodies only + a harmless profile PATCH
      let r = await api(q, 'POST', '/api/auth/password', { newPassword: 'x' });
      chk(r.startsWith('400'), 'R4-07', `${role} signed-in bad body: ${r}`, `${role} signed-in bad body: ${r}`);
      r = await api(q, 'PATCH', '/api/auth/me', { phone: '+92 300 1234567' });
      chk(r.startsWith('200'), 'R4-03', `${role} PATCH valid phone: ${r}`, `${role} PATCH valid phone: ${r}`);
      r = await api(q, 'PATCH', '/api/auth/me', { phone: 'ext. 204' });
      chk(r.startsWith(role === 'superadmin' ? '400' : '200'), 'R4-03', `${role} PATCH "ext. 204": ${r} (rule is Super Admin only)`, `${role} PATCH "ext. 204": ${r}`);
      await x.c.close();
    });
  } catch (e) { bad('sa6-verify', 'HARNESS ' + String(e.message).split('\n').slice(0, 4).join(' | ')); }
  for (const id of mk) { await sb.from('profiles').delete().eq('id', id); await sb.auth.admin.deleteUser(id); }
  await b.close();
  console.log(`SUMMARY sa6-verify: pass=${L.res.PASS} findings=${L.res.FINDING}`);
})();
