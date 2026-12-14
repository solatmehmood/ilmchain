// Creates the first Super Admin on a new (production) Supabase project. Prints a random temporary password once.
// The account must change it at first sign-in. Refuses to touch an existing email.
// Usage (from web/): node --env-file=.env.production.local scripts/supabase/create-superadmin.mjs owner@yourdomain.com "Full Name"
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const [email, name = "Platform Owner"] = process.argv.slice(2);
if (!url || !key) { console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }
if (!email || !/^\S+@\S+\.\S+$/.test(email)) { console.error('Usage: create-superadmin.mjs <email> ["Full Name"]'); process.exit(1); }
const sb = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

const password = randomBytes(15).toString("base64url") + "!7a";
const { data, error } = await sb.auth.admin.createUser({ email: email.toLowerCase(), password, email_confirm: true });
if (error) { console.error(error.message); process.exit(1); }
const { error: profileError } = await sb.from("profiles").insert({
  id: data.user.id, email: email.toLowerCase(), role: "superadmin", full_name: name,
  school_id: null, campus_id: null, is_active: true, must_change_password: true,
});
if (profileError) { await sb.auth.admin.deleteUser(data.user.id); console.error(profileError.message); process.exit(1); }
console.log(`Super Admin created: ${email}\nTemporary password (shown once): ${password}`);
