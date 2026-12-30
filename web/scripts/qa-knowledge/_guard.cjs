// Safety guard shared by the QA sweep scripts (controls-sweep, api-matrix).
// Refuses to run against production. A run against any live Supabase project needs explicit opt-in.
//   - APP_URL must be localhost/127.0.0.1 unless ALLOW_REMOTE=1
//   - the Supabase host in the environment must not be the production host (read from .env.prod.local)
//   - if the app is in Supabase mode (NEXT_PUBLIC_BACKEND=supabase) the run needs QA_ALLOW_SUPABASE=1
const fs = require('fs'), path = require('path');

function hostOf(url) { try { return new URL(url).host; } catch { return ''; } }

function envFileHost(file) {
  try {
    const m = fs.readFileSync(file, 'utf8').match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m);
    return m ? hostOf(m[1].trim().replace(/^['"]|['"]$/g, '')) : '';
  } catch { return ''; }
}

function guard(label) {
  const web = path.resolve(__dirname, '../..');
  const app = process.env.APP_URL || 'http://127.0.0.1:3010';
  const prodHost = envFileHost(path.join(web, '.env.prod.local'));
  const supaHost = hostOf(process.env.NEXT_PUBLIC_SUPABASE_URL || '');
  const backend = process.env.NEXT_PUBLIC_BACKEND || '';
  const fail = msg => { console.error(`[${label}] REFUSED: ${msg}`); process.exit(2); };

  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(app) && process.env.ALLOW_REMOTE !== '1')
    fail(`APP_URL ${app} is not local. Set ALLOW_REMOTE=1 only for a staging URL you own.`);
  if (!prodHost && supaHost && !/^(127\.0\.0\.1|localhost)(:|$)/.test(supaHost)) fail('production host unknown (web/.env.prod.local missing): only a local Supabase is allowed.');
  if (prodHost && supaHost && prodHost === supaHost) fail(`environment points at the production Supabase host (${prodHost}).`);
  if (prodHost && hostOf(app) === prodHost) fail('APP_URL is the production host.');
  if (backend === 'supabase' && process.env.QA_ALLOW_SUPABASE !== '1')
    fail('NEXT_PUBLIC_BACKEND=supabase is set. Confirm the target is local/staging, then re-run with QA_ALLOW_SUPABASE=1.');
  // Mode of the server under test cannot be read from here; the scripts warn when env says supabase.
  return { app, supabaseMode: backend === 'supabase' };
}

module.exports = { guard };
