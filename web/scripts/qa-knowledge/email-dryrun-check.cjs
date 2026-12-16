// Proves the email dry-run rule with a STUBBED fetch (no network, no real mail, no DB):
//   .test recipient -> zero outbound fetches, queued/dry-run; normal recipient -> provider is called;
//   EMAIL_DRY_RUN=1 -> dry-run for everyone; production ignores both the flag and nothing else changes for real recipients (a .test address is a dry-run only outside production).
// Usage (from web/): node scripts/qa-knowledge/email-dryrun-check.cjs
const fs = require('fs'), os = require('os'), path = require('path');
const ts = require(path.resolve(__dirname, '../../node_modules/typescript'));
const src = path.resolve(__dirname, '../../src/lib');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dryrun-'));
const build = (file, name, swap) => {
  let code = ts.transpileModule(fs.readFileSync(path.join(src, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  if (swap) code = code.replace('@/lib/supabase/emailDryRun', path.join(dir, 'emailDryRun.js'));
  fs.writeFileSync(path.join(dir, name), code);
};
build('supabase/emailDryRun.ts', 'emailDryRun.js');
build('services/notificationService.ts', 'notificationService.js', true);
build('supabase/emailDomain.ts', 'emailDomain.js', true);
const calls = [];
global.fetch = async (url) => { calls.push(String(url)); return { ok: true, status: 200, text: async () => '' }; };
let fail = 0;
const t = (c, m) => { console.log((c ? 'PASS ' : 'FINDING ') + m); if (!c) fail++; };
const mail = { subject: 's', text: 't', html: 'h' };
(async () => {
  const run = async (env, to) => {
    for (const k of ['EMAIL_DRY_RUN', 'NODE_ENV', 'VERCEL_ENV']) delete process.env[k];
    Object.assign(process.env, { RESEND_API_KEY: 'stub-key', ...env });
    for (const f of ['emailDryRun.js', 'notificationService.js', 'emailDomain.js']) delete require.cache[path.join(dir, f)];
    calls.length = 0;
    const { sendEmailNotification } = require(path.join(dir, 'notificationService.js'));
    const res = await sendEmailNotification({ to, ...mail });
    return { res, n: calls.length };
  };
  let r = await run({ NODE_ENV: 'development' }, 'qa-test-x@ilmchain.test');
  t(r.n === 0 && r.res.status === 'queued' && r.res.provider === 'dry-run', '.test recipient: 0 fetches, ' + JSON.stringify(r.res));
  r = await run({ NODE_ENV: 'development' }, 'real@example.org');
  t(r.n === 1 && /api\.resend\.com/.test(calls[0]) && r.res.status === 'sent', 'normal recipient: provider called once (stub), status ' + r.res.status);
  r = await run({ NODE_ENV: 'development', EMAIL_DRY_RUN: '1' }, 'real@example.org');
  t(r.n === 0 && r.res.provider === 'dry-run', 'EMAIL_DRY_RUN=1 normal recipient: 0 fetches');
  r = await run({ NODE_ENV: 'production', EMAIL_DRY_RUN: '1' }, 'real@example.org');
  t(r.n === 1, 'production ignores EMAIL_DRY_RUN: provider called');
  r = await run({ NODE_ENV: 'production' }, 'x@ilmchain.test');
  t(r.n === 1, 'production does not treat .test as dry-run: provider called');
  r = await run({ NODE_ENV: 'development', VERCEL_ENV: 'production' }, 'x@ilmchain.test');
  t(r.n === 1, 'VERCEL_ENV=production ignores dry-run');
  for (const f of ['EMAIL_DRY_RUN', 'NODE_ENV', 'VERCEL_ENV']) delete process.env[f];
  process.env.NODE_ENV = 'development';
  const { checkEmailDomain } = require(path.join(dir, 'emailDomain.js'));
  t((await checkEmailDomain('qa-test-x@ilmchain.test')) === null, 'MX check skips .test (development)');
  process.env.NODE_ENV = 'production';
  delete require.cache[path.join(dir, 'emailDryRun.js')];
  t(typeof (await checkEmailDomain('qa-test-x@ilmchain.test')) === 'string', 'MX check still rejects .test in production');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(fail ? 'FAIL ' + fail : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
