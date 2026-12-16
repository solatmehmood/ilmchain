// Direct PostgREST (RLS) probe as throwaway tenant users: what can a school user read/write outside their tenant? Read-only except rejected-write probes.
const L = require('./sa-lib.cjs'); const { createClient } = require(L.WEB + '/node_modules/@supabase/supabase-js');
(async () => {
  const I = L.ids();
  for (const r of ['group', 'admin', 'parent']) {
    const c = createClient(L.SUPA, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const { error } = await c.auth.signInWithPassword({ email: `qa-test-${r}@ilmchain.test`, password: L.TP }); if (error) { L.bad('rls', `login ${r}: ${error.message}`); continue; }
    for (const t of ['schools', 'profiles', 'campuses', 'platform_settings', 'notification_logs', 'plan_configs', 'students', 'academic_sessions']) {
      const x = await c.from(t).select('*'); const rows = x.data || []; const other = rows.filter(z => (z.school_id && z.school_id !== I.A.id) || (t === 'schools' && z.id !== I.A.id));
      (other.length === 0 ? L.ok : L.bad)('rls', `${r} reads ${t}: ${rows.length} rows, ${other.length} outside own tenant${x.error ? ' err ' + x.error.message : ''}`);
      if (t === 'platform_settings' && rows.length) L.bad('rls', `${r} can read platform_settings keys: ${rows.map(z => z.key).join(',')}`);
      if (t === 'notification_logs' && rows.length) L.bad('rls', `${r} can read notification_logs (${rows.length}) incl. other recipients`);
    }
    const w = await c.from('schools').update({ name: 'HACK' }).eq('id', I.A.id).select(); (w.data?.length ? L.bad : L.ok)('rls', `${r} update own school row -> ${w.data?.length ? 'ALLOWED' : 'blocked'} ${w.error?.message || ''}`);
    const w2 = await c.from('profiles').update({ role: 'superadmin' }).eq('id', I.U[r]).select(); const pr = (await L.sb.from('profiles').select('role').eq('id', I.U[r]).single()).data.role; (pr === r ? L.ok : L.bad)('rls', `${r} self-update role=superadmin -> DB role now ${pr}`); if (pr !== r) await L.sb.from('profiles').update({ role: r }).eq('id', I.U[r]);
    const w3 = await c.from('plan_configs').update({ monthly_fee_pkr: 1 }).eq('tier', 'Growth').select(); (w3.data?.length ? L.bad : L.ok)('rls', `${r} update plan_configs -> ${w3.data?.length ? 'ALLOWED' : 'blocked'}`);
    const w4 = await c.from('schools').update({ plan: 'Enterprise' }).eq('id', I.A.id).select(); (w4.data?.length ? L.bad : L.ok)('rls', `${r} escalate own school plan -> ${w4.data?.length ? 'ALLOWED' : 'blocked'}`);
  }
  const d = (await L.sb.from('schools').select('name,plan').eq('id', I.A.id).single()).data; L.info('rls', `school One after probes: ${JSON.stringify(d)}`);
  console.log('SUMMARY', JSON.stringify(L.res));
})();
