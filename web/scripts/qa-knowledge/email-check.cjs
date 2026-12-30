// Provider-events email check (read-only: sends nothing).
// Cross-checks the app's notification_logs (local Docker DB) against Brevo's delivery events.
// "sent" in notification_logs only means the provider API accepted the request; this script requires a real `delivered`.
// Usage (from web/): node scripts/qa-knowledge/email-check.cjs [--minutes=60] [--to=substring] [--expect=credentials,billing_status,password_reset]
// Keys are read from web/.env.staging.local (BREVO_API_KEY) and web/.env.local (local Supabase). Never printed; recipients are masked.
// Exit 1 on any FAIL. Finding labels: EMAIL-BOUNCED, EMAIL-NOT-DELIVERED, EMAIL-NO-PROVIDER-EVENT, EMAIL-LOG-FAILED, EMAIL-EXPECTED-MISSING.
const fs = require('fs'), path = require('path');
const arg = (k, d) => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=').slice(1).join('=') || d;
const MIN = +arg('minutes', 60), TO = arg('to', '').toLowerCase(), EXPECT = arg('expect', '').split(',').filter(Boolean);
function env(file) { const o = {}; try { fs.readFileSync(path.resolve(__dirname, '../../', file), 'utf8').split('\n').forEach(l => { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) o[m[1]] = m[2].replace(/^"|"$/g, '').trim(); }); } catch {} return o; }
const E = { ...env('.env.staging.local'), ...env('.env.local'), ...process.env };
const mask = e => String(e).replace(/^(..)[^@]*@/, '$1***@');
const url = E.NEXT_PUBLIC_SUPABASE_URL || '';
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) { console.error('REFUSED: Supabase URL is not the local Docker DB (' + url.replace(/^(https?:\/\/[^/:]+).*/, '$1') + ')'); process.exit(2); }
if (!E.BREVO_API_KEY) { console.error('REFUSED: no BREVO_API_KEY in web/.env.staging.local (provider events unavailable). Resend-only setups are not supported by this check.'); process.exit(2); }
const BAD = new Set(['hardBounces', 'softBounces', 'blocked', 'invalid', 'spam', 'error', 'deferred', 'unsubscribed']);
(async () => {
  const { createClient } = require('@supabase/supabase-js');
  const sb = createClient(url, E.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const since = new Date(Date.now() - MIN * 60000).toISOString();
  let q = sb.from('notification_logs').select('created_at,event_type,recipient,status,error_message').eq('channel', 'email').gte('created_at', since).order('created_at');
  const { data: logs, error } = await q;
  if (error) { console.error('DB:', error.message); process.exit(2); }
  const rows = (logs || []).filter(r => !TO || r.recipient.includes(TO));
  const days = Math.max(1, Math.ceil(MIN / 1440));
  const events = [];
  for (let off = 0; off < 1000; off += 100) {
    const r = await fetch(`https://api.brevo.com/v3/smtp/statistics/events?limit=100&offset=${off}&days=${days}&sort=desc`, { headers: { 'api-key': E.BREVO_API_KEY } });
    const j = await r.json().catch(() => ({}));
    if (!j.events) { console.error('BREVO:', j.message || r.status); process.exit(2); }
    events.push(...j.events); if (j.events.length < 100) break;
  }
  let fail = 0; const F = (t, m) => { fail++; console.log('FINDING EMAIL-' + t + ': ' + m); };
  console.log(`window=${MIN}min logs=${rows.length} brevoEvents=${events.length}`);
  for (const r of rows) {
    const t0 = new Date(r.created_at).getTime();
    const ev = events.filter(e => e.email.toLowerCase() === r.recipient && Math.abs(new Date(e.date).getTime() - t0) < 10 * 60000);
    const kinds = [...new Set(ev.map(e => e.event))];
    const tag = `${r.created_at.slice(11, 19)} ${r.event_type} -> ${mask(r.recipient)}`;
    if (r.status === 'failed') { F('LOG-FAILED', `${tag}: ${(r.error_message || '').slice(0, 120)}`); continue; }
    if (r.status === 'queued') { F('NOT-DELIVERED', `${tag}: queued (no provider key configured on the server)`); continue; }
    if (!ev.length) { F('NO-PROVIDER-EVENT', `${tag}: logged "sent" but Brevo has no event (wrong provider, or wait and re-run)`); continue; }
    const bad = kinds.filter(k => BAD.has(k));
    if (bad.length) { F('BOUNCED', `${tag}: ${bad.join(',')} - app logged "sent" but it did not arrive`); continue; }
    if (!kinds.includes('delivered')) { F('NOT-DELIVERED', `${tag}: events=${kinds.join(',')} (no delivered yet; re-run in a minute)`); continue; }
    console.log(`PASS ${tag}: ${kinds.join(',')}`);
  }
  for (const x of EXPECT) if (!rows.some(r => r.event_type === x)) F('EXPECTED-MISSING', `no "${x}" email logged in the last ${MIN} min (flow did not send, or not triggered)`);
  console.log(`SUMMARY email findings=${fail}`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
