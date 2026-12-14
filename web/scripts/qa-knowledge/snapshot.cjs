// UI baseline snapshot: every interactive element per page per role (text, tag, action hooks, href, key computed styles).
// Usage: ROLE=<key|all> [UPDATE=1] [PAGES=a,b] node snapshot.cjs
//  - writes docs/qa-specs/<role>/<page>.json baseline (UPDATE=1 or when missing)
//  - otherwise diffs current UI vs baseline and prints STYLE/TEXT/ACTION/ADDED/REMOVED changes
const fs = require('fs'), path = require('path');
const dq = path.resolve(__dirname, '../design-qa');
process.env.ROLE = process.env.ROLE === 'all' ? '' : process.env.ROLE;
const keys = process.env.ROLE ? [process.env.ROLE] : ['superadmin','group','admin','accountant','teacher','parent'];
const OUT = path.resolve(__dirname, '../../../docs/qa-specs');
const STYLE = ['color','backgroundColor','fontSize','fontWeight','fontFamily','borderRadius','borderTopWidth','borderTopColor','paddingTop','paddingRight','height','opacity','boxShadow'];
const COLLECT = (STYLE) => {
  const sel = 'a[href],button,input,select,textarea,[role=button],[data-action],[onclick],[data-nav],[tabindex="0"]';
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const root = document.querySelector('#content') ;
  const regions = [['content', '#content'], ['sidebar', '#sidebar'], ['topbar', '.topbar'], ['bnav', '#bnav'], ['ticker', '#ticker']];
  const out = [];
  for (const [name, s] of regions) {
    const r = document.querySelector(s); if (!r) continue;
    r.querySelectorAll(sel).forEach((e, i) => {
      if (!vis(e) || e.id === 'sg-preview-role-nav') return;
      const cs = getComputedStyle(e), st = {};
      STYLE.forEach(k => st[k] = cs[k]);
      const attrs = {};
      for (const a of e.attributes) if (/^(data-|href$|type$|name$|placeholder$|title$|aria-label$|role$|disabled$)/.test(a.name) && a.name !== 'data-reactroot') attrs[a.name] = a.value.slice(0, 80);
      const label = (e.innerText || e.value || e.getAttribute('aria-label') || e.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      const icon = e.querySelector('svg') ? 'svg' : '';
      out.push({ region: name, key: name + '|' + e.tagName.toLowerCase() + '|' + (label || attrs['data-action'] || attrs.href || attrs.placeholder || 'idx' + i) + '|' + (attrs['data-action'] || ''), tag: e.tagName.toLowerCase(), cls: [...e.classList].filter(c => !['open','on','entering','show','swap','view-enter','hovering'].includes(c)).sort().join(' '), label, icon, attrs, style: st });
    });
  }
  return out;
};
(async () => {
  for (const key of keys) {
    process.env.ROLE = key;
    delete require.cache[require.resolve(dq + '/roles.cjs')];
    const { PW, R, APP, appLogin, appUrl } = require(dq + '/roles.cjs');
    // app-only pages and settings have no design page but still need a baseline
    const extra = { ...(R.appOnly || {}), settings: R.base + '/settings' };
    const { chromium } = require(PW);
    const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
    for (const vp of [{ n: 'desktop', w: 1440, h: 900 }, { n: 'mobile', w: 375, h: 812 }]) {
      const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h } });
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', e => errs.push('pageerror ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push('console ' + m.text().slice(0, 120)); });
      await appLogin(page);
      const ids = (process.env.PAGES ? process.env.PAGES.split(',') : [...Object.keys(R.pages), ...Object.keys(extra)]);
      for (const id of ids) {
        await page.goto(extra[id] ? APP + extra[id] : appUrl(id), { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
        await page.waitForTimeout(800);
        const cur = await page.evaluate(COLLECT, STYLE);
        const dir = path.join(OUT, key); fs.mkdirSync(dir, { recursive: true });
        const f = path.join(dir, `${id}.${vp.n}.json`);
        if (process.env.UPDATE || !fs.existsSync(f)) {
          fs.writeFileSync(f, JSON.stringify({ role: key, page: id, route: extra[id] || R.base + R.pages[id], viewport: vp.n, count: cur.length, elements: cur }, null, 1));
          console.log(`BASELINE ${key}/${id} ${vp.n}: ${cur.length} elements`);
        } else {
          const base = JSON.parse(fs.readFileSync(f, 'utf8')).elements, bm = new Map(base.map(e => [e.key, e])), cm = new Map(cur.map(e => [e.key, e]));
          let n = 0; const say = (...a) => { n++; console.log(`DIFF ${key}/${id} ${vp.n}:`, ...a); };
          for (const [k, e] of cm) { const o = bm.get(k); if (!o) { say('ADDED', k); continue; }
            if (o.cls !== e.cls) say('CLASS', k, o.cls, '->', e.cls);
            if (o.icon !== e.icon) say('ICON', k, o.icon, '->', e.icon);
            if (JSON.stringify(o.attrs) !== JSON.stringify(e.attrs)) say('ACTION/ATTR', k, JSON.stringify(o.attrs), '->', JSON.stringify(e.attrs));
            for (const s of STYLE) if (o.style[s] !== e.style[s]) say('STYLE', k, s, o.style[s], '->', e.style[s]); }
          for (const [k] of bm) if (!cm.has(k)) say('REMOVED', k);
          console.log(`${n ? 'FAIL' : 'OK'} ${key}/${id} ${vp.n}: ${cur.length} elements, ${n} diffs`);
        }
      }
      errs.forEach(e => console.log('TELEMETRY', key, vp.n, e));
      await ctx.close();
    }
    await b.close();
  }
})();
