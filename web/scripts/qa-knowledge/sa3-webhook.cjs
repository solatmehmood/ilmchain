// Brevo bounce webhook + credentials-resend gate checks (SEC-003 completion). Local only. NEVER clicks/calls Resend while a bounce exists (that would run the mail path).
// WEBHOOK_URL = a local server started with BREVO_WEBHOOK_SECRET set (the :3011 dev server has none, so it must answer 503). Secret via env WEBHOOK_SECRET (not printed).
// Rows used: one notification_logs row inserted for QA-Test School One with recipient qa-test-school-one@ilmchain.test (dry-run domain), deleted at the end.
// Usage (from web/): SA_OUT=<dir> APP_URL=http://localhost:3011 WEBHOOK_URL=http://localhost:3012 WEBHOOK_SECRET=... QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/sa3-webhook.cjs
const { guard } = require('./_guard.cjs'); guard('sa3-webhook');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info } = L; const { chromium } = require(L.PW);
const W = process.env.WEBHOOK_URL, SEC = process.env.WEBHOOK_SECRET; const SHOTS = process.env.SHOTS || '/tmp/ilmchain-qa/shots3';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(W || '') || !SEC) { console.error('need local WEBHOOK_URL and WEBHOOK_SECRET'); process.exit(2); }
const post = async (base, path, body, headers = {}, raw) => { const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: raw ?? JSON.stringify(body) }); const t = await r.text(); return { s: r.status, t: t.slice(0, 160) }; };
(async () => {
  const sch = (await sb.from('schools').select('id,principal_email,slug').eq('slug', 'qa-test-school-one').single()).data; const mine = [];
  const logs0 = (await sb.from('notification_logs').select('id')).data.length;
  let r = await post(L.APP, '/api/webhooks/brevo', [{ event: 'hard_bounce', email: 'x@y.test' }]); info('webhook', `:3011 (no secret configured) no auth -> ${r.s} ${r.t}`); (r.s === 503 || r.s === 401 ? ok : bad)('webhook', `unconfigured server refuses (${r.s})`);
  r = await post(W, '/api/webhooks/brevo', [{ event: 'hard_bounce', email: 'x@y.test' }]); (r.s === 401 ? ok : bad)('webhook', `no secret -> ${r.s}`);
  r = await post(W, '/api/webhooks/brevo', [], { authorization: 'Bearer wrong-secret-wrong-secret' }); (r.s === 401 ? ok : bad)('webhook', `wrong bearer -> ${r.s}`);
  r = await post(W, '/api/webhooks/brevo?token=wrong', []); (r.s === 401 ? ok : bad)('webhook', `wrong ?token -> ${r.s}`);
  r = await post(W, '/api/webhooks/brevo', null, { authorization: 'Bearer ' + SEC }, '{bad json'); (r.s === 400 ? ok : bad)('webhook', `bad JSON with right secret -> ${r.s} ${r.t}`);
  r = await fetch(W + '/api/webhooks/brevo', { method: 'GET' }); (r.status === 405 ? ok : bad)('webhook', `GET -> ${r.status}`);
  for (const ev of [{ event: 'delivered', email: sch.principal_email }, { event: 'hard_bounce', email: 'nobody-qa@ilmchain.test' }, { event: 5, email: {} }]) { r = await post(W, '/api/webhooks/brevo', ev, { authorization: 'Bearer ' + SEC }); (r.s === 200 && /"updated":0/.test(r.t) ? ok : bad)('webhook', `single event ${JSON.stringify(ev).slice(0, 50)} updates nothing -> ${r.s} ${r.t}`); }
  r = await post(W, '/api/webhooks/brevo', [{ event: 'hard_bounce', email: 'nobody-qa@ilmchain.test' }], { authorization: 'Bearer ' + SEC }); info('webhook', `ARRAY payload (batch) -> ${r.s} ${r.t}`); (r.s === 200 ? ok : bad)('webhook', `batch array payload accepted (${r.s}; route code has Array.isArray but parseJsonBody rejects arrays)`);
  r = await post(W, '/api/webhooks/brevo', [null], { authorization: 'Bearer ' + SEC }); info('webhook', `array containing null -> ${r.s} ${r.t}`); (r.s < 500 ? ok : bad)('webhook', `null event element does not crash (${r.s})`);
  r = await post(W, '/api/webhooks/brevo?token=' + SEC, Array.from({ length: 150 }, () => ({ event: 'hard_bounce', email: 'nobody-qa@ilmchain.test' }))); info('webhook', `150 events (cap 100) with ?token -> ${r.s} ${r.t}`);
  // a bounce for a real row of a QA-Test school
  const ins = await sb.from('notification_logs').insert({ school_id: sch.id, channel: 'email', event_type: 'credentials', recipient: sch.principal_email, template_key: 'credentials', payload: {}, status: 'sent' }).select('id').single(); mine.push(ins.data.id);
  r = await post(W, '/api/webhooks/brevo', { event: 'hard_bounce', email: sch.principal_email.toUpperCase(), reason: '<img src=x onerror=1> mailbox does not exist ' + 'R'.repeat(300) }, { authorization: 'Bearer ' + SEC }); info('webhook', `hard_bounce -> ${r.s} ${r.t}`);
  const row = (await sb.from('notification_logs').select('status,error_message').eq('id', ins.data.id).single()).data; info('webhook', `row now: ${row.status} "${(row.error_message || '').slice(0, 60)}..." len=${(row.error_message || '').length}`); (row.status === 'failed' && /^Bounced:/.test(row.error_message) ? ok : bad)('webhook', 'bounce marks the matching row failed with Bounced: prefix');
  r = await post(W, '/api/webhooks/brevo', { event: 'hard_bounce', email: sch.principal_email }, { authorization: 'Bearer ' + SEC }); info('webhook', `second bounce for same recipient (row already failed) -> ${r.t}`);
  // role gate on the resend route (never as SA while a bounce exists)
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const anon = await br.newContext(); let x = await anon.request.post(W + `/api/super-admin/schools/${sch.id}/credentials`, { failOnStatusCode: false }); (x.status() === 401 ? ok : bad)('resend', `anonymous resend -> ${x.status()}`);
  x = await anon.request.post(W + `/api/super-admin/schools/not-a-uuid/credentials`, { failOnStatusCode: false }); info('resend', `anonymous bad id -> ${x.status()}`);
  const c = await br.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage();
  await p.goto(W + '/login', { waitUntil: 'networkidle' }); for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === process.env.QA_SUPERADMIN_EMAIL) break; } await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/, { timeout: 60000 });
  const apex = (await sb.from('schools').select('id').eq('slug', 'apex-public-school').single()).data; const g = await p.evaluate(async id => { const r = await fetch(`/api/super-admin/schools/${id}/credentials`, { method: 'POST' }); return { s: r.status, t: (await r.text()).slice(0, 100) }; }, apex.id); info('resend', `SA resend on a school with no bounce (Apex) -> ${g.s} ${g.t}`); (g.s === 409 ? ok : bad)('resend', 'no bounce -> 409, nothing sent');
  const bad1 = await p.evaluate(async () => { const r = await fetch('/api/super-admin/schools/not-a-uuid/credentials', { method: 'POST' }); return r.status; }); (bad1 === 400 ? ok : bad)('resend', `SA bad uuid -> ${bad1}`);
  // UI: banner in the school drawer (view only, Resend is NOT clicked)
  await p.goto(W + '/super-admin/schools', { waitUntil: 'networkidle' }); await p.waitForTimeout(5000); await p.locator('tr', { hasText: 'QA-Test School One' }).first().click(); await p.waitForTimeout(1500);
  const dtxt = (await p.locator('.drawer.open').innerText()).replace(/\s+/g, ' '); info('banner', `drawer mentions bounce: ${/bounce/i.test(dtxt)}; snippet: ${(dtxt.match(/.{0,60}ounce.{0,160}/i) || [''])[0]}`); await p.screenshot({ path: SHOTS + '/bounce-banner.png' });
  const xss = await p.evaluate(() => !!window.__x || document.querySelectorAll('.drawer.open img[src=x]').length); (xss ? bad : ok)('banner', 'bounce reason (<img onerror>) rendered as text, not HTML'); info('banner', `Resend control present: ${await p.locator('.drawer.open button:has-text("Resend")').count()} (NOT clicked: would run the mail path)`);
  await br.close();
  await sb.from('notification_logs').delete().in('id', mine); const logs1 = (await sb.from('notification_logs').select('id')).data.length; info('cleanup', `notification_logs ${logs0} -> ${logs1} (my inserted row deleted)`);
})();
