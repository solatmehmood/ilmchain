// Local, dev server on :3012 started with EMAIL_DRY_RUN=1 CRON_SECRET=local-test. Four temporary schools, one per billing stage; removed after.
const fs = require('fs'), path = require('path'); const W = path.resolve(__dirname, '../..');
const env = {}; for (const l of fs.readFileSync(W + '/.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
if (!/127\.0\.0\.1|localhost/.test(env.NEXT_PUBLIC_SUPABASE_URL)) throw new Error('local only');
const { createClient } = require(W + '/node_modules/@supabase/supabase-js'); const S = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
(async () => {
  const ids = []; let failed = 0, saved = null, touched = false; const check = (ok, n) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + n); };
  const run = (secret = 'local-test') => fetch('http://127.0.0.1:3012/api/cron/billing-emails', { headers: { authorization: 'Bearer ' + secret } });
  try {
    const want = [['before', 2, 'billing_reminder'], ['due', 0, 'billing_due'], ['overdue', -2, 'billing_overdue'], ['locked', -6, 'billing_locked']];
    for (const [key, offset] of want) ids.push(must(await S.from('schools').insert({ name: 'QA Bill ' + key, slug: 'qa-bill-' + key, status: 'Active', principal_email: `qa-bill-${key}@example.com`, monthly_fee_pkr: 5000, next_invoice_date: day(offset) }).select('id').single()).id);
    check((await run('wrong')).status === 403, 'wrong secret refused');
    const first = await run(); console.log(' first run', first.status, JSON.stringify(await first.json()));
    const logs = async () => must(await S.from('notification_logs').select('school_id,event_type,status,payload').in('school_id', ids));
    const count = (a, i) => a.filter(x => x.school_id === ids[i]).map(x => x.event_type + '/' + x.status);
    let a = await logs();
    check(a.length === 2 && count(a, 0)[0] === 'billing_reminder/queued' && count(a, 2)[0] === 'billing_overdue/queued', 'defaults: reminder and overdue go; due and sign-in-stopped are off (' + a.map(x => x.event_type) + ')');
    // Switch the two off-by-default e-mails on, then put the saved settings back.
    saved = must(await S.from('platform_settings').select('value').eq('key', 'billing_emails').maybeSingle());
    const mail = (on) => ({ on, subject: '{{school_name}} {{due_date}}', body: 'Test {{amount}} {{logout_date}}' });
    must(await S.from('platform_settings').upsert({ key: 'billing_emails', value: { remindDaysBefore: 2, senderName: '', senderEmail: '', replyTo: '', emails: { before: mail(true), due: mail(true), overdue: mail(true), locked: mail(true) } } }, { onConflict: 'key' }));
    touched = true;
    await run(); a = await logs();
    want.forEach(([key, , event], i) => check(count(a, i).join() === event + '/queued', `${key}: exactly one ${event} (${count(a, i)})`));
    await run(); check((await logs()).length === 4, 'another run the same day sends nothing again');
  } catch (e) { failed++; console.log('CRASH', e.message); } finally {
    if (touched) await (saved ? S.from('platform_settings').update({ value: saved.value }).eq('key', 'billing_emails') : S.from('platform_settings').delete().eq('key', 'billing_emails'));
    if (ids.length) { await S.from('notification_logs').delete().in('school_id', ids); const d = await S.from('schools').delete().in('id', ids); console.log('cleanup', d.error?.message || 'ok'); }
  }
  console.log(failed ? failed + ' FAILED' : 'ALL PASS');
})();
