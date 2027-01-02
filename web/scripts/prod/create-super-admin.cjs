// Creates the production Super Admin with a random password nobody sees; set one with "Forgot password".
// Usage (from web/): SA_EMAIL=you@example.com node scripts/prod/create-super-admin.cjs
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const env = Object.fromEntries(fs.readFileSync(path.join(__dirname, '../../.env.prod.local'), 'utf8').split('\n')
  .map((l) => l.match(/^([A-Z_0-9]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2].trim().replace(/^['"]|['"]$/g, '')]));
const email = (process.env.SA_EMAIL || '').trim().toLowerCase();
const S = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
(async () => {
  if (!email.includes('@')) throw new Error('Set SA_EMAIL to the Super Admin e-mail address.');
  const { count, error: countErr } = await S.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'superadmin');
  if (countErr) throw new Error(countErr.message);
  if (count) throw new Error('A Super Admin already exists. Nothing changed.');
  const made = await S.auth.admin.createUser({ email, password: 'Aa1' + crypto.randomBytes(24).toString('base64url'), email_confirm: true, app_metadata: { role: 'superadmin' }, user_metadata: { full_name: 'Super Admin' } });
  if (made.error) throw new Error(made.error.message);
  const { error } = await S.from('profiles').upsert({ id: made.data.user.id, email, full_name: 'Super Admin', role: 'superadmin', school_id: null, campus_id: null, must_change_password: false });
  if (error) { await S.auth.admin.deleteUser(made.data.user.id); throw new Error(error.message); }
  console.log('Super Admin created in', new URL(env.NEXT_PUBLIC_SUPABASE_URL).host);
})().catch((e) => { console.error(e.message); process.exit(1); });
