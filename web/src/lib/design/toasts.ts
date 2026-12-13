// Verbatim port of the design-preview toast(), dismissToast() and layoutToasts()
// (super-admin-locked.html). Operates on the #toasts container rendered by DesignShell.
import { ICONS } from "@/components/design/icons";

const T_IC: Record<string, string> = { ok: "check-circle", error: "x", warn: "alert", info: "info", locked: "lock" };
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const icon = (name: string, size = 16) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;

function box(): HTMLElement | null {
  return document.getElementById("toasts");
}

export function layoutToasts() {
  const b = box();
  if (!b) return;
  const ts = Array.from(b.querySelectorAll<HTMLElement>(".toast:not(.out)")).reverse(), open = b.matches(":hover");
  let off = 0;
  ts.forEach((t, i) => {
    if (open) {
      t.style.transform = `translateY(${-off}px)`;
      t.style.opacity = "1";
      off += t.offsetHeight + 10;
    } else {
      t.style.transform = `translateY(${-i * 14}px) scale(${1 - i * 0.05})`;
      t.style.opacity = i > 2 ? "0" : String(1 - i * 0.12);
    }
    t.style.zIndex = String(50 - i);
    t.style.pointerEvents = open || i === 0 ? "auto" : "none";
  });
  b.style.height = (open ? Math.max(0, off - 10) : ts[0] ? ts[0].offsetHeight + Math.min(2, ts.length - 1) * 14 : 0) + "px";
}

export function dismissToast(t: HTMLElement | null) {
  if (!t || t.classList.contains("out")) return;
  t.classList.add("out");
  layoutToasts();
  setTimeout(() => {
    t.remove();
    layoutToasts();
  }, 320);
}

export function designToast(
  msg: string,
  kind: string = "ok",
  desc?: string | null,
  act?: { label: string; onClick: () => void; icon?: string }
) {
  // Forced first sign-in: every data load is refused until the password changes, and the page already says so.
  if (String(msg).startsWith("Password rotation required") && window.location.search.includes("forcePasswordChange")) return;
  const b = box();
  if (!b) return;
  let title = String(msg), d = desc ?? null;
  if (d == null) {
    const m = title.match(/^(.+?(?<!\b(?:Mr|Ms|Mrs|Dr|No|vs))[.!?])\s+(\S[\s\S]*)$/);
    if (m) {
      title = m[1];
      d = m[2];
    } else {
      const k = title.indexOf(" — ");
      if (k > 0) {
        d = title.slice(k + 3);
        title = title.slice(0, k);
        d = d.charAt(0).toUpperCase() + d.slice(1);
      }
    }
  }
  title = title.replace(/\.$/, "").replace(/ & /g, " And ");
  const dur = act ? 7000 : kind === "error" || kind === "locked" ? 5500 : 4200;
  const t = document.createElement("div");
  t.className = "toast " + kind;
  t.setAttribute("role", kind === "error" ? "alert" : "status");
  t.innerHTML = `<span class="t-ic">${icon(T_IC[kind] || "info", 16)}</span>
    <div class="t-body"><b class="t-title">${esc(title)}</b>${d ? `<span class="t-desc">${esc(d)}</span>` : ""}${act ? `<div class="t-acts"><button class="t-act">${act.icon ? icon(act.icon, 14) : ""}${esc(act.label)}</button></div>` : ""}</div>
    <button class="t-x" aria-label="Dismiss notification">${icon("x", 14)}</button><span class="t-prog" style="animation-duration:${dur}ms"></span>`;
  t.querySelector(".t-x")!.addEventListener("click", () => dismissToast(t));
  if (act)
    t.querySelector(".t-act")!.addEventListener("click", () => {
      t.remove();
      layoutToasts();
      act.onClick();
    });
  b.appendChild(t);
  const all = Array.from(b.querySelectorAll<HTMLElement>(".toast:not(.out)"));
  if (all.length > 4) all.slice(0, all.length - 4).forEach(dismissToast);
  requestAnimationFrame(layoutToasts);
  const rm = typeof window.matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (rm) setTimeout(() => dismissToast(t), dur);
  else t.querySelector(".t-prog")!.addEventListener("animationend", () => dismissToast(t));
}
