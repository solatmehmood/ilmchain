// Deletes exactly the records listed in the run's ids.json (QA-Test tenants + users) and verifies nothing of them remains.
const L = require('./sa-lib.cjs'); const { sb } = L;
(async () => {
  const I = L.ids();
  for (const id of I.schools) { await sb.from('platform_settings').delete().in('key', [`school_extra:${id}`, `ptms:${id}`]); const r = await sb.from('schools').delete().eq('id', id); console.log('school', id.slice(0, 8), r.error?.message || 'deleted'); }
  for (const id of I.users) { await sb.from('profiles').delete().eq('id', id); const r = await sb.auth.admin.deleteUser(id); console.log('user', id.slice(0, 8), r.error?.message || 'deleted'); }
  const left = { schools: (await sb.from('schools').select('id,name').in('id', I.schools)).data.length, campuses: (await sb.from('campuses').select('id').in('school_id', I.schools)).data.length, profiles: (await sb.from('profiles').select('id').in('id', I.users)).data.length, qaNamed: (await sb.from('schools').select('name').ilike('name', 'QA-Test%')).data.length, qaEmails: (await sb.from('profiles').select('email').ilike('email', 'qa-test-%')).data.length, sessions: (await sb.from('academic_sessions').select('id').in('school_id', I.schools)).data.length };
  console.log('LEFT', JSON.stringify(left));
  const all = await sb.auth.admin.listUsers({ perPage: 200 }); console.log('auth users left with qa-test-:', all.data.users.filter(u => /^qa-test-/.test(u.email)).length, ' total auth users:', all.data.users.length);
  console.log('remaining schools:', (await sb.from('schools').select('name,deleted_at')).data.map(s => s.name + (s.deleted_at ? '(deleted)' : '')).join(', '));
  const st = await sb.storage.from('logos').list(I.A?.id || 'x'); console.log('logos objs for QA school:', st.data?.length ?? 'n/a');
})();
