"use client";

/**
 * Design-preview building blocks. Each one emits the exact DOM of the matching
 * helper in design-preview/super-admin-locked.html (head(), stat(), badge(),
 * planBadge(), tw(), colChart()).
 */

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/design/Icon";
import { CalendarFilter } from "@/components/design/CalendarFilter";
import { shortRefs } from "@/lib/utils/shortRef";
import { usd } from "@/lib/design/charts";
import { useToast } from "@/components/ui/ToastProvider";

export { CalendarFilter } from "@/components/design/CalendarFilter";

/** head(t, sub, actions) — Super Admin crumb. */
export function PageHead({
  title,
  sub,
  actions,
  crumb = "Ilmchain Platform",
  role = "Super Admin",
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  crumb?: React.ReactNode;
  role?: string;
}) {
  return (
    <div className="page-head">
      <div>
        <div className="crumbs">
          {crumb}
          <span>/</span>
          {role}
        </div>
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      <div className="page-actions">{actions}</div>
    </div>
  );
}

/** stat(label, value, sub) */
export function Stat({
  label,
  value,
  sub,
  icon,
  tone,
  noCount,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon: string;
  tone: string;
  /** Skip the countUpStats() animation (design only counts up when the page view changes). */
  noCount?: boolean;
}) {
  return (
    <div className="stat">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <span className={`stat-ic t-${tone}`}>
          <Icon name={icon} />
        </span>
      </div>
      <div className="stat-value">
        {(typeof value === "string" || typeof value === "number") && !noCount ? <CountUpText text={String(value)} /> : value}
      </div>
      {sub ? <div className="stat-sub">{sub}</div> : null}
    </div>
  );
}

const BADGE_KIND: Record<string, string> = {
  Active: "green", Paid: "green", Resolved: "green", Present: "green", Saved: "green",
  Grace: "amber", "Grace Period": "amber", Partial: "amber", "In Review": "amber", Late: "amber",
  Leave: "blue", Homework: "blue",
  Locked: "red", "Read-Only Lockout": "red", Overdue: "red", Open: "red", Absent: "red",
  Due: "gray", Diary: "gray", Notice: "gray",
};

/** badge(t, kind) */
export function Badge({ children, kind }: { children: string; kind?: string }) {
  return <span className={`badge b-${kind || BADGE_KIND[children] || "gray"}`}>{children}</span>;
}

/** planBadge(p) */
export function PlanBadge({ plan }: { plan: string }) {
  return <span className={`sg-plan-badge p-${plan}`}>{plan}</span>;
}

/** tw(key, val, fmt) — count-up tween from the previous value (700ms ease-out cubic). */
const twPrev: Record<string, number> = {};
const twFmt = (v: number, f: "int" | "usd") => (f === "usd" ? usd(v) : Number(v).toLocaleString("en-US"));
export function Tween({ k, val, fmt = "int" }: { k: string; val: number; fmt?: "int" | "usd" }) {
  // Start value is captured once per value change, so React StrictMode's double effect replays the same tween.
  const from = useRef<{ val: number; start: number }>({ val, start: twPrev[k] ?? 0 });
  if (from.current.val !== val) from.current = { val, start: twPrev[k] ?? 0 };
  const [shown, setShown] = useState(() => from.current.start);
  useEffect(() => {
    const start = from.current.start;
    twPrev[k] = val;
    if (start === val) {
      setShown(val);
      return;
    }
    const t0 = performance.now(), dur = 700;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(start + (val - start) * e));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [k, val]);
  return (
    <span data-tw={k} data-val={val} data-fmt={fmt}>
      {twFmt(shown, fmt)}
    </span>
  );
}

/** <div class="chart"> wrapper for colChart()/lineChart() markup. */
export function Chart({ svg, id, onClick }: { svg: string; id?: string; onClick?: React.MouseEventHandler<HTMLDivElement> }) {
  return <div className="chart" id={id} onClick={onClick} dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** headTitle(t): icon tile chosen from the title text, exactly like the design. */
export function HeadTitle({ title, icon }: { title: string; icon?: string }) {
  const danger = /delete|remove|discard|forever/i.test(title), warn = /lockout|blocked/i.test(title);
  const ic =
    icon ||
    (danger
      ? "trash"
      : /^edit/i.test(title)
        ? "edit"
        : /receipt/i.test(title)
          ? "receipt"
          : /calendar|session/i.test(title)
            ? "calendar"
            : /payment/i.test(title)
              ? "wallet"
              : /challan|fee/i.test(title)
                ? "file"
                : /section|class/i.test(title)
                  ? "grid"
                  : /discount|fine/i.test(title)
                    ? "award"
                    : /^(add|new|admit|record|generate|post|submit)/i.test(title)
                      ? "plus"
                      : "layers");
  return (
    <>
      <span className={`hd-tile ${danger ? "danger" : warn ? "warn" : ""}`}>
        <Icon name={ic} size={18} />
      </span>
      <span>{title.replace(/ & /g, " And ")}</span>
    </>
  );
}

function usePortalTarget() {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(document.body), []);
  return el;
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

/**
 * App-only (user, 2026-12-11): EVERY DesignModal, in every role, renders as the right-side drawer
 * (same DOM/style/animation as Add School). Wrap a subtree in <ModalAsDrawerContext.Provider value={false}>
 * only to get the design's centre modal back.
 */
export const ModalAsDrawerContext = createContext(true);

/** openModal({title, sub, body, foot, width}) — #modal + #overlay. */
export function DesignModal(props: React.ComponentProps<typeof CentreModal>) {
  const asDrawer = useContext(ModalAsDrawerContext);
  if (asDrawer) {
    const { width: _width, ...rest } = props;
    void _width;
    // Design openModal() has no autofocus (only openDrawer does).
    return <DesignDrawer {...rest} noAutofocus />;
  }
  return <CentreModal {...props} />;
}

function CentreModal({
  open,
  onClose,
  title,
  icon,
  sub,
  width,
  children,
  foot,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: string;
  sub?: React.ReactNode;
  width?: number;
  children: React.ReactNode;
  foot?: React.ReactNode;
}) {
  const target = usePortalTarget();
  useEscape(open, onClose);
  if (!target) return null;
  return createPortal(
    <>
      <div className={`overlay over-modal${open ? " show" : ""}`} onClick={onClose} />
      <div
        className={`modal${open ? " open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        style={width ? { width } : undefined}
      >
        {open ? (
          <>
            <div className="m-head">
              <div>
                <h2 id="modal-title">
                  <HeadTitle title={title} icon={icon} />
                </h2>
                {sub ? <p>{sub}</p> : null}
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="Close">
                <Icon name="x" size={18} />
              </button>
            </div>
            <div className="m-body">{children}</div>
            {foot ? <div className="m-foot">{foot}</div> : null}
          </>
        ) : null}
      </div>
    </>,
    target
  );
}

/** openDrawer({title, sub, body, foot}) — #drawer + #overlay. */
export function DesignDrawer({
  open,
  onClose,
  title,
  icon,
  titleNode,
  sub,
  children,
  foot,
  noAutofocus,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: string;
  /** Raw title markup (design headTitle() keeps titles that already contain a crest). */
  titleNode?: React.ReactNode;
  sub?: React.ReactNode;
  children: React.ReactNode;
  foot?: React.ReactNode;
  /** Skip openDrawer()'s first-field autofocus (set when a design modal renders as the drawer). */
  noAutofocus?: boolean;
}) {
  const target = usePortalTarget();
  useEscape(open, onClose);
  const [entering, setEntering] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    setEntering(true);
    const t = setTimeout(() => setEntering(false), 700);
    return () => clearTimeout(t);
  }, [open]);
  /* On close, focus returns to the element that opened the drawer (it still exists). */
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    return () => {
      if (opener && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);
  /* Tab stays inside the topmost open drawer (modal-dialog behaviour); a centre popup above it keeps its own focus. */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || e.defaultPrevented) return;
      const aside = asideRef.current;
      if (!aside || document.querySelector(".modal.open")) return;
      const drawers = document.querySelectorAll("aside.drawer.open");
      if (drawers[drawers.length - 1] !== aside) return;
      const items = Array.from(
        aside.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.getClientRects().length > 0);
      if (!items.length) return e.preventDefault();
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !aside.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  /* Design openDrawer(): after 220ms focus the first editable field of the body. */
  useEffect(() => {
    if (!open || noAutofocus) return;
    const t = setTimeout(() => {
      const f = asideRef.current?.querySelector<HTMLElement>(".d-body input:not([type=hidden]):not([readonly]), .d-body textarea");
      f?.focus({ preventScroll: true });
    }, 220);
    return () => clearTimeout(t);
  }, [open, noAutofocus]);
  if (!target) return null;
  return createPortal(
    <>
      <div className={`overlay${open ? " show" : ""}`} onClick={onClose} />
      <aside
        ref={asideRef}
        className={`drawer${open ? " open" : ""}${entering ? " entering" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
      >
        {open ? (
          <>
            <div className="d-head">
              <div>
                <h2 id="drawer-title">{titleNode ?? <HeadTitle title={title} icon={icon} />}</h2>
                {sub ? <p>{shortRefs(sub)}</p> : null}
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="Close">
                <Icon name="x" size={18} />
              </button>
            </div>
            <div className="d-body">{children}</div>
            {foot ? <div className="d-foot">{foot}</div> : null}
          </>
        ) : null}
      </aside>
    </>,
    target
  );
}

/**
 * Close guard for add/edit drawers: Esc, the X, the overlay and Cancel all go through `requestClose`.
 * A pristine form closes silently; a dirty one asks "Discard unsaved changes?" first.
 */
export function useDiscardGuard(dirty: boolean, close: () => void, text: string, discardedDetail: string) {
  const { toast } = useToast();
  const [ask, setAsk] = useState(false);
  const requestClose = useCallback(() => {
    if (dirty) setAsk(true);
    else close();
  }, [dirty, close]);
  const dialog = (
    <DesignModal
      open={ask}
      onClose={() => setAsk(false)}
      title="Discard unsaved changes?"
      width={470}
      foot={
        <>
          <button type="button" className="btn" onClick={() => setAsk(false)}>
            <Icon name="edit" size={15} />
            Keep editing
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              setAsk(false);
              close();
              toast("Changes discarded", "info", discardedDetail);
            }}
          >
            <Icon name="undo" size={15} />
            Discard changes
          </button>
        </>
      }
    >
      <p className="sec">{text}</p>
    </DesignModal>
  );
  return { requestClose, dialog };
}

/** emptyState(icon, title, text, btn) */
export function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon: string;
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="card">
      <div className="empty">
        <div className="e-ic">
          <Icon name={icon} size={20} />
        </div>
        <h3>{title}</h3>
        <p>{text}</p>
        {children}
      </div>
    </div>
  );
}

/** field(label, input, {cls, req, hint}) — `ic` reproduces withIc()'s .inp-wrap icon. */
export function Field({
  label,
  children,
  cls = "",
  req,
  hint,
  ic,
  div,
  style,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
  cls?: string;
  req?: boolean;
  hint?: React.ReactNode;
  ic?: string;
  div?: boolean;
  /** Inline style (design toggles `display:none` on some fields). */
  style?: React.CSSProperties;
}) {
  const inner = (
    <>
      <span className="lbl">
        {label}
        {req ? <i>*</i> : null}
      </span>
      {ic ? (
        <span className="inp-wrap">
          <Icon name={ic} />
          {children}
        </span>
      ) : (
        children
      )}
      {hint ? <span className="hint">{hint}</span> : null}
    </>
  );
  return div ? (
    <div className={`field ${cls}`} style={style}>
      {inner}
    </div>
  ) : (
    <label className={`field ${cls}`} style={style}>
      {inner}
    </label>
  );
}

/** Design countUpStats(): a plain stat value counts up from 0 over 1s when the view opens. */
function CountUpText({ text }: { text: string }) {
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    const m = text.match(/^(\D*?)(\d[\d,]*(?:\.\d+)?)([\s\S]*)$/);
    if (!m) return;
    const target = parseFloat(m[2].replace(/,/g, "")), dec = (m[2].split(".")[1] || "").length, pre = m[1], post = m[3];
    const f = (v: number) => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US"));
    const t0 = performance.now(), dur = 1000;
    let raf = 0;
    setShown(pre + f(0) + post);
    const step = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 3);
      if (p < 1) {
        setShown(pre + f(target * e) + post);
        raf = requestAnimationFrame(step);
      } else setShown(null);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{shown ?? text}</>;
}

/**
 * Design `.sg-date-wrap` date/month filter (school roles): transparent native picker with a
 * `.sg-date-ph` placeholder that turns `has-val` once a value is set. Styles live in the role CSS.
 */
export function DateWrap({
  type,
  title,
  ariaLabel,
  width,
  value,
  label,
  onChange,
  max,
}: {
  type: "date" | "month";
  title: string;
  ariaLabel: string;
  width: number;
  value: string;
  label: string;
  onChange: (v: string) => void;
  max?: string;
}) {
  return (
    <CalendarFilter
      type={type}
      max={max}
      title={title}
      ariaLabel={ariaLabel}
      minWidth={Math.max(width, 168)}
      value={value}
      label={label}
      onChange={onChange}
    />
  );
}

/**
 * Design formError() field marks (identical in every *-locked.html): every empty required
 * field (`.field` whose `.lbl` has `<i>`) gets `.invalid` (shake replays), removed on the next input.
 */
export function markInvalidFields(form: ParentNode) {
  form.querySelectorAll(".field").forEach((fl) => {
    if (!fl.querySelector(".lbl i")) return;
    const inp = fl.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:not([type=hidden]), select, textarea, button[data-date]");
    if (inp && !String(inp.closest(".ss-wrap[data-empty]") ? "" : (inp.dataset.date ?? inp.value)).trim().replace(/^\+92\s*$/, "")) {
      inp.classList.remove("invalid");
      void inp.offsetWidth;
      inp.classList.add("invalid");
      inp.addEventListener(inp.dataset.date === undefined ? "input" : "click", () => inp.classList.remove("invalid"), { once: true });
    }
  });
}

/**
 * Design formError(form, msg): `.form-error` gets the message, `.show` replays, it scrolls into view
 * and empty required fields are marked `.invalid`. Runs when the message changes, and again when
 * the enclosing form is re-submitted with the same message.
 */
export function FormError({ msg, cls = "span2" }: { msg: string; cls?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const msgRef = useRef(msg);
  msgRef.current = msg;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const run = () => {
      if (!msgRef.current) return;
      el.classList.remove("show");
      void el.offsetWidth;
      el.classList.add("show");
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      markInvalidFields(el.closest("form") ?? el.closest(".d-body, .m-body") ?? el.parentElement ?? el);
    };
    if (msg) run();
    const form = el.closest("form");
    if (!form) return;
    const onSubmit = () => {
      const before = msgRef.current;
      // After React commits the submit handler's state: same message again → replay (a new one runs via this effect).
      setTimeout(() => {
        // Only while its overlay is still open (a valid save closes it and leaves the stale message).
        if (msgRef.current && msgRef.current === before && el.isConnected && !el.closest(".drawer:not(.open), .modal:not(.open)")) run();
      }, 0);
    };
    form.addEventListener("submit", onSubmit);
    return () => form.removeEventListener("submit", onSubmit);
  }, [msg]);
  return (
    <div ref={ref} className={`form-error ${cls}${msg ? " show" : ""}`}>
      {msg}
    </div>
  );
}

/** Live "n / max" counter for a text field. Fields must not use maxLength (it cuts pasted text silently); submit is blocked with `overLimitMsg`. */
export function CharCount({ value, max }: { value: string; max: number }) {
  const n = value.trim().length;
  return (
    <div className="span2" style={{ fontSize: 12, textAlign: "right", color: n > max ? "var(--red-tx)" : "var(--muted)" }} aria-live="polite">
      {n} / {max}
    </div>
  );
}

export const overLimitMsg = (label: string, max: number) => `${label} must be ${max} characters or fewer.`;

/** A file-picker `<label>` behaves like a button for the keyboard: Tab reaches it, Enter or Space opens the picker. */
export const uploadKeys = {
  tabIndex: 0,
  role: "button",
  onKeyDown: (e: React.KeyboardEvent<HTMLLabelElement>) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    e.currentTarget.querySelector("input")?.click();
  },
} as const;
