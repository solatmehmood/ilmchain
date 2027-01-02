// Super Admin support login: database, API and session checks. LOCAL ONLY.
// Makes its own throwaway school and users, and deletes them at the end.
// Usage (server must run with NEXT_PUBLIC_SUPPORT_URL set):
//   node web/scripts/qa-knowledge/support-login.cjs
//   APP=http://localhost:3012 SUPPORT=http://127.0.0.1:3012 ONLY=db node ...
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const web = path.resolve(__dirname, '../..');
for (const line of fs.readFileSync(path.join(web, '.env.local'), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_0-9]+)=(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^['"]|['"]$/g, '');
}
const { createClient } = require('@supabase/supabase-js');
const { createServerClient } = require('@supabase/ssr');

const SB = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const APP = process.env.APP || 'http://localhost:3012';
const SUPPORT = process.env.SUPPORT || 'http://127.0.0.1:3012';
const local = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/;
if (![SB, APP, SUPPORT].every((u) => local.test(u))) { console.error('REFUSED: local only'); process.exit(2); }

const admin = createClient(SB, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !extra ? '' : `  [${extra}]`}`); };
const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data; };

const tag = `qasupport${Date.now().toString(36)}`;
const PASSWORD = `Sg@${crypto.randomBytes(8).toString('hex')}9`;
const made = { users: [], schools: [] };

async function makeUser(key, role, schoolId, campusId, extra = {}) {
  const email = `${tag}.${key}@example.com`;
  const u = must(await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true }), 'createUser').user;
  made.users.push(u.id);
  must(await admin.from('profiles').insert({ id: u.id, role, school_id: schoolId, campus_id: campusId, full_name: `QA ${key}`, email, is_active: true, ...extra }), `profile ${key}`);
  return { id: u.id, email };
}

async function makeSchool(key, extra = {}) {
  const school = must(await admin.from('schools').insert({
    slug: `${tag}-${key}`, name: `QA Support ${key}`, principal_email: `${tag}.${key}.owner@example.com`, monthly_fee_pkr: 0,
    status: 'Active', enabled_roles: { admin: true, teacher: true, group: true, accountant: true, parent: true }, ...extra,
  }).select('id, slug').single(), 'school');
  made.schools.push(school.id);
  const campus = must(await admin.from('campuses').insert({ school_id: school.id, slug: 'c1', name: 'Campus 1' }).select('id').single(), 'campus');
  return { ...school, campusId: campus.id };
}

/** A browser: one cookie jar, signed in the same way the app signs in. */
function browser(base) {
  const jar = new Map();
  const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const sb = createServerClient(SB, ANON, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  return {
    sb, jar,
    async signIn(email, password = PASSWORD) { return (await sb.auth.signInWithPassword({ email, password })).error; },
    async call(method, url, body, headers = {}) {
      const res = await fetch(base + url, {
        method, redirect: 'manual',
        headers: { ...(jar.size ? { cookie: cookieHeader() } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
      });
      for (const c of res.headers.getSetCookie()) {
        const [pair] = c.split(';');
        const i = pair.indexOf('=');
        const value = pair.slice(i + 1);
        if (!value || /max-age=0/i.test(c) || /expires=thu, 01 jan 1970/i.test(c)) jar.delete(pair.slice(0, i));
        else jar.set(pair.slice(0, i), value);
      }
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not JSON */ }
      return { status: res.status, json, location: res.headers.get('location') };
    },
  };
}

const sessionIdOf = (token) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).session_id;

async function dbChecks(ctx) {
  const b = browser(APP);
  await b.signIn(ctx.teacher.email);
  const { data: { session } } = await b.sb.auth.getSession();
  check('db: live session is alive', (await b.sb.rpc('sg_session_alive')).data === true);
  const ins = await admin.from('support_sessions').insert({
    actor_id: ctx.sa.id, target_id: ctx.teacher.id, school_id: ctx.school.id,
    ticket_hash: crypto.randomBytes(32).toString('hex'), ticket_expires_at: new Date().toISOString(),
    session_id: sessionIdOf(session.access_token), started_at: new Date().toISOString(),
    expires_at: new Date(Date.now() - 1000).toISOString(),
  });
  check('db: support_sessions row can be written by the service role', !ins.error, ins.error?.message);
  check('db: expired support session is not alive', (await b.sb.rpc('sg_session_alive')).data === false);
  const read = await b.sb.from('support_sessions').select('id');
  check('db: a signed-in user cannot read support_sessions', Boolean(read.error) || read.data.length === 0);
}

const sha = (v) => crypto.createHash('sha256').update(v).digest('hex');
const ticketFor = (sa, userId) => sa.call('POST', '/api/super-admin/support/ticket', { userId });
const enter = (b, ticket, origin = SUPPORT) => b.call('POST', '/api/support/enter', { ticket }, { origin });

async function signedInSa(ctx) {
  const sa = browser(APP);
  await sa.signIn(ctx.sa.email);
  return sa;
}

async function entryChecks(ctx) {
  const sa = await signedInSa(ctx);
  const own = browser(APP);
  await own.signIn(ctx.teacher.email);

  check('ticket: a teacher cannot ask for one', (await ticketFor(own, ctx.teacher.id)).status === 403);
  check('ticket: a Super Admin target is refused', (await ticketFor(sa, ctx.sa.id)).status === 400);
  const locked = await makeSchool('locked', { status: 'Locked' });
  const lockedUser = await makeUser('locked-teacher', 'teacher', locked.id, locked.campusId);
  check('ticket: a locked school is refused', (await ticketFor(sa, lockedUser.id)).status === 400);

  const first = await ticketFor(sa, ctx.teacher.id);
  check('ticket: issued to the Super Admin', first.status === 200 && Boolean(first.json?.ticket), `${first.status} ${first.json?.error}`);
  const t1 = first.json?.ticket ?? 'missing';
  check('enter: refused on the app address', (await enter(browser(APP), t1, APP)).status === 404);
  check('enter: refused from another origin', (await enter(browser(SUPPORT), t1, APP)).status === 403);

  const support = browser(SUPPORT);
  const in1 = await enter(support, t1);
  check('enter: good ticket opens the role home', in1.status === 200 && in1.json?.redirectTo === '/teacher', `${in1.status} ${in1.json?.error}`);
  const me = await support.call('GET', '/api/auth/me');
  check('enter: the new browser is the target', me.json?.profile?.id === ctx.teacher.id);
  check('enter: the real user stays signed in', (await own.call('GET', '/api/auth/me')).json?.profile?.id === ctx.teacher.id);
  check('enter: a used ticket is refused', (await enter(browser(SUPPORT), t1)).status === 400);

  const t2 = (await ticketFor(sa, ctx.teacher.id)).json?.ticket ?? 'missing';
  const both = await Promise.all([enter(browser(SUPPORT), t2), enter(browser(SUPPORT), t2)]);
  check('enter: one ticket posted twice at once works once', both.filter((r) => r.status === 200).length === 1, both.map((r) => r.status).join());

  const t3 = (await ticketFor(sa, ctx.teacher.id)).json?.ticket ?? 'missing';
  await admin.from('support_sessions').update({ ticket_expires_at: new Date(Date.now() - 1000).toISOString() }).eq('ticket_hash', sha(t3));
  check('enter: an expired ticket is refused', (await enter(browser(SUPPORT), t3)).status === 400);

  const ctxSupport = await support.call('GET', '/api/support/context');
  check('context: names the person, role and school', ctxSupport.json?.support?.name === 'QA teacher' && ctxSupport.json.support.school === 'QA Support one', JSON.stringify(ctxSupport.json));
  check('context: null for a normal sign-in', (await own.call('GET', '/api/support/context')).json?.support === null);

  const row = must(await admin.from('support_sessions').select('actor_id, session_id, expires_at').eq('ticket_hash', sha(t1)).maybeSingle(), 'row');
  const mins = (new Date(row?.expires_at) - Date.now()) / 60000;
  check('entry is recorded with a 1 hour limit', row?.actor_id === ctx.sa.id && Boolean(row.session_id) && mins > 55 && mins <= 60, String(mins));
}

const GUARDED = '/api/teacher/tests';
const portal = (b) => b.call('GET', '/teacher', null, { 'sec-fetch-dest': 'document' });

async function openSupport(sa, userId) {
  const support = browser(SUPPORT);
  await enter(support, (await ticketFor(sa, userId)).json?.ticket);
  return support;
}

async function lifecycleChecks(ctx) {
  const user = await makeUser('lifecycle', 'teacher', ctx.school.id, ctx.school.campusId);
  const sa = await signedInSa(ctx);
  const own = browser(APP);
  await own.signIn(user.email);
  const alive = async (b) => (await b.call('GET', GUARDED)).status;

  const support = await openSupport(sa, user.id);
  check('support session reaches the role API', (await alive(support)) === 200, String(await alive(support)));
  check('support session opens the portal', (await portal(support)).status === 200);
  const changed = await support.call('POST', '/api/auth/password', { currentPassword: PASSWORD, newPassword: `${PASSWORD}x` });
  check('password: cannot be changed in a support session', changed.status === 403, `${changed.status} ${changed.json?.error}`);
  check('password: the real user stays signed in', (await alive(own)) === 200, String(await alive(own)));

  await support.call('POST', '/api/auth/signout');
  check('exit: the support browser is signed out', (await alive(support)) === 401);
  check('exit: the real user stays signed in', (await alive(own)) === 200);
  const rows = must(await admin.from('support_sessions').select('ended_at').eq('target_id', user.id), 'rows');
  check('exit: recorded', rows.length === 1 && Boolean(rows[0].ended_at));

  const again = await openSupport(sa, user.id).catch(() => null);
  const stale = again ?? browser(SUPPORT);
  await alive(stale); // warms the guard
  await admin.from('support_sessions').update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq('target_id', user.id).is('ended_at', null);
  check('expiry: role API refuses at once', (await alive(stale)) === 401, String(await alive(stale)));
  check('expiry: /api/auth/me shows nobody', (await stale.call('GET', '/api/auth/me')).json?.user === null);
  const page = await portal(stale);
  check('expiry: portal page goes to the school login', page.status === 307 && /\/login/.test(page.location ?? ''), `${page.status} ${page.location}`);
  check('expiry: the real user stays signed in', (await alive(own)) === 200);
}

async function peopleChecks(ctx) {
  const sa = await signedInSa(ctx);
  const url = `/api/super-admin/schools/${ctx.school.id}/users`;
  const off = await makeUser('inactive', 'parent', ctx.school.id, null, { is_active: false });
  const res = await sa.call('GET', url);
  const users = res.json?.users ?? [];
  check('people: lists the school accounts', res.status === 200 && users.some((u) => u.id === ctx.teacher.id && u.campus === 'Campus 1'), `${res.status}`);
  check('people: inactive accounts are left out', res.status === 200 && !users.some((u) => u.id === off.id));
  check('people: only this school, never a Super Admin', res.status === 200 && users.every((u) => u.role !== 'superadmin' && u.email.startsWith(tag)) && !users.some((u) => u.email.includes('locked-teacher')));
  check('people: enabled roles', ['group', 'admin', 'accountant', 'teacher', 'parent'].every((r) => res.json?.roles?.includes(r)), JSON.stringify(res.json?.roles));
  const own = browser(APP);
  await own.signIn(ctx.teacher.email);
  check('people: refused to a teacher', (await own.call('GET', url)).status === 403);
  check('people: unknown school', (await sa.call('GET', '/api/super-admin/schools/99999999-9999-9999-9999-999999999999/users')).status === 404);
  const anon = browser(APP);
  check('access: anonymous is refused', (await anon.call('GET', url)).status === 401 && (await ticketFor(anon, ctx.teacher.id)).status === 401);
  for (const role of ['group', 'admin', 'accountant', 'parent']) {
    const u = await makeUser(`access-${role}`, role, ctx.school.id, ['group', 'parent'].includes(role) ? null : ctx.school.campusId);
    const who = browser(APP);
    await who.signIn(u.email);
    check(`access: ${role} is refused the list and a ticket`, (await who.call('GET', url)).status === 403 && (await ticketFor(who, ctx.teacher.id)).status === 403);
  }
}

// Real browser: SameSite cookies, pop-up, tab reuse and the screen itself. ONLY=ui; screenshots to OUT.
async function uiChecks(ctx) {
  const { chromium } = require(require('../design-qa/roles.cjs').PW);
  const OUT = process.env.OUT || '/tmp/ilmchain-qa';
  fs.mkdirSync(OUT, { recursive: true });
  const parent = await makeUser('parent', 'parent', ctx.school.id, null);
  await makeUser('teacher2', 'teacher', ctx.school.id, ctx.school.campusId);
  await makeUser('owner', 'group', ctx.school.id, null);
  await makeUser('admin', 'admin', ctx.school.id, ctx.school.campusId);
  await makeUser('accountant', 'accountant', ctx.school.id, ctx.school.campusId);
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const context = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  context.on('page', (p) => {
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => m.type() === 'error' && errors.push(`${p.url()} ${m.text()}`));
  });
  try {
    const sa = await context.newPage();
    await sa.goto(`${APP}/login`, { waitUntil: 'networkidle' });
    await sa.locator('input[type=email]').fill(ctx.sa.email);
    await sa.locator('input[type=password]').fill(PASSWORD);
    await sa.locator('form button[type=submit]').click();
    await sa.waitForURL('**/super-admin**', { timeout: 60000 });
    await sa.goto(`${APP}/super-admin/schools?open=${ctx.school.id}`, { waitUntil: 'networkidle' });
    await sa.getByRole('tab', { name: 'Roles' }).click();
    await sa.getByRole('searchbox', { name: 'Search accounts' }).waitFor();
    const icons = sa.getByRole('button', { name: /^Log in as / });
    check('ui: every account is listed with its own log in icon, no role buttons', (await icons.count()) === 6 && (await sa.getByRole('button', { name: 'User', exact: true }).count()) === 0, String(await icons.count()));
    await sa.screenshot({ path: `${OUT}/roles-1440.png` });
    await sa.setViewportSize({ width: 375, height: 800 });
    await sa.screenshot({ path: `${OUT}/roles-375.png` });
    check('ui: drawer does not scroll sideways at 375px', await sa.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await sa.setViewportSize({ width: 1440, height: 900 });

    const [tab] = await Promise.all([context.waitForEvent('page'), sa.getByRole('button', { name: 'Log in as QA teacher', exact: true }).click()]);
    await tab.waitForURL(`${SUPPORT}/teacher**`, { timeout: 60000 });
    await tab.locator('.support-bar').waitFor({ timeout: 30000 });
    await tab.waitForLoadState('networkidle');
    check('ui: teacher opens in a new tab with the banner', (await tab.locator('.support-bar').innerText()).includes('QA teacher (Teacher), QA Support one'));
    await tab.screenshot({ path: `${OUT}/support-teacher.png` });

    for (const [name, home] of [['QA owner', 'owner'], ['QA admin', 'admin'], ['QA accountant', 'accountant']]) {
      await sa.bringToFront();
      await sa.getByRole('button', { name: `Log in as ${name}`, exact: true }).click();
      await tab.waitForURL(`${SUPPORT}/${home}**`, { timeout: 60000 });
      await tab.locator('.support-bar', { hasText: name }).waitFor({ timeout: 30000 });
      await tab.waitForLoadState('networkidle');
      check(`ui: ${home} portal opens as that account`, new URL(tab.url()).pathname.startsWith(`/${home}`));
      await tab.screenshot({ path: `${OUT}/support-${home}.png` });
    }

    await sa.bringToFront();
    await sa.getByRole('button', { name: 'Log in as QA parent', exact: true }).click();
    await tab.waitForURL(`${SUPPORT}/parent**`, { timeout: 60000 });
    await tab.locator('.support-bar', { hasText: 'QA parent' }).waitFor({ timeout: 30000 });
    check('ui: the next login reuses the tab and shows the new person', context.pages().length === 2);
    await tab.waitForLoadState('networkidle');
    await tab.screenshot({ path: `${OUT}/support-parent.png` });

    await tab.setViewportSize({ width: 375, height: 800 });
    await new Promise((r) => setTimeout(r, 1000));
    await tab.screenshot({ path: `${OUT}/support-375.png` });
    check('ui: Exit is not cut off at 375px', await tab.locator('.support-bar button').evaluate((el) => {
      const bar = el.closest('.support-bar').getBoundingClientRect(), r = el.getBoundingClientRect();
      return el.scrollWidth <= el.clientWidth && r.right <= bar.right && bar.right <= window.innerWidth;
    }));
    await tab.setViewportSize({ width: 1440, height: 900 });

    await sa.reload({ waitUntil: 'networkidle' });
    check('ui: Super Admin stays signed in', sa.url().startsWith(`${APP}/super-admin`) && (await sa.locator('.support-bar').count()) === 0, sa.url());

    const closed = tab.waitForEvent('close', { timeout: 30000 }).catch(() => null);
    await tab.getByRole('button', { name: 'Exit' }).click();
    await closed;
    check('ui: Exit closes the tab', tab.isClosed());
    const rows = must(await admin.from('support_sessions').select('ended_at').eq('target_id', parent.id), 'rows');
    check('ui: Exit is recorded', rows.length === 1 && Boolean(rows[0].ended_at));
    check('ui: no console errors', errors.length === 0, errors.slice(0, 4).join(' | '));
  } finally {
    await b.close();
  }
}

// Normal sign-in on the main address must behave as before for every role.
async function normalChecks(ctx) {
  const { chromium } = require(require('../design-qa/roles.cjs').PW);
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    for (const [role, home] of [['group', 'owner'], ['admin', 'admin'], ['accountant', 'accountant'], ['teacher', 'teacher'], ['parent', 'parent']]) {
      const user = await makeUser(`normal-${home}`, role, ctx.school.id, ['group', 'parent'].includes(role) ? null : ctx.school.campusId);
      const context = await b.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      await page.goto(`${APP}/${ctx.school.slug}/login`, { waitUntil: 'networkidle' });
      await page.locator('input[type=email]').fill(user.email);
      await page.locator('input[type=password]').fill(PASSWORD);
      await page.locator('form button[type=submit]').click();
      await page.waitForURL(`${APP}/${home}**`, { timeout: 60000 });
      await page.reload({ waitUntil: 'networkidle' });
      const stayed = new URL(page.url()).pathname.startsWith(`/${home}`) && (await page.locator('.support-bar').count()) === 0;
      await page.locator('button[title="Account menu"]').click();
      await page.getByRole('menuitem', { name: /Logout/ }).click();
      await page.waitForURL('**/login**', { timeout: 30000 });
      check(`normal: ${home} signs in, survives reload and logs out`, stayed);
      await context.close();
    }
  } finally {
    await b.close();
  }
  const user = await makeUser('normal-pw', 'teacher', ctx.school.id, ctx.school.campusId);
  const a = browser(APP), other = browser(APP);
  await a.signIn(user.email);
  await other.signIn(user.email);
  const res = await a.call('POST', '/api/auth/password', { currentPassword: PASSWORD, newPassword: `${PASSWORD}z` });
  check('normal: password change works and signs the other device out', res.status === 200 && (await other.call('GET', '/api/teacher/tests')).status === 401, `${res.status}`);
}

/** State that changes between the ticket and its use, and what generateLink does to the account. */
async function focusChecks(ctx) {
  const sa = await signedInSa(ctx);
  const school = await makeSchool('focus');
  const user = await makeUser('focus', 'teacher', school.id, school.campusId);
  const t1 = (await ticketFor(sa, user.id)).json?.ticket;
  await admin.from('profiles').update({ is_active: false }).eq('id', user.id);
  check('focus: person removed after the ticket is refused', (await enter(browser(SUPPORT), t1)).status === 400);
  await admin.from('profiles').update({ is_active: true }).eq('id', user.id);
  const t2 = (await ticketFor(sa, user.id)).json?.ticket;
  await admin.from('schools').update({ status: 'Locked' }).eq('id', school.id);
  check('focus: school locked after the ticket is refused', (await enter(browser(SUPPORT), t2)).status === 400);
  await admin.from('schools').update({ status: 'Active' }).eq('id', school.id);

  const recovery = must(await admin.auth.admin.generateLink({ type: 'recovery', email: user.email }), 'recovery').properties.hashed_token;
  const before = must(await admin.auth.admin.getUserById(user.id), 'user').user.last_sign_in_at ?? null;
  await openSupport(sa, user.id);
  const after = must(await admin.auth.admin.getUserById(user.id), 'user').user.last_sign_in_at ?? null;
  const reset = await browser(APP).sb.auth.verifyOtp({ type: 'recovery', token_hash: recovery });
  console.log(`INFO  last_sign_in_at changed by support login: ${before !== after}`);
  console.log(`INFO  pending Forgot Password link still works after support login: ${!reset.error}`);
}

async function main() {
  const ctx = {};
  ctx.school = await makeSchool('one');
  ctx.sa = await makeUser('sa', 'superadmin', null, null);
  ctx.teacher = await makeUser('teacher', 'teacher', ctx.school.id, ctx.school.campusId);
  const only = process.env.ONLY;
  const suites = { db: dbChecks, entry: entryChecks, lifecycle: lifecycleChecks, people: peopleChecks, focus: focusChecks };
  if (only === 'ui') suites.ui = uiChecks;
  if (only === 'normal') suites.normal = normalChecks;
  for (const [name, run] of Object.entries(suites)) if (!only || only === name) await run(ctx);
}

async function cleanup() {
  await admin.from('support_sessions').delete().in('actor_id', made.users);
  for (const id of made.users) { await admin.from('profiles').delete().eq('id', id); await admin.auth.admin.deleteUser(id); }
  for (const id of made.schools) await admin.from('schools').delete().eq('id', id);
}

main()
  .catch((e) => { fail++; console.error('ERROR', e.message); })
  .then(cleanup)
  .then(() => { console.log(`SUMMARY ${pass} PASS, ${fail} FAIL`); process.exit(fail ? 1 : 0); });
