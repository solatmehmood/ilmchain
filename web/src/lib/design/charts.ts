import { appDate } from "@/lib/config/demoDate";
// Verbatim port of the design-preview chart helpers (colChart, lineChart, axisY,
// barPath, niceMax, shortNum, tipAttr) from super-admin-locked.html.
// Returns inner SVG markup; render inside <div className="chart">.

export const SER = { a: "#162B4D", b: "#2563EB" };
/** Design dimmed bar colour (unselected month). */
export const SER_DIM = "#C9D8F5";

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function niceMax(v: number): number {
  if (v <= 0) return 1;
  const m = Math.pow(10, Math.floor(Math.log10(v)));
  for (const k of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (k * m >= v) return k * m;
  return 10 * m;
}
export const shortNum = (v: number) =>
  v >= 1e6 ? Math.round(v / 1e5) / 10 + "M" : v >= 1000 ? Math.round(v / 1000) + "k" : String(Math.round(v * 10) / 10);

export type TipRow = [string, string, string];
export const tipHTML = (title: string, rows: TipRow[]) =>
  `<b>${title}</b>${rows.map(([c, l, v]) => `<span class="tr">${c ? `<i style="background:${c}"></i>` : ""}${l}<strong>${v}</strong></span>`).join("")}`;
export const tipAttr = (title: string, rows: TipRow[]) => `data-tip="${esc(tipHTML(title, rows))}"`;

function barPath(x: number, y: number, w: number, h: number, r = 4): string {
  if (h <= 0) return "";
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
function axisY(top: number, padL: number, VW: number, padR: number, y: (v: number) => number, tickFmt: (v: number) => string) {
  let g = '<g class="ch-grid">';
  for (let t = 0; t <= 4; t++) {
    const v = (top * t) / 4, yy = y(v);
    g += `<line x1="${padL}" x2="${VW - padR}" y1="${yy}" y2="${yy}" ${t === 0 ? 'class="base"' : ""}/><text x="${padL - 8}" y="${yy + 4}" text-anchor="end">${tickFmt(v)}</text>`;
  }
  return g + "</g>";
}

export interface ColSeries { name: string; color: string; data: number[] }
export interface ColChartOpts {
  labels: string[];
  series: ColSeries[];
  h?: number;
  fmt?: (v: number) => string;
  tickFmt?: (v: number) => string;
  stacked?: boolean;
  track?: number[] | null;
  tips?: (i: number) => string;
  aria?: string;
  valueLabels?: (i: number, j: number) => string | null | undefined;
  int?: boolean;
  barColor?: (i: number, j: number) => string;
  hitAttrs?: (i: number) => string;
}

/** Returns `<svg …>` markup (the design wraps it in `<div class="chart">`). */
export function colChart(o: ColChartOpts & { w?: number }): string {
  const { labels, series, h = 220, fmt = (v: number) => String(v), tickFmt = shortNum, stacked = false, track = null, tips, aria, valueLabels, int = false, barColor, hitAttrs } = o;
  const VW = o.w ?? 560, padL = 44, padR = 8, padT = 18, padB = 28, pw = VW - padL - padR, ph = h - padT - padB, n = labels.length;
  const totals = labels.map((_, i) => (stacked ? series.reduce((a, s) => a + s.data[i], 0) : Math.max(...series.map((s) => s.data[i]))));
  const rawTop = Math.max(1, ...totals, ...(track || [0]));
  const top = int ? Math.max(4, Math.ceil(rawTop / 4) * 4) : niceMax(rawTop);
  const y = (v: number) => padT + ph - (v / top) * ph, gw = pw / n, k = stacked ? 1 : series.length;
  const bw = Math.min(stacked ? 34 : 22, (gw * 0.64 - (k - 1) * 2) / k);
  let marks = "";
  labels.forEach((lab, i) => {
    const gx = padL + gw * i + gw / 2,
      tip = tips ? tips(i) : tipAttr(lab, series.map((s) => [s.color, s.name, fmt(s.data[i])] as TipRow));
    if (track) {
      const ty = y(track[i]);
      marks += `<path class="ch-track" d="${barPath(gx - bw / 2 - 3, ty, bw + 6, padT + ph - ty, 5)}"/>`;
    }
    if (stacked) {
      let base = padT + ph;
      const nz = series.map((s) => s.data[i]).map((v, j) => [v, j]).filter(([v]) => v > 0),
        lastJ = nz.length ? nz[nz.length - 1][1] : -1;
      series.forEach((s, j) => {
        const v = s.data[i];
        if (!v) return;
        const hh = (v / top) * ph, gap = j === lastJ ? 0 : 2;
        marks +=
          j === lastJ
            ? `<path class="ch-bar" ${tip} fill="${s.color}" d="${barPath(gx - bw / 2, base - hh, bw, hh - gap + gap)}" style="animation-delay:${i * 40}ms"/>`
            : `<rect class="ch-bar" ${tip} fill="${s.color}" x="${gx - bw / 2}" y="${base - hh + 2}" width="${bw}" height="${Math.max(0, hh - 2)}" style="animation-delay:${i * 40}ms"/>`;
        base -= hh;
      });
    } else {
      series.forEach((s, j) => {
        const v = s.data[i], x = gx - (k * bw + (k - 1) * 2) / 2 + j * (bw + 2);
        marks += `<path class="ch-bar" ${tip} fill="${barColor ? barColor(i, j) : s.color}" d="${barPath(x, y(v), bw, padT + ph - y(v))}" style="animation-delay:${i * 50 + j * 30}ms"/>`;
        const vl = valueLabels ? valueLabels(i, j) : null;
        if (vl) marks += `<text class="ch-label" x="${x + bw / 2}" y="${y(totals[i]) - 6}" text-anchor="middle">${vl}</text>`;
      });
    }
    marks += `<rect class="ch-hit" ${tip} ${hitAttrs ? hitAttrs(i) : ""} x="${padL + gw * i}" y="${padT}" width="${gw}" height="${ph}"/>`;
    marks += `<text class="ch-xl" x="${gx}" y="${h - 8}" text-anchor="middle">${esc(lab)}</text>`;
  });
  return `<svg viewBox="0 0 ${VW} ${h}" role="img" aria-label="${esc(aria || "")}">${axisY(top, padL, VW, padR, y, tickFmt)}${marks}</svg>`;
}

export interface LinePoint { l: string; v: number; full?: string; name?: string; extra?: TipRow[] }
export interface LineReg { xs: number[]; ys: number[]; pts: LinePoint[]; fmt: (v: number) => string; VW: number; h: number; color: string }
/** Hover registry for line charts, keyed by chart id (design CH_REG). */
export const CH_REG: Record<string, LineReg> = {};

export function lineChart(
  id: string,
  o: { pts: LinePoint[]; w?: number; h?: number; min?: number; max?: number; fmt?: (v: number) => string; tickFmt?: (v: number) => string; target?: number; targetLabel?: string; aria?: string; color?: string }
): string {
  const { pts, h = 220, min = 0, max, fmt = (v: number) => String(v), tickFmt = (v: number) => String(v), target, targetLabel = "Target", aria, color = SER.a } = o;
  const VW = o.w ?? 560, padL = 44, padR = 46, padT = 18, padB = 28, pw = VW - padL - padR, ph = h - padT - padB, n = pts.length;
  const top = max ?? niceMax(Math.max(...pts.map((p) => p.v))), lo = min;
  const x = (i: number) => padL + (n === 1 ? pw / 2 : (i * pw) / (n - 1)), y = (v: number) => padT + ph - ((v - lo) / (top - lo)) * ph;
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
  const area = `${d}L${x(n - 1)},${padT + ph}L${x(0)},${padT + ph}Z`;
  let grid = '<g class="ch-grid">';
  for (let t = 0; t <= 4; t++) {
    const v = lo + ((top - lo) * t) / 4, yy = y(v);
    grid += `<line x1="${padL}" x2="${VW - padR}" y1="${yy}" y2="${yy}" ${t === 0 ? 'class="base"' : ""}/><text x="${padL - 8}" y="${yy + 4}" text-anchor="end">${tickFmt(v)}</text>`;
  }
  grid += "</g>";
  const step = Math.max(1, Math.ceil(n / 6));
  let xl = "";
  pts.forEach((p, i) => {
    if (i % step === 0 || i === n - 1)
      xl += `<text class="ch-xl" x="${x(i)}" y="${h - 8}" text-anchor="${i === n - 1 ? "end" : i === 0 ? "start" : "middle"}">${esc(p.l)}</text>`;
  });
  const tgW = target != null ? Math.round(22 + (targetLabel + " " + tickFmt(target)).length * 6.2) : 0;
  const tgLine = target != null ? `<line class="ch-target" x1="${padL}" x2="${VW - padR}" y1="${y(target)}" y2="${y(target)}"/>` : "";
  const tgTag =
    target != null
      ? `<g class="ch-tg"><rect x="${padL + 6}" y="${y(target) - 24}" width="${tgW}" height="20" rx="6"/><text x="${padL + 6 + tgW / 2}" y="${y(target) - 10}" text-anchor="middle">${targetLabel} ${tickFmt(target)}</text></g>`
      : "";
  const last = pts[n - 1];
  // Approved fix over the design: the end label is right-anchored so it cannot leave the card.
  const fromAbove = n > 1 && pts[n - 2].v > last.v;
  CH_REG[id] = { xs: pts.map((_, i) => x(i)), ys: pts.map((p) => y(p.v)), pts, fmt, VW, h, color };
  return `<svg viewBox="0 0 ${VW} ${h}" role="img" aria-label="${esc(aria || "")}">${grid}${tgLine}
    <path class="ch-area" d="${area}" fill="${color}"/><path class="ch-line" d="${d}" stroke="${color}" pathLength="1"/>${tgTag}
    <circle class="ch-end" cx="${x(n - 1)}" cy="${y(last.v)}" r="4.5" fill="${color}"/><text class="ch-label" x="${x(n - 1)}" y="${y(last.v) + (fromAbove ? 20 : -10)}" text-anchor="end">${fmt(last.v)}</text>
    <line class="ch-x" id="${id}-x" x1="0" x2="0" y1="${padT}" y2="${padT + ph}"/><circle class="ch-dot" id="${id}-dot" r="5" cx="0" cy="0" fill="${color}"/>${xl}
    <rect class="ch-ov" data-line="${id}" x="${padL}" y="${padT}" width="${pw}" height="${ph}"/></svg>`;
}

/** Design donutChart(). Colours go through `style` so theme variables work. */
export function donutChart(segs: Array<{ name: string; value: number; color: string }>, center: string | number, sub: string, aria: string, size = 148, fmt: (n: number) => string = String): string {
  const tot = segs.reduce((a, x) => a + x.value, 0) || 1, r = 54, C = 2 * Math.PI * r, gap = segs.filter((x) => x.value).length > 1 ? 3 : 0;
  let acc = 0;
  const arcs = segs
    .map((x, i) => {
      if (!x.value) return "";
      const len = (x.value / tot) * C, dash = Math.max(0.01, len - gap);
      const el = `<circle class="dn-arc" cx="70" cy="70" r="${r}" style="stroke:${x.color};animation-delay:${i * 90}ms" stroke-dasharray="${dash} ${C - dash}" stroke-dashoffset="${-acc}" ${tipAttr(x.name, [[x.color, fmt === String ? "Count" : "Amount", fmt(x.value)], ["", "Share", Math.round((x.value / tot) * 100) + "%"]])}/>`;
      acc += len;
      return el;
    })
    .join("");
  const legend = segs.map((x) => `<div class="dn-row"><i style="background:${x.color}"></i><span>${esc(x.name)}</span><b>${fmt(x.value)}</b><small>${Math.round((x.value / tot) * 100)}%</small></div>`).join("");
  return `<div class="donut"><svg viewBox="0 0 140 140" width="${size}" height="${size}" role="img" aria-label="${esc(aria)}"><circle cx="70" cy="70" r="${r}" class="dn-track"/><g transform="rotate(-90 70 70)">${arcs}</g><text x="70" y="68" text-anchor="middle" class="dn-c">${esc(center)}</text><text x="70" y="86" text-anchor="middle" class="dn-s">${esc(sub)}</text></svg><div class="dn-legend">${legend}</div></div>`;
}

/** Design chart tooltip behaviour (pointermove on [data-tip] / [data-line]). Returns cleanup. */
export function installChartTips(): () => void {
  const chartTip = () => {
    let t = document.getElementById("chart-tip");
    if (!t) {
      t = document.createElement("div");
      t.id = "chart-tip";
      t.className = "chart-tip";
      t.setAttribute("role", "tooltip");
      document.body.appendChild(t);
    }
    return t;
  };
  const placeTip = (t: HTMLElement, e: PointerEvent) => {
    const w = t.offsetWidth, hh = t.offsetHeight;
    let L = e.clientX + 14, T = e.clientY - hh - 12;
    if (L + w > innerWidth - 8) L = e.clientX - w - 14;
    if (T < 64) T = e.clientY + 16;
    t.style.left = L + "px";
    t.style.top = T + "px";
  };
  const onMove = (e: PointerEvent) => {
    const t = chartTip(), target = e.target as Element | null;
    const ov = target?.closest?.("[data-line]") as SVGElement | null;
    if (ov) {
      const r = CH_REG[ov.dataset.line!];
      const svg = (ov as SVGGraphicsElement).ownerSVGElement!;
      if (r && svg) {
        const box = svg.getBoundingClientRect(), sx = (e.clientX - box.left) * (r.VW / box.width);
        let bi = 0;
        r.xs.forEach((xx, i) => { if (Math.abs(xx - sx) < Math.abs(r.xs[bi] - sx)) bi = i; });
        const p = r.pts[bi], ch = svg.parentElement!;
        const xl = document.getElementById(ch.id + "-x"), dot = document.getElementById(ch.id + "-dot");
        xl?.setAttribute("x1", String(r.xs[bi])); xl?.setAttribute("x2", String(r.xs[bi]));
        dot?.setAttribute("cx", String(r.xs[bi])); dot?.setAttribute("cy", String(r.ys[bi]));
        ch.classList.add("hovering");
        t.innerHTML = tipHTML(esc(p.full || p.l), [[r.color, esc(p.name || "Value"), r.fmt(p.v)], ...(p.extra || [])]);
        t.classList.add("show");
        placeTip(t, e);
        return;
      }
    }
    document.querySelectorAll(".chart.hovering").forEach((c) => c.classList.remove("hovering"));
    const m = target?.closest?.("[data-tip]") as HTMLElement | null;
    if (m) { t.innerHTML = m.dataset.tip || m.getAttribute("data-tip") || ""; t.classList.add("show"); placeTip(t, e); }
    else t.classList.remove("show");
  };
  const onLeave = () => chartTip().classList.remove("show");
  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerleave", onLeave);
  return () => {
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerleave", onLeave);
    document.getElementById("chart-tip")?.remove();
  };
}

// ---- design formatters ----
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const usd = (n: number) => "PKR " + Math.round(Number(n)).toLocaleString("en-US");
export const fdate = (iso?: string | null) => {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d} ${MON[+m - 1]} ${y}`;
};
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split("-");
  return `${MON[+m - 1]} ${y}`;
};
export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string) =>
  Math.round((new Date(b + "T00:00:00Z").getTime() - new Date(a + "T00:00:00Z").getTime()) / 86400000);
/** Today's YYYY-MM-DD in the school time zone, never earlier than fallbackToday — used as `min` for future/current date pickers. */
export const minTodayIso = (fallbackToday: string) => {
  const local = appDate();
  return local > fallbackToday ? local : fallbackToday;
};
