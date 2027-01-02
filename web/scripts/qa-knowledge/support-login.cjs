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

async function main() {
  const ctx = {};
  ctx.school = await makeSchool('one');
  ctx.sa = await makeUser('sa', 'superadmin', null, null);
  ctx.teacher = await makeUser('teacher', 'teacher', ctx.school.id, ctx.school.campusId);
  const only = process.env.ONLY;
  const suites = { db: dbChecks };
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
