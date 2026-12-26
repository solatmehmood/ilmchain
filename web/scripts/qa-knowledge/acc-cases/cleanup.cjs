// Deletes only the throwaway qa-acc school, its users and its payment screenshots.
const { sb, must, SLUG } = require('./lib.cjs');
(async () => {
  const s = must(await sb.from('schools').select('id').eq('slug', SLUG).maybeSingle(), 'school');
  if (!s) return console.log('nothing to remove');
  await require('./storage.cjs').removeFolder(sb, s.id);
  const users = must(await sb.from('profiles').select('id').eq('school_id', s.id), 'users');
  must(await sb.from('schools').delete().eq('id', s.id), 'delete school');
  for (const u of users) await sb.auth.admin.deleteUser(u.id);
  console.log('removed school and', users.length, 'users');
})().catch((e) => { console.error('CLEANUP FAIL', e.message); process.exit(1); });
