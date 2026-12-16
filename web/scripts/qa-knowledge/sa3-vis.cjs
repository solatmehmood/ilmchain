// SA round-2/3 visual lens: every SA page x 8 widths. Screenshot per width, horizontal overflow, text-range overlap (clip aware), small hit targets,
// per-width geometry of the Schools table (slug vs plan price). Writes PNGs + one montage per page. Local DB only.
// Usage (from web/): SA_OUT=<dir> APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/sa3-vis.cjs [pages=csv] [widths=csv]
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs'); guard('sa3-vis');
const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW);
const OUT = process.env.SHOTS || '/tmp/ilmchain-qa/shots3'; fs.mkdirSync(OUT, { recursive: true });
const PAGES = (process.env.PAGES || 'overview,revenue,schools,plans,features,billing,deleted,guides,settings').split(',');
const ROUTE = { overview: '/super-admin', revenue: '/super-admin/revenue', schools: '/super-admin/schools', plans: '/super-admin/plans', features: '/super-admin/features', billing: '/super-admin/billing', deleted: '/super-admin/deleted', guides: '/super-admin/guides', settings: '/super-admin/settings' };
const WIDTHS = (process.env.WIDTHS || '375,768,1024,1280,1366,1440,1600,1920').split(',').map(Number);
const SCAN = () => {
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const clipOf = el => { let r = null; for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (/(hidden|auto|scroll|clip)/.test(s.overflowX + s.overflowY)) { const b = e.getBoundingClientRect(); r = r ? { l: Math.max(r.l, b.left), r: Math.min(r.r, b.right), t: Math.max(r.t, b.top), b: Math.min(r.b, b.bottom) } : { l: b.left, r: b.right, t: b.top, b: b.bottom }; } } return r; };
  const items = []; const w = document.createTreeWalker(document.querySelector('#content') || document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement; if (!el || !vis(el) || /^(SCRIPT|STYLE|OPTION)$/.test(el.tagName)) continue; const rg = document.createRange(); rg.selectNodeContents(n); const clip = clipOf(el);
    for (const r of rg.getClientRects()) { if (r.width < 2 || r.height < 2) continue; let l = r.left, rr = r.right, tt = r.top, bb = r.bottom; if (clip) { l = Math.max(l, clip.l); rr = Math.min(rr, clip.r); tt = Math.max(tt, clip.t); bb = Math.min(bb, clip.b); if (rr - l < 2 || bb - tt < 2) continue; } items.push({ t: t.slice(0, 30), l, r: rr, tt, bb, el }); } }
  const ov = []; for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const a = items[i], b = items[j]; if (a.el === b.el) continue; const iw = Math.min(a.r, b.r) - Math.max(a.l, b.l), ih = Math.min(a.bb, b.bb) - Math.max(a.tt, b.tt); if (iw > 3 && ih > 3) { const sm = Math.min((a.r - a.l) * (a.bb - a.tt), (b.r - b.l) * (b.bb - b.tt)); if (iw * ih > 0.2 * sm) ov.push(`"${a.t}" x "${b.t}" @${Math.round(a.l)},${Math.round(a.tt)}`); } }
  const sw = document.documentElement.scrollWidth, cw = document.documentElement.clientWidth;
  const small = [...document.querySelectorAll('#content button,#content a[href],#content [role=switch],#content input')].filter(vis).filter(e => { const r = e.getBoundingClientRect(); return (r.width < 24 || r.height < 24) && !(e.type === 'checkbox' || e.type === 'radio'); }).slice(0, 8).map(e => (e.getAttribute('aria-label') || e.title || e.textContent || e.tagName).trim().slice(0, 24) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  const cut = [...(document.querySelector('#content') || document.body).querySelectorAll('*')].filter(e => vis(e) && e.children.length === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 2 && /(hidden|clip)/.test(getComputedStyle(e).overflowX) && !/ellipsis/.test(getComputedStyle(e).textOverflow)).slice(0, 6).map(e => 'CUT:' + e.textContent.trim().slice(0, 30));
  return { overflow: sw - cw, ov: [...new Set(ov)].slice(0, 12), small, cut };
};
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  const c = await br.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); const errs = [];
  p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160))); p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 160))); p.on('response', r => { if (r.status() >= 400) errs.push(`HTTP ${r.status()} ${r.url().replace(L.APP, '')}`); });
  await p.goto(L.APP + '/login', { waitUntil: 'networkidle' });
  for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === process.env.QA_SUPERADMIN_EMAIL) break; }
  await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/, { timeout: 30000 });
  let findings = 0;
  for (const pg of PAGES) {
    for (const w of WIDTHS) {
      await p.setViewportSize({ width: w, height: w < 500 ? 812 : 900 }); await p.goto(L.APP + ROUTE[pg], { waitUntil: 'networkidle' }); await p.waitForTimeout(w === WIDTHS[0] ? 3500 : 2200);
      const r = await p.evaluate(SCAN); await p.screenshot({ path: path.join(OUT, `${pg}-${w}.png`), fullPage: true });
      const bad = r.overflow > 1 || r.ov.length || r.cut.length; if (bad) findings++;
      console.log(`${bad ? 'FINDING' : 'ok     '} ${pg} ${w}px overflow=${r.overflow} overlaps=${r.ov.length} ${r.ov.join(' ; ')} ${r.cut.join(' ')} small=[${r.small.join(', ')}]`);
    }
  }
  console.log(`CONSOLE/HTTP errors: ${errs.length}`); errs.slice(0, 15).forEach(e => console.log('  ' + e));
  console.log(`SUMMARY sa3-vis pages=${PAGES.length} widths=${WIDTHS.join(',')} findings=${findings} errors=${errs.length}`);
  await br.close();
})();
