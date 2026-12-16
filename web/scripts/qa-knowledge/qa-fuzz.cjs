// Generic UI field fuzzer (local DB only, fixtures only). Types standard bad values into every editable field of each target in
// fuzz-targets/<role>.json, saves, reloads, re-reads, and judges by rule. Output: rows for qa-gate (fuzz-<role>.json) + FINDING lines.
// Usage (from web/): ROLE=superadmin APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 [TARGETS=billing,plans] [FIELDS=max_per_target] node scripts/qa-knowledge/qa-fuzz.cjs
// Rules: NOT-SAVED-AS-TYPED (success toast, persisted != typed/trimmed) · ACCEPTED-INVALID (neg/huge/text persisted in a number field) · FALSE-SUCCESS (success toast with write >=400)
//        RAW-FIELD-NAME (snake_case/Capitalised_Field in toast/error) · MULTI-TOAST (>1 toast per save) · SILENT-DISABLED (Save disabled, no visible reason) · XSS-EXECUTED · NO-MAXLENGTH-TRUNCATED
// Tables listed in the target file are snapshotted first and restored at the end (so plan_configs/platform_settings end identical). Create-only drawers are skipped unless FUZZ_CREATE=1 (they add rows; QA-Test names only).
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs'); guard('qa-fuzz');
process.env.SA_OUT = process.env.SA_OUT || '/tmp/qa-fuzz'; fs.mkdirSync(process.env.SA_OUT, { recursive: true });
const L = require('./sa-lib.cjs'); const { sb } = L; const { chromium } = require(L.PW);
// Safety: the fuzzer writes protected rows (restored afterwards), so a fresh qa-db snapshot must exist (qa-run.cjs / `qa-db.cjs snapshot`) unless FUZZ_NO_SNAPSHOT=1.
{ const m = path.join(process.env.QA_DB_DIR || '/tmp/qa-db', 'snap.json'); let age = 1e9; try { age = Date.now() - new Date(JSON.parse(fs.readFileSync(m, 'utf8')).at).getTime(); } catch {} if (age > 12 * 3600e3 && process.env.FUZZ_NO_SNAPSHOT !== '1') { console.error('REFUSED: no fresh qa-db snapshot (<12h). Run: node scripts/qa-knowledge/qa-db.cjs snapshot  (or use qa-run.cjs)'); process.exit(2); } }
const ROLE = process.env.ROLE || 'superadmin'; const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'fuzz-targets', ROLE + '.json'), 'utf8'));
const ONLY = process.env.TARGETS ? process.env.TARGETS.split(',') : null; const OUTDIR = process.env.OUT || path.resolve(__dirname, '../../../docs/progress/qa');
const TEXT = [['empty', ''], ['spaces', '   '], ['one-char', 'x'], ['over-max', 'N'.repeat(300)], ['html', '<img src=x onerror=window.__fz=1>QA-Test'], ['unicode', 'QA-Test 😀 مدرسة'], ['padded', '  QA-Test Pad  ']];
const NUM = [['empty', ''], ['zero', '0'], ['negative', '-3'], ['decimal', '12.5'], ['huge', '1000000001'], ['sci', '1e15'], ['text', 'abc'], ['valid', '7']];
const EMAIL = [['empty', ''], ['bad', 'bad'], ['half', 'a@b'], ['valid', 'qa-fuzz@ilmchain.test']];
const SUCC = /(saved|updated|added|created|changed|applied)/i, RAW = /\b[a-z]+_[a-z_]+\b|\b[A-Z][a-z]+_[A-Z][a-z_]+\b/;
const results = []; let N = 0;
(async () => {
  const snaps = {}; for (const t of cfg.tables) { let q = sb.from(t.table).select('*'); if (t.match) for (const [k, v] of Object.entries(t.match)) q = q.eq(k, v); snaps[t.table] = (await q).data || []; }
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const writes = [];
  p.on('response', r => { if (r.request().method() !== 'GET' && /\/api\//.test(r.url())) writes.push(r.status()); });
  const toasts = () => p.evaluate(() => [...document.querySelectorAll('.toast')].map(e => e.innerText.trim().replace(/\s+/g, ' ')));
  for (let i = 0; i < 8; i++) { await p.goto(L.APP + '/login', { waitUntil: 'networkidle' }); await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForTimeout(3000); if (!/\/login/.test(p.url())) break; }
  const open = async (t) => { await p.goto(L.APP + t.url, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(900);
    if (t.opener) { const sc = t.opener.row ? p.locator('tbody tr', { hasText: t.opener.row }).first() : p.locator('#content'); const re = new RegExp('^\\s*(' + t.opener.button + ')', 'i'); const b = sc.locator('button').filter({ hasText: re }).first(); const bt = t.opener.row ? sc.locator(`button[title^="${t.opener.button}"]`).first() : null;
      if (bt && await bt.count()) await bt.click({ timeout: 4000 }).catch(() => {}); else await b.click({ timeout: 4000 }).catch(() => {}); await p.waitForTimeout(700); } };
  const fields = async (t) => p.$$eval(t.scope + ' input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([readonly]):not([disabled]),' + t.scope + ' textarea', (els) => els.map((e, i) => ({ i, name: e.name || e.id || e.placeholder || ('f' + i), type: e.tagName === 'TEXTAREA' ? 'text' : (e.type || 'text'), maxlength: e.maxLength > 0 ? e.maxLength : 0, label: ((e.closest('label') || e.parentElement || {}).textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), val: e.value })));
  for (const t of cfg.targets) {
    if (ONLY && !ONLY.includes(t.id)) continue; if (t.createOnly && process.env.FUZZ_CREATE !== '1') { results.push({ target: t.id, skipped: 'createOnly (set FUZZ_CREATE=1)' }); continue; }
    await open(t); const skipRe = t.skipFields ? new RegExp(t.skipFields, 'i') : null; const fl = (await fields(t)).filter(f => f.type !== 'search' && !/search/i.test(f.name + f.label) && f.type !== 'password' && !(skipRe && skipRe.test(f.name + ' ' + f.label))); console.log(`TARGET ${t.id}: ${fl.length} editable fields`);
    for (const f of fl) {
      const kind = /^(number)$/.test(f.type) || /student|limit|price|grace|days|amount|fee|count|duration/i.test(f.name + f.label) && f.type !== 'email' ? NUM : /email/i.test(f.type + f.name + f.label) ? EMAIL : TEXT;
      for (const [cn, v] of kind) {
        N++; await open(t); const loc = p.locator(t.scope + ' input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([readonly]):not([disabled]),' + t.scope + ' textarea').nth(f.i);
        const before = await loc.inputValue().catch(() => ''); if (f.type === 'number') await loc.evaluate((e, x) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, x); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v); else await loc.fill(v).catch(() => {}); // native setter: a plain e.value= is ignored by React's value tracker (earlier false 'saved' findings)
        await p.waitForTimeout(200); const saveRe = new RegExp('^\\s*(' + t.save + ')', 'i'); const sb2 = p.locator(t.scope + ' button, #savebar button, .savebar button').filter({ hasText: saveRe }).first();
        const w0 = writes.length; let toast = [], disabled = false, reason = '', after = null; const rec = { target: t.id, field: f.name, label: f.label, type: f.type, case: cn, typed: v.slice(0, 30), verdicts: [] };
        if (!(await sb2.count())) { rec.verdicts.push('NO-SAVE-BUTTON'); results.push(rec); continue; }
        disabled = await sb2.isDisabled().catch(() => false) || (await sb2.getAttribute('aria-disabled').catch(() => null)) === 'true';
        if (disabled) { reason = await p.locator(t.scope + ' .form-error, ' + t.scope + ' .hint, ' + t.scope + ' .err, ' + t.scope + ' [role=alert]').allInnerTexts().then(a => a.join(' ').trim()).catch(() => ''); if (!reason && cn !== 'valid' && !/^(empty|spaces)$/.test(cn) === false) rec.verdicts.push('SILENT-DISABLED'); else if (!reason) rec.verdicts.push('SILENT-DISABLED'); }
        else { await sb2.click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(900); toast = await toasts(); const inl = await p.locator(t.scope + ' .form-error').allInnerTexts().then(a => a.join(' ').trim()).catch(() => ''); rec.inline = inl;
          const status = writes.slice(w0); rec.writes = status.join(',');
          const succ = toast.some(x => SUCC.test(x) && !/error|must|invalid|cannot|failed/i.test(x)); rec.toasts = toast;
          if (toast.length > 1) rec.verdicts.push('MULTI-TOAST');
          if (toast.concat(inl).some(x => RAW.test(x))) rec.verdicts.push('RAW-FIELD-NAME');
          if (succ && status.some(s => s >= 400)) rec.verdicts.push('FALSE-SUCCESS');
          if (await p.evaluate(() => !!window.__fz)) rec.verdicts.push('XSS-EXECUTED');
          await open(t); const loc2 = p.locator(t.scope + ' input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([readonly]):not([disabled]),' + t.scope + ' textarea').nth(f.i); after = await loc2.inputValue().catch(() => null); rec.after = after;
          if (succ && !status.some(s => s >= 400) && after !== null && !(f.type === 'number' && cn === 'text' && after === '') && !(f.maxlength > 0 && v.length > f.maxlength && after.length <= f.maxlength)) { const exp = f.type === 'number' ? v.trim() : v.trim(); if (after !== exp && after.trim() !== exp && !(f.type === 'number' && Number(after) === Number(exp))) rec.verdicts.push('NOT-SAVED-AS-TYPED'); }
          if (f.type === 'number' && /^(negative|huge|sci|text|decimal)$/.test(cn) && after !== null && after !== before && after === v.trim()) rec.verdicts.push('ACCEPTED-INVALID');
          if (cn === 'over-max' && after !== null && after.length < v.length && succ && !(f.maxlength > 0 && after.length <= f.maxlength)) rec.verdicts.push('NO-MAXLENGTH-TRUNCATED'); }
        results.push(rec); if (rec.verdicts.length) console.log(`FINDING ${t.id}/${f.name} [${cn}] ${rec.verdicts.join(',')} typed=${JSON.stringify(rec.typed)} after=${JSON.stringify(rec.after)} toasts=${JSON.stringify(rec.toasts || [])}`);
      }
    }
  }
  // restore
  for (const t of cfg.tables) { const cur = (await (async () => { let q = sb.from(t.table).select('*'); if (t.match) for (const [k, v] of Object.entries(t.match)) q = q.eq(k, v); return q; })()).data || []; if (JSON.stringify(cur) !== JSON.stringify(snaps[t.table])) { console.log(`RESTORE ${t.table}: changed by fuzz, restoring ${snaps[t.table].length} rows`); for (const r of snaps[t.table]) await sb.from(t.table).upsert(r); } }
  const found = results.filter(r => r.verdicts && r.verdicts.length); fs.mkdirSync(OUTDIR, { recursive: true });
  fs.writeFileSync(path.join(OUTDIR, `fuzz-${ROLE}.json`), JSON.stringify({ role: ROLE, generatedAt: new Date().toISOString(), cases: N, findings: found, all: results }, null, 1));
  const by = {}; found.forEach(r => r.verdicts.forEach(v => by[v] = (by[v] || 0) + 1));
  console.log(`SUMMARY qa-fuzz ${ROLE}: cases=${N} findings=${found.length} ${JSON.stringify(by)} out=${OUTDIR}/fuzz-${ROLE}.json`); await br.close(); process.exit(found.length ? 1 : 0);
})().catch(e => { console.error('ERR', e.message); process.exit(2); });
