"use client";

/**
 * Parent overlays — DOM ports of parent-locked.html openVoucher (voucherHTML) / openReceipt (receiptHTML) /
 * A['t-diary-view'] / A['t-fb-view'] (threadHTML) / feedbackForm('parent') / A['p-ptm-view'] / A['p-oc-view'] /
 * A['p-ts-view'] / openExport('pfees'). Every overlay renders as the right-side drawer (DesignModal → DesignDrawer).
 * Writes use the parent store (sendMessage); nothing else is written.
 */

import React, { useEffect, useState } from "react";
import { CharCount, DesignDrawer, DesignModal, Field, FormError, overLimitMsg } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { Detail } from "@/components/design/Detail";
import { designToast } from "@/lib/design/toasts";
import { fdate, monthLabel } from "@/lib/design/charts";
import { CancelBtn, FI, Sel } from "@/components/admin/AdminOverlays";
import { Av } from "@/components/admin/SiblingLinksView";
import { ReceiptDoc, VoucherDoc, type FeeDocCtx } from "@/components/accountant/AccountantOverlays";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { MOCK_PROFILES } from "@/lib/services/mockData";
import { dow, usePcUi, usePcView, type PcOverlay } from "@/components/parent/pcUi";
import { PcBadge, WEEKDAY, dlCSV, exportDef, feeSt, t12 } from "@/components/parent/pcKit";
import { printEl } from "@/lib/design/print";

type OP = { open: boolean; onClose: () => void };
type V = ReturnType<typeof usePcView>;

export function ParentOverlayHost() {
  const { overlay, close } = usePcUi();
  const [last, setLast] = useState<PcOverlay>(null);
  useEffect(() => {
    if (overlay) setLast(overlay);
  }, [overlay]);
  const o = overlay ?? last;
  if (!o) return null;
  const p = { open: !!overlay, onClose: close };
  const k = JSON.stringify(o) + (overlay ? "" : "-x");
  switch (o.kind) {
    case "voucher":
      return <VoucherModal key={k} id={o.id} {...p} />;
    case "receipt":
      return <ReceiptModal key={k} id={o.id} {...p} />;
    case "diary-view":
      return <DiaryView key={k} id={o.id} {...p} />;
    case "fb-view":
      return <FbView key={k} id={o.id} {...p} />;
    case "add-cf":
      return <FeedbackForm key={k} {...p} />;
    case "ptm-view":
      return <PtmView key={k} id={o.id} {...p} />;
    case "oc-view":
      return <OnlineView key={k} id={o.id} {...p} />;
    case "ts-view":
      return <TestView key={k} id={o.id} {...p} />;
    case "tf-view":
      return <TeacherNoteView key={k} id={o.id} {...p} />;
    case "export":
      return <ExportModal key={k} {...p} />;
    default:
      return null;
  }
}

/** Receipt / voucher document context: the accountant's printable docs fed from the parent view model. */
function docCtx(v: V, campusId?: string): FeeDocCtx {
  const fees = campusId ? v.store.data.campusFees?.[campusId] : undefined;
  return {
    school: v.school,
    campusName: v.campusName,
    // design p.by — the accounts office user who issued the receipt (app payments carry no author)
    person: MOCK_PROFILES.accountant.name,
    policy: { lateFine: fees ? fees.lateFine : 500 },
    bank: fees?.bank ?? null,
    stu: v.stu,
    challan: v.challan,
    paymentsFor: v.paymentsFor,
  };
}

/* ---------- fee voucher (openVoucher) ---------- */
function VoucherModal({ id, open, onClose }: OP & { id: string }) {
  const v = usePcView();
  const c = v.challan(id);
  const s = c ? v.stu(c.student_id) : undefined;
  if (!c || !s) return null;
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={`Fee voucher · ${s.name}`}
      sub={`${c.id} · ${s.className} · ${monthLabel(c.month)} · ${feeSt(v, c)}`}
      width={1040}
      foot={
        <>
          <CancelBtn onClick={onClose} label="Close" />
          <button className="btn btn-primary" onClick={() => printEl("voucher-doc")}>
            <Icon name="printer" size={15} />
            Print voucher
          </button>
        </>
      }
    >
      <div id="voucher-doc">
        <VoucherDoc v={docCtx(v, s.campus_id)} c={c} />
      </div>
    </DesignModal>
  );
}

/* ---------- receipt (openReceipt) ---------- */
function ReceiptModal({ id, open, onClose }: OP & { id: string }) {
  const v = usePcView();
  const p = v.payment(id);
  if (!p) return null;
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Receipt preview"
      sub="Printable fee receipt"
      width={640}
      foot={
        <>
          <CancelBtn onClick={onClose} label="Close" />
          <button className="btn btn-primary" onClick={() => printEl("receipt-doc")}>
            <Icon name="printer" size={15} />
            Print receipt
          </button>
        </>
      }
    >
      <ReceiptDoc v={docCtx(v)} p={p} />
    </DesignModal>
  );
}

/* ---------- diary entry (A['t-diary-view']) ---------- */
function DiaryView({ id, open, onClose }: OP & { id: string }) {
  const v = usePcView();
  const e = v.diary.find((x) => x.id === id);
  if (!e) return null;
  const clsL = e.cls === "All" ? "All Classes" : e.cls;
  return (
    <DesignDrawer open={open} onClose={onClose} title={e.title} icon="book" sub={`${e.type}${e.subject ? " · " + e.subject : ""}`}>
      <Detail
        label={e.due ? "Due on" : "Posted on"}
        big={fdate(e.due || e.date)}
        facts={[["Class", clsL], e.due ? ["Posted on", fdate(e.date)] : ["Type", e.type]]}
        rows={[["Details", e.body], ["Posted by", e.by]]}
      />
    </DesignDrawer>
  );
}

/* ---------- complaint / feedback detail + responses (A['t-fb-view'] + threadHTML) ---------- */
function FbView({ id, open, onClose }: OP & { id: string }) {
  const v = usePcView();
  const c = v.complaints.find((x) => x.id === id);
  if (!c) return null;
  const steps = ["Open", "In Review", "Resolved"], idx = steps.indexOf(c.status);
  return (
    <DesignDrawer open={open} onClose={onClose} title={c.subject} icon="message" sub={`${c.id} · ${c.type}`}>
      <Detail label="Status" big={c.status} facts={[["Sent on", fdate(c.date)], ["Category", c.category.replace(/ & /g, " And ")]]} rows={[["Details", c.body]]}>
        <div>
      <div className="stepper" style={{ margin: 0 }}>
        {steps.map((s, i) => (
          <React.Fragment key={s}>
            {i ? <span className={`step-line ${i <= idx ? "done" : ""}`} /> : null}
            <span className={`step ${i < idx ? "done" : i === idx ? "cur" : ""}`}>
              <span className="s-dot">{i < idx || (i === idx && s === "Resolved") ? <Icon name="tick" size={11} /> : i + 1}</span>
              {s}
            </span>
          </React.Fragment>
        ))}
      </div>
        </div>
        <div>
      <div className="sm strong" style={{ color: "var(--text-2)", marginBottom: 8 }}>
        Administration Responses ({c.thread.length})
      </div>
      {c.thread.length ? (
        <div className="thread">
          {c.thread.map((m, i) => (
            <div className="msg" key={i}>
              <div className="msg-head">
                <Av name={m.by} />
                <b>{m.by}</b>
                <span>
                  {[m.role, m.date ? fdate(m.date) : ""].filter(Boolean).join(" · ")}
                </span>
              </div>
              <div className="msg-body">{m.text}</div>
            </div>
          ))}
        </div>
      ) : (
        <p className="sm muted">No responses yet.</p>
      )}
        </div>
      </Detail>
    </DesignDrawer>
  );
}

/* ---------- Submit complaint or feedback (feedbackForm('parent') + save-feedback) ---------- */
const CF_CATS = ["Academics", "Transport", "Fees", "Facilities", "Staff Conduct", "Communication", "Other"];
function FeedbackForm({ open, onClose }: OP) {
  const v = usePcView();
  const { guard } = usePcUi();
  const [f, setF] = useState({ child: v.child.id, type: "Complaint", category: CF_CATS[0]!, contact: "In-app reply only", subject: "", body: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const save = () => {
    if (!guard()) return;
    if (!f.subject.trim() || !f.body.trim()) return setErr("Add a subject and details.");
    if (f.subject.trim().length > 160) return setErr(overLimitMsg("Subject", 160));
    if (f.body.trim().length > 2000) return setErr(overLimitMsg("Details", 2000));
    const input = { type: f.type as "Complaint" | "Feedback", subject: f.subject.trim(), message: f.body.trim(), category: f.category, childId: f.child === "school" ? undefined : f.child };
    if (isSupabaseConfigured()) {
      // Database mode: say "submitted" only after the server saved it; a refusal stays inside the drawer.
      if (busy) return;
      setBusy(true);
      setErr("");
      v.store.sendMessageLive(input).then(
        (id) => {
          onClose();
          designToast(`${id} submitted. Status: Open.`);
        },
        (e) => {
          setBusy(false);
          setErr(e instanceof Error ? e.message : "Could not submit. Try again.");
        }
      );
      return;
    }
    const id = v.store.sendMessage(input);
    onClose();
    designToast(`${id} submitted. Status: Open.`);
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title="Submit complaint or feedback"
      sub="Sent to the principal’s office. You’ll see the reply here."
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="fb-form">
            <Icon name="send" size={14} />
            Submit
          </button>
        </>
      }
    >
      <form id="fb-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="kind" value="parent" />
        <div className="form-grid">
          <Field label="About" cls="span2">
            <Sel name="child" opts={[...v.kids.map((s): [string, string] => [s.id, `${s.name} · ${s.className}`]), ["school", "Whole school / not about one child"]]} value={f.child} onChange={(x) => up({ child: x })} />
          </Field>
          <Field label="Type" cls="span2">
            <Sel name="type" opts={["Feedback", "Complaint"]} value={f.type} onChange={(x) => up({ type: x })} />
          </Field>
          <Field label="Category" req>
            <Sel name="category" opts={CF_CATS} value={f.category} onChange={(x) => up({ category: x })} />
          </Field>
          <Field label="Preferred contact">
            <Sel name="contact" opts={["Phone call", "Email", "In-app reply only"]} value={f.contact} onChange={(x) => up({ contact: x })} />
          </Field>
          <FI label="Subject" req cls="span2" type="text" name="subject" placeholder="Short summary" value={f.subject} onChange={(e) => up({ subject: e.target.value })} />
          <CharCount value={f.subject} max={160} />
          <Field label="Details" req cls="span2">
            <textarea name="body" placeholder="Describe the issue or feedback" value={f.body} onChange={(e) => up({ body: e.target.value })} />
          </Field>
          <CharCount value={f.body} max={2000} />
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignDrawer>
  );
}

/* ---------- parent meeting (A['p-ptm-view']) ---------- */
function PtmView({ id, open, onClose }: OP & { id: string }) {
  const v = usePcView();
  const p = v.ptms.find((x) => x.id === id);
  if (!p) return null;
  const ks = v.kids.filter((k) => v.ptmForKid(p, k));
  const online = p.mode === "Online", upcoming = p.status === "Upcoming";
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={p.agenda}
      icon="calendar"
      sub={p.cls}
      foot={
        online && upcoming ? (
          <a className="btn btn-primary" href={p.link} target="_blank" rel="noopener noreferrer">
            <Icon name="video" size={14} />
            Join Online
          </a>
        ) : undefined
      }
    >
      <Detail
        label="Meeting on"
        big={fdate(p.date)}
        note={<p>{WEEKDAY[dow(p.date)]} · {t12(p.start)} – {t12(p.end)}</p>}
        facts={[["Status", p.status], ["Mode", online ? "Online" : "In person"]]}
        rows={[
          ["Teacher", p.teacher],
          ["For", ks.map((k) => k.name).join(", ")],
          online
            ? ["Meeting link", p.link ? <a className="ptm-link" href={p.link} target="_blank" rel="noopener noreferrer">{p.link}</a> : null]
            : ["Venue", p.venue || "School Campus"],
          ["Outcome notes", p.notes],
        ]}
      />
    </DesignDrawer>
  );
}

/* ---------- teacher's note about a child (app-only) ---------- */
function TeacherNoteView({ id, open, onClose }: OP & { id: string }) {
  const v = usePcView();
  const n = v.teacherNotes.find((x) => x.id === id);
  if (!n) return null;
  return (
    <DesignDrawer open={open} onClose={onClose} title={`${n.area} · ${n.student}`} icon="message" sub={n.className}>
      <Detail label="Teacher feedback" big={n.type} facts={[["About", n.area], ["Date", fdate(n.date)]]} rows={[["Details", n.note], ["Teacher", n.teacher]]} />
    </DesignDrawer>
  );
}

/* ---------- online class (A['p-oc-view']) ---------- */
function OnlineView({ id, open, onClose }: OP & { id: string }) {
  const v = usePcView();
  const o = v.online.find((x) => x.id === id);
  if (!o) return null;
  const k = v.child, st = v.ocStatus(o), a = st === "Scheduled" ? null : v.ocAtt(o);
  const joinable = st !== "Ended" && st !== "Cancelled";
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={`${o.subject} · ${o.cls}`}
      icon="video"
      sub={o.platform}
      foot={
        joinable ? (
          <a className="btn btn-primary" href={o.link} target="_blank" rel="noopener noreferrer">
            <Icon name="video" size={14} />
            Join Class
          </a>
        ) : undefined
      }
    >
      <Detail
        label="Class on"
        big={fdate(o.date)}
        note={<p>{WEEKDAY[dow(o.date)]} · {t12(o.start)}</p>}
        facts={[["Duration", `${o.dur} min`], ["Status", st]]}
        rows={[
          ["Teacher", o.teacher],
          [`${o.platform} link`, o.link ? <a className="ptm-link" href={o.link} target="_blank" rel="noopener noreferrer">{o.link}</a> : null],
          [
            `${k.name.split(" ")[0]}’s attendance`,
            v.live ? null : a ? `${a.st}${a.join ? ` · joined ${t12(a.join)}${a.mins ? ` (${a.mins} min)` : ""}` : ""}` : "Not started yet",
          ],
        ]}
      />
    </DesignDrawer>
  );
}

/* ---------- test details / result (A['p-ts-view']) ---------- */
function TestView({ id, open, onClose }: OP & { id: string }) {
  const v = usePcView();
  const t = v.tests.find((x) => x.id === id);
  if (!t) return null;
  const k = v.child, done = v.tsDone(t), s = done ? (t.scores![k.id] ?? null) : null;
  const pct = s != null ? Math.round((s / t.marks) * 100) : null, avgRaw = done ? v.tsAvg(t) : null, avg = avgRaw == null ? null : Math.round(avgRaw);
  const first = k.name.split(" ")[0];
  return (
    <DesignDrawer open={open} onClose={onClose} title={t.title || `${t.subject} ${t.kind}`} icon="clip" sub={`${t.subject} · ${t.kind}`}>
      <Detail
        label={done ? `${first}’s score` : "Test on"}
        big={done ? (s == null ? (v.live ? "Not recorded" : "Absent") : <>{s}<small> / {t.marks}</small></>) : fdate(t.date)}
        note={
          !done ? (
            <p>{t12(t.time)}</p>
          ) : pct == null ? null : (
            <>
              <div className="pc-tv-bar" role="img" aria-label={`${pct} percent${avg == null ? "" : `, class average ${avg} percent`}`}>
                <i style={{ width: `${pct}%` }} />
                {avg == null ? null : <u style={{ left: `${avg}%` }} />}
              </div>
              <p>
                <strong>{pct}%</strong>
                {avg == null ? null : ` · class average ${avg}% · ${pct >= avg ? "above" : "below"} average`}
              </p>
            </>
          )
        }
        facts={[
          done ? ["Date", fdate(t.date)] : ["Duration", `${t.dur} min`],
          done ? ["Duration", `${t.dur} min`] : ["Total marks", t.marks],
        ]}
        rows={[[done ? "Topics covered" : "Topics to study", t.topics], ["Teacher", t.teacher]]}
      />
    </DesignDrawer>
  );
}

/* ---------- Download fee statement (openExport('pfees')) ---------- */
function ExportModal({ open, onClose }: OP) {
  const v = usePcView();
  const { ui } = usePcUi();
  const def = exportDef("pfees", v, ui);
  const [i, setI] = useState(0);
  const go = () => {
    const o = def.opts[i]!;
    onClose();
    dlCSV(o.file, o.rows());
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={def.title || "Export"}
      sub={def.sub || "Choose what to download"}
      width={520}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" onClick={go}>
            <Icon name="download" size={15} />
            Export
          </button>
        </>
      }
    >
      <div className="ex-opts">
        {def.opts.map((o, j) => {
          const n = o.rows().length - 1;
          return (
            <label className="ex-opt" key={o.file}>
              <input type="radio" name="ex" value={j} checked={i === j} onChange={() => setI(j)} />
              <span className="ex-dot" />
              <span className="ex-t">
                <b>{o.l}</b>
                <small>
                  {o.h} · {n} row{n === 1 ? "" : "s"}
                </small>
              </span>
              <span className="ex-f">
                <Icon name="file" size={13} />
                CSV
              </span>
            </label>
          );
        })}
      </div>
      <p className="sm muted mt">Files open in Excel, Google Sheets or Numbers.</p>
    </DesignModal>
  );
}

