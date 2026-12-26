// Removes every payment screenshot under one school's folder (bucket `receipts`).
async function removeFolder(sb, prefix) {
  const { data, error } = await sb.storage.from('receipts').list(prefix, { limit: 1000 });
  if (error) throw new Error(error.message);
  let n = 0;
  for (const f of data) {
    const at = `${prefix}/${f.name}`;
    if (!f.id) n += await removeFolder(sb, at);
    else { const r = await sb.storage.from('receipts').remove([at]); if (r.error) throw new Error(r.error.message); n++; }
  }
  return n;
}
module.exports = { removeFolder };
