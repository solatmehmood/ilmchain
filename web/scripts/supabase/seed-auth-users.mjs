// Creates the 6 demo Auth users + matching public.profiles rows in the Supabase project from web/.env.local.
// Run AFTER the 3 migrations and supabase/seed.sql are applied.
// Usage (from web/): node --env-file=.env.local scripts/supabase/seed-auth-users.mjs
// Needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY. Idempotent: existing users are reused, profiles upserted.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }
const sb = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

const SCHOOL = "11111111-1111-1111-1111-111111111101"; // beacons (supabase/seed.sql)
const C1 = "22222222-2222-2222-2222-222222222201", C2 = "22222222-2222-2222-2222-222222222202";
const USERS = [
  { email: "owner@ilmchain.com", pw: "Ilmchain@2026", role: "superadmin", name: "Ilmchain Owner", school: null, campus: null },
  { email: "principal@beacons.edu", pw: "Beacons@2026", role: "group", name: "Executive Principal", school: SCHOOL, campus: null },
  { email: "admin.c1@beacons.edu", pw: "Beacons@2026", role: "admin", name: "Campus 1 Admin", school: SCHOOL, campus: C1 },
  { email: "admin.c2@beacons.edu", pw: "Beacons@2026", role: "admin", name: "Campus 2 Admin", school: SCHOOL, campus: C2 },
  { email: "accounts.c1@beacons.edu", pw: "Beacons@2026", role: "accountant", name: "Campus 1 Accountant", school: SCHOOL, campus: C1 },
  { email: "sarah.ahmed@beacons.edu", pw: "Beacons@2026", role: "teacher", name: "Sarah Ahmed", school: SCHOOL, campus: C1 },
  { email: "imran.malik@family.pk", pw: "Beacons@2026", role: "parent", name: "Imran Malik", school: SCHOOL, campus: C1 },
  // second/third tenants (sch-2 / sch-3 in mockData) for cross-tenant isolation tests
  { email: "it@northfield.edu.pk", pw: "Northfield@2026", role: "admin", name: "Mrs. Rabia Salman", school: "11111111-1111-1111-1111-111111111102", campus: "22222222-2222-2222-2222-222222222204" },
  { email: "ops@cedarhill.ae", pw: "CedarHill@2026", role: "admin", name: "Mr. Kamran Javed", school: "11111111-1111-1111-1111-111111111103", campus: "22222222-2222-2222-2222-222222222205" },
];

const existing = new Map();
for (let page = 1; ; page++) {
  const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
  if (error) { console.error(error.message); process.exit(1); }
  data.users.forEach(u => existing.set(u.email, u.id));
  if (data.users.length < 200) break;
}
for (const u of USERS) {
  let id = existing.get(u.email);
  if (!id) {
    const { data, error } = await sb.auth.admin.createUser({ email: u.email, password: u.pw, email_confirm: true });
    if (error) { console.error("createUser", u.email, error.message); continue; }
    id = data.user.id;
  }
  const { error } = await sb.from("profiles").upsert({ id, email: u.email, role: u.role, full_name: u.name, school_id: u.school, campus_id: u.campus, is_active: true, must_change_password: false });
  console.log(error ? `FAIL ${u.email}: ${error.message}` : `OK   ${u.role.padEnd(10)} ${u.email}`);
}
