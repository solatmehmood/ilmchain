// Layout audit: finds visible defects that baseline/design diffs cannot (they compare structure, not appearance).
// Usage: ROLE=<key|all> [APP_URL=...] [PAGES=a,b] [WIDTHS=375,1440] [SHOTS=<dir>] [FORBID="Name,Other"] node layout-audit.cjs
//   FINDING = must be fixed or reported. INFO = sideways scroll below 1024px, judge by eye.
//   SHOTS    saves viewport-sized frames (scrolling down the page) to open one by one with the Read tool.
//   PROBE=1  signed in as a tenant created for this run: any upcoming-ticker content is a leak.
//   FORBID   names that must not appear (other tenants), for a run signed in as a new probe school.
// Exit code 1 when there is at least one FINDING.
const fs = require('fs'), path = require('path');
const dq = path.resolve(__dirname, '../design-qa');
const keys = process.env.ROLE && process.env.ROLE !== 'all' ? [process.env.ROLE] : ['superadmin', 'group', 'admin', 'accountant', 'teacher', 'parent'];
const WIDTHS = (process.env.WIDTHS || '375,768,1024,1280,1366,1440,1920').split(',').map(Number);
const FORBID = (process.env.FORBID || '').split(',').map(s => s.trim()).filter(Boolean);
const SHOTS = process.env.SHOTS;

const AUDIT = ({ width, forbid, probe }) => {
  const out = [];
  const root = document.querySelector('#content');
  if (!root) return [['FINDING', 'NO-CONTENT', 'page has no #content']];
  const add = (check, msg, level = 'FINDING') => out.push([level, check, msg]);
  const box = e => e.getBoundingClientRect();
  const seen = e => { const r = box(e), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const name = e => `${e.tagName.toLowerCase()}${e.classList.length ? '.' + [...e.classList].slice(0, 3).join('.') : ''} "${(e.innerText || e.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 40)}"`;
  const all = [...root.querySelectorAll('*')].filter(e => !e.ownerSVGElement && seen(e));

  // 1. Tables/containers scrolled sideways: row actions end up off screen. The page itself shows no overflow.
  for (const e of all) {
    const hidden = e.scrollWidth - e.clientWidth;
    if (hidden > 2 && /auto|scroll|hidden/.test(getComputedStyle(e).overflowX) && e.querySelector('table,button,a[href]'))
      add('CLIPPED-X', `${name(e)} hides ${hidden}px`, width >= 1024 ? 'FINDING' : 'INFO');
  }
  const doc = document.documentElement;
  if (doc.scrollWidth - doc.clientWidth > 1) add('PAGE-OVERFLOW', `page is ${doc.scrollWidth - doc.clientWidth}px wider than the screen`);

  // 2. Button/badge labels that do not fit their own box.
  for (const e of all.filter(e => e.matches('button,.btn,[class*=badge],[class*=chip],[class*=pill]'))) {
    const dy = e.scrollHeight - e.clientHeight, dx = e.scrollWidth - e.clientWidth;
    if (e.clientHeight && (dy > 3 || dx > 3) && !e.querySelector('table')) add('CLIPPED-LABEL', `${name(e)} overflows by ${Math.max(dx, dy)}px`);
  }

  // 3. Avatar/logo/name in a table column must start on one line (no zigzag).
  for (const t of root.querySelectorAll('table')) {
    const cols = {};
    for (const tr of t.querySelectorAll('tbody tr')) [...tr.cells].forEach((td, i) => {
      // measure the content, not the full-width wrapper: centred content moves inside a fixed box
      const m = td.querySelector('.person > *, .avatar, img, [class*=crest]');
      if (m && seen(m)) (cols[i] ??= []).push(Math.round(box(m).left));
    });
    for (const [i, xs] of Object.entries(cols)) if (xs.length > 1 && Math.max(...xs) - Math.min(...xs) > 2)
      add('ZIGZAG-COLUMN', `column ${+i + 1} "${t.querySelectorAll('thead th')[i]?.innerText || ''}" starts between x=${Math.min(...xs)} and x=${Math.max(...xs)}`);
  }

  // 4. Icon drawn over the text/placeholder of an input.
  for (const inp of all.filter(e => e.tagName === 'INPUT' && !['checkbox', 'radio', 'file', 'hidden'].includes(e.type))) {
    const ib = box(inp), textStart = ib.left + parseFloat(getComputedStyle(inp).paddingLeft);
    for (const svg of inp.parentElement.querySelectorAll(':scope > svg, :scope > span > svg')) {
      const s = box(svg);
      if (s.width && s.left < ib.left + ib.width / 2 && s.right > textStart + 1 && s.bottom > ib.top && s.top < ib.bottom)
        add('ICON-OVER-TEXT', `${name(inp)} icon covers ${Math.round(s.right - textStart)}px of the text`);
    }
  }

  // 5. Badge touching the value next to it.
  for (const b of all.filter(e => e.matches('[class*=badge],[class*=chip],[class*=pill]'))) {
    const r = box(b);
    for (const sib of [b.previousSibling, b.nextSibling]) {
      if (!sib || !sib.textContent.trim()) continue;
      const rg = document.createRange(); rg.selectNodeContents(sib);
      const q = rg.getBoundingClientRect();
      if (!q.width || q.top >= r.bottom || q.bottom <= r.top) continue;
      const gap = Math.max(q.left - r.right, r.left - q.right);
      if (gap < 4) add('TOUCHING', `${name(b)} is ${Math.round(gap)}px from "${sib.textContent.trim().slice(0, 30)}"`);
    }
  }

  // 5b. Badge crowding the line of text under it.
  for (const b of all.filter(e => e.matches('[class*=badge],[class*=pill]'))) {
    // inside a table only the badge's own cell counts: other cells can hold ellipsised text whose box runs on
    const r = box(b), scope = b.closest('td') || b.parentElement?.parentElement;
    if (!scope) continue;
    const walk = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (b.contains(n) || !n.textContent.trim()) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const q = rg.getBoundingClientRect();
      if (!q.width || q.top < r.top + r.height / 2 || q.left >= r.right || q.right <= r.left) continue;
      if (q.top - r.bottom < 2) { add('CROWDED-BELOW', `${name(b)} is ${Math.round(q.top - r.bottom)}px above "${n.textContent.trim().slice(0, 30)}"`); break; }
    }
  }

  // 6. Icon box not centred against the text beside it.
  for (const e of all) {
    const k = [...e.children].filter(seen);
    if (k.length < 2 || !/flex/.test(getComputedStyle(e).display) || getComputedStyle(e).flexDirection !== 'row') continue;
    const [a, b] = k.map(box);
    if (a.width <= 48 && a.height <= 48 && k[0].querySelector('svg') && !k[0].innerText.trim() && b.height > a.height && b.height < 90 && b.left >= a.right) {
      const off = Math.round(Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2));
      if (off > 4) add('ICON-OFFCENTRE', `${name(e)} icon is ${off}px off the middle of its text`);
    }
  }

  // 7. Chart labels crowding each other or leaving the plot.
  for (const svg of root.querySelectorAll('svg')) {
    if (box(svg).width < 200) continue;
    const scale = box(svg).width / (svg.viewBox.baseVal?.width || box(svg).width);
    const marks = [...svg.querySelectorAll('text')].filter(t => t.textContent.trim() && seen(t)).map(t => {
      const tag = t.parentElement !== svg && t.parentElement.querySelector(':scope > rect');
      return { t: t.textContent.trim(), tag: !!tag, r: box(tag || t) };
    });
    const lines = [...svg.querySelectorAll('line')].map(box).filter(r => r.width > box(svg).width / 2);
    const right = lines.length ? Math.max(...lines.map(r => r.right)) : box(svg).right;
    marks.forEach((m, i) => {
      if (m.r.right > right + 4) add('CHART-OUTSIDE', `"${m.t}" sticks ${Math.round(m.r.right - right)}px past the plot`);
      if (m.tag && [...svg.querySelectorAll('line')].some(l => { const q = box(l), c = (m.r.top + m.r.bottom) / 2; return q.width > box(svg).width / 2 && Math.abs(q.top - c) < 3 * scale; }))
        add('CHART-TAG-ON-LINE', `"${m.t}" tag is drawn on top of a line`);
      for (const n of marks.slice(i + 1)) {
        const gx = Math.max(n.r.left - m.r.right, m.r.left - n.r.right), gy = Math.max(n.r.top - m.r.bottom, m.r.top - n.r.bottom);
        if (gx < 6 * scale && gy < 0) add('CHART-CROWD', `"${m.t}" and "${n.t}" are ${Math.round(Math.max(gx, 0))}px apart`);
      }
    });
  }

  // 8. A period named in a filter must match the period named in headings/captions.
  const periods = [...root.querySelectorAll('select')].map(s => s.selectedOptions[0]?.text.match(/\((\d+) ?Mo\)/i)?.[1]).filter(Boolean);
  const captions = [...root.innerText.matchAll(/\b(\d+)[- ]month\b/gi)].map(m => m[1]);
  for (const p of periods) for (const c of captions) if (p !== c) add('LABEL-DATA', `filter says ${p} months, caption says ${c}-month`);

  // 9. Another tenant's name visible.
  for (const f of forbid) { const n = document.body.innerText.split(f).length - 1; if (n) add('TENANT-LEAK', `"${f}" appears ${n} time(s)`); }

  // 10. A brand-new tenant has no events yet, so anything in the upcoming ticker is another tenant's or demo data.
  if (probe) { const t = document.querySelector('#ticker')?.innerText.replace(/\s+/g, ' ').replace(/^ *upcoming */i, '').trim(); if (t) add('TENANT-DATA', `ticker on a new tenant shows "${t.slice(0, 80)}"`); }

  return [...new Map(out.map(x => [x.join('|'), x])).values()];
};

(async () => {
  let findings = 0, screens = 0;
  for (const key of keys) {
    process.env.ROLE = key;
    delete require.cache[require.resolve(dq + '/roles.cjs')];
    const { PW, R, APP, appLogin } = require(dq + '/roles.cjs');
    const { chromium } = require(PW);
    const pages = { ...R.pages, ...Object.fromEntries(Object.entries(R.appOnly || {}).map(([k, v]) => [k, v.slice(R.base.length)])), settings: '/settings' };
    const ids = process.env.PAGES ? process.env.PAGES.split(',') : Object.keys(pages);
    const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
    for (const width of WIDTHS) {
      const ctx = await b.newContext({ viewport: { width, height: width < 500 ? 812 : 900 }, reducedMotion: 'reduce' });
      const page = await ctx.newPage();
      const errs = []; page.on('pageerror', e => errs.push(e.message.slice(0, 120))); page.on('console', m => m.type() === 'error' && !m.text().startsWith('Failed to load resource') && errs.push(m.text().slice(0, 120)));
      page.on('response', r => r.status() >= 400 && errs.push(`HTTP ${r.status()} ${r.url().replace(APP, '')}`));
      await appLogin(page);
      for (const id of ids) {
        await page.goto(APP + R.base + pages[id], { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
        await page.waitForSelector('#content', { timeout: 30000 }).catch(() => {});
        await page.waitForTimeout(1500); // count-up numbers and chart animations settle
        screens++;
        for (const [level, check, msg] of await page.evaluate(AUDIT, { width, forbid: FORBID, probe: !!process.env.PROBE })) {
          if (level === 'FINDING') findings++;
          console.log(`${level} ${key}/${id} ${width}: ${check} ${msg}`);
        }
        if (SHOTS) {
          fs.mkdirSync(SHOTS, { recursive: true });
          const [total, h] = await page.evaluate(() => [document.documentElement.scrollHeight, innerHeight]);
          for (let y = 0, n = 1; y < total && n <= 6; y += h - 120, n++) {
            await page.evaluate(y => scrollTo(0, y), y);
            await page.waitForTimeout(200);
            await page.screenshot({ path: path.join(SHOTS, `${key}-${id}-${width}-${n}.png`) });
          }
        }
      }
      [...new Set(errs)].forEach(e => { findings++; console.log(`FINDING ${key} ${width}: CONSOLE ${e}`); });
      await ctx.close();
    }
    await b.close();
  }
  console.log(`SUMMARY screens=${screens} findings=${findings} widths=${WIDTHS.join(',')} roles=${keys.join(',')}`);
  process.exit(findings ? 1 : 0);
})();
