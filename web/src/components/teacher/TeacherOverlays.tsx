"use client";

/**
 * Teacher overlays — DOM ports of teacher-locked.html diaryForm / A['t-diary-view'] / feedbackForm('teacher') /
 * A['t-fb-view'] (threadHTML) / openOnline / openOnlineForm / openTest / openPtm / openExport('att'|'marks').
 * Every overlay renders as the right-side drawer (DesignModal → DesignDrawer). Writes use the teacher store
 * where an action exists; everything else is session-only `ext` (never persisted, never seeded).
 */

import { DateField } from "@/components/design/CalendarFilter";
import { sameTime } from "@/lib/utils/paperSlot";
import { TopicPicker } from "@/components/schedule/TopicPicker";
import { useTeacher } from "@/lib/services/teacherStore";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { ocState } from "@/lib/utils/onlineClassState";
import { TestMarksDrawer } from "@/components/design/TestMarksDrawer";
import React, { useEffect, useState } from "react";
import { CharCount, DesignDrawer, DesignModal, Field, FormError, overLimitMsg } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { addDays, fdate, minTodayIso } from "@/lib/design/charts";
import { TC_HEX } from "@/lib/design/tcMarkup";
import { CancelBtn, FI, FSeg, Sel } from "@/components/admin/AdminOverlays";
import { OTHER_KIND, TEST_KINDS } from "@/components/admin/TestScheduleView";
import { Av } from "@/components/admin/SiblingLinksView";
import { useSchedule } from "@/lib/services/scheduleStore";
import { useAuth } from "@/components/auth/AuthProvider";
import { useTcUi, useTcView, dow, nowHM, pad, OC_SUBJ, SUBJECTS, type TcOverlay, type TcPtm, type TcTest } from "@/components/teacher/tcUi";
import { OcBadge, PlatIc, TcBadge, WEEKDAY, dlCSV, exportDef, t12, toMin } from "@/components/teacher/tcKit";

type OP = { open: boolean; onClose: () => void };
type V = ReturnType<typeof useTcView>;
const fromMin = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
/** "14:30" → app store time "2:30 PM". */
const to12 = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${(h! % 12) || 12}:${pad(m!)} ${h! >= 12 ? "PM" : "AM"}`;
};
/** Design formError() — shared kit `FormError` (message, `.show` replay, scroll, `.invalid` marks). */
const FormErr = FormError;
const OC_ATT_K: Record<string, string> = { Present: "green", "In class": "green", Late: "amber", "Late · in class": "amber", "Left early": "amber", Absent: "red", "Not joined": "gray", "Waiting room": "blue" };

export function TeacherOverlayHost() {
  const { overlay, close } = useTcUi();
  const [last, setLast] = useState<TcOverlay>(null);
  useEffect(() => {
    if (overlay) setLast(overlay);
  }, [overlay]);
  const o = overlay ?? last;
  if (!o) return null;
  const p = { open: !!overlay, onClose: close };
  const k = JSON.stringify(o) + (overlay ? "" : "-x");
  switch (o.kind) {
    case "add-diary":
      return <DiaryForm key={k} {...p} />;
    case "diary-view":
      return <DiaryView key={k} id={o.id} {...p} />;
    case "add-feedback":
      return <FeedbackForm key={k} {...p} />;
    case "fb-view":
      return <FbView key={k} id={o.id} {...p} />;
    case "add-online":
      return <OnlineForm key={k} {...p} />;
    case "online":
      return <OnlineDrawer key={k} id={o.id} {...p} />;
    case "add-test":
      return <TestForm key={k} {...p} />;
    case "test":
      return <TestOpen key={k} id={o.id} {...p} />;
    case "ptm":
      return <PtmForm key={k} id={o.id} {...p} />;
    case "export":
      return <ExportModal key={k} k={o.k} {...p} />;
    default:
      return null;
  }
}

/* ---------- Post Diary or Notice (diaryForm + save-diary) ---------- */
/** Title and details placeholders per entry type. */
const HINT = {
  Homework: ["e.g. Fractions worksheet, page 24", "What students should do at home"],
  Diary: ["e.g. Today in class: Fractions", "What was covered in class today"],
  Notice: ["e.g. Bring colour pencils on Monday", "What parents need to know"],
};
/** A form must not open on a weekend date it would refuse. */
const nextSchoolDay = (d: string): string => (dow(d) === 0 ? nextSchoolDay(addDays(d, 1)) : d);

/** The subject this teacher is assigned in a class, to preselect in forms. */
function useOwnSubject() {
  const S = useSchedule();
  const me = useAuth().session?.user.id ?? "";
  return (cls: string) => S.classSubjects.find((x) => x.teacherId === me && S.className(x.classId) === cls)?.subject;
}

function DiaryForm({ open, onClose }: OP) {
  const v = useTcView();
  const { guard, setExt, setUi } = useTcUi();
  const cls0 = v.ctClasses[0] || v.myClasses[0] || "";
  const own = useOwnSubject();
  const subj0 = (c: string) => own(c) ?? (v.mySubjects(c).includes("English") ? "English" : v.mySubjects(c)[0] ?? "");
  const minDate = minTodayIso(v.today);
  const [f, setF] = useState({ type: "Homework" as "Homework" | "Diary" | "Notice", cls: cls0, subject: subj0(cls0), title: "", body: "", due: nextSchoolDay(addDays(minDate, 3)), notify: true });
  const [err, setErr] = useState("");
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const save = () => {
    if (!guard()) return;
    if (!f.title.trim() || !f.body.trim()) return setErr("Add a title and details.");
    if (f.title.trim().length > 160) return setErr(overLimitMsg("Title", 160));
    if (f.body.trim().length > 2000) return setErr(overLimitMsg("Details", 2000));
    if (f.type === "Homework" && f.due && f.due < minDate) return setErr("Homework due date must be today or later.");
    const title = f.title.trim();
    v.store.addDiaryEntry({ date: v.today, className: f.cls, subject: f.type === "Notice" ? "" : f.subject, title, instructions: f.body.trim(), type: f.type, due: f.type === "Homework" ? f.due : "" });
    setExt((e) => ({ ...e, diaryMeta: { ...e.diaryMeta, [`${v.today}|${f.cls}|${title}`]: { type: f.type, due: f.type === "Homework" ? f.due : "" } } }));
    setUi({ diaryType: "All" });
    onClose();
    designToast(`${f.type === "Diary" ? "Class diary" : f.type} posted to ${f.cls}.${f.notify && !v.live ? " Parents notified." : ""}`);
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title="Post Diary or Notice"
      sub="Parents of the class will see it."
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="diary-form">
            <Icon name="send" size={14} />
            Post Entry
          </button>
        </>
      }
    >
      <form id="diary-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          <Field label="Entry Type" div>
            <Sel name="type" opts={[["Homework", "Homework"], ["Diary", "Class Diary"], ["Notice", "Notice"]]} value={f.type} onChange={(x) => up({ type: x as typeof f.type })} />
          </Field>
          {v.myClasses.length > 1 ? (
            <Field label="Class" req>
              <Sel name="cls" opts={v.myClasses} value={f.cls} onChange={(x) => up({ cls: x, subject: subj0(x) })} />
            </Field>
          ) : null}
          <Field label="Subject" cls="diary-subj" style={f.type === "Notice" ? { display: "none" } : undefined}>
            <Sel name="subject" opts={v.mySubjects(f.cls)} value={f.subject} onChange={(x) => up({ subject: x })} />
          </Field>
          <Field label="Due Date" cls="diary-due" div style={f.type === "Homework" ? undefined : { display: "none" }}>
            <DateField value={f.due} onChange={(value) => up({ due: value })} name="due" min={minDate} />
          </Field>
          <FI label="Title" req cls="span2" type="text" name="title" placeholder={HINT[f.type][0]} value={f.title} onChange={(e) => up({ title: e.target.value })} />
          <CharCount value={f.title} max={160} />
          <Field label="Details" req cls="span2">
            <textarea name="body" rows={5} placeholder={HINT[f.type][1]} value={f.body} onChange={(e) => up({ body: e.target.value })} />
          </Field>
          <CharCount value={f.body} max={2000} />
          {v.live ? null : (
            <label className="check span2">
              <input type="checkbox" name="notify" checked={f.notify} onChange={(e) => up({ notify: e.target.checked })} /> Notify parents by app and WhatsApp
            </label>
          )}
          <FormErr msg={err} cls="span2" />
        </div>
      </form>
    </DesignDrawer>
  );
}

/* ---------- diary entry reader (A['t-diary-view']) ---------- */
function DiaryView({ id, open, onClose }: OP & { id: string }) {
  const v = useTcView();
  const { guard } = useTcUi();
  const { removeDiary } = useTeacher();
  const [asking, setAsking] = useState(false);
  const e = v.diary.find((x) => x.id === id);
  if (!e) return null;
  const clsL = e.cls === "All" ? "All Classes" : e.cls;
  return (
    <>
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={e.title}
      sub={`${e.type} · ${clsL}${e.subject ? " · " + e.subject : ""}`}
      foot={
        <>
          {v.live ? (
            <button type="button" className="btn btn-danger-ghost" onClick={() => guard() && setAsking(true)}>
              <Icon name="trash" size={15} />
              Delete
            </button>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={onClose}>
            <Icon name="x" size={15} />
            Close
          </button>
        </>
      }
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
        <TcBadge t={e.type} /> <span className="chip">{clsL}</span> {e.subject ? <span className="chip accent">{e.subject}</span> : null}{" "}
        {e.due ? (
          <span className="t-diary-due">
            <Icon name="calendar" size={12} />
            Due {fdate(e.due)}
          </span>
        ) : null}
      </div>
      <div className="card" style={{ padding: 16, background: TC_HEX.noteBg, border: "1px solid var(--border)", marginBottom: 16 }}>
        <div style={{ fontSize: 14, lineHeight: 1.65, color: "var(--text)" }}>{e.body}</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: "var(--muted)" }}>
        <span>
          Posted by <strong style={{ color: "var(--text)" }}>{e.by}</strong>
        </span>
        <span>{fdate(e.date)}</span>
      </div>
    </DesignDrawer>
    <ConfirmPopup
      open={asking}
      onClose={() => setAsking(false)}
      title="Delete entry"
      heading="Delete this entry?"
      description={e.title}
      confirmLabel="Delete"
      onConfirm={() => { setAsking(false); onClose(); removeDiary(e.id); designToast("Entry deleted.", "ok"); }}
    />
    </>
  );
}

/* ---------- Submit teacher feedback (feedbackForm('teacher') + save-feedback) ---------- */
const FB_CATS = ["Academics", "Facilities", "Administration", "Timetable", "IT & Systems", "Other"];
function FeedbackForm({ open, onClose }: OP) {
  const v = useTcView();
  const { guard, setExt } = useTcUi();
  const [f, setF] = useState({ type: "Feedback" as "Feedback" | "Complaint", category: FB_CATS[0]!, subject: "", body: "" });
  const [err, setErr] = useState("");
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const save = () => {
    if (!guard()) return;
    if (!f.subject.trim() || !f.body.trim()) return setErr("Add a subject and details.");
    if (f.subject.trim().length > 160) return setErr(overLimitMsg("Subject", 160));
    if (f.body.trim().length > 2000) return setErr(overLimitMsg("Details", 2000));
    const subject = f.subject.trim();
    const nid = v.store.addFeedback({ date: v.today, type: f.type, subject, detail: f.body.trim(), category: f.category });
    setExt((e) => ({ ...e, cfMeta: { ...e.cfMeta, [`${v.today}|${subject}`]: { category: f.category } } }));
    onClose();
    designToast(`${nid} submitted. Status: Open.`);
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title="Submit teacher feedback"
      sub="Sent to the principal’s office."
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
        <input type="hidden" name="kind" value="teacher" />
        <div className="form-grid">
          <Field label="Type">
            <Sel name="type" opts={["Feedback", "Complaint"]} value={f.type} onChange={(x) => up({ type: x as typeof f.type })} />
          </Field>
          <Field label="Category" req>
            <Sel name="category" opts={FB_CATS} value={f.category} onChange={(x) => up({ category: x })} />
          </Field>
          <FI label="Subject" req cls="span2" type="text" name="subject" placeholder="Short summary" value={f.subject} onChange={(e) => up({ subject: e.target.value })} />
          <CharCount value={f.subject} max={160} />
          <Field label="Details" req cls="span2">
            <textarea name="body" placeholder="Describe the issue or feedback" value={f.body} onChange={(e) => up({ body: e.target.value })} />
          </Field>
          <CharCount value={f.body} max={2000} />
          <FormErr msg={err} cls="span2" />
        </div>
      </form>
    </DesignDrawer>
  );
}

/* ---------- feedback detail + responses (A['t-fb-view'] + threadHTML) ---------- */
function FbView({ id, open, onClose }: OP & { id: string }) {
  const v = useTcView();
  const c = v.complaints.find((x) => x.id === id);
  if (!c) return null;
  const steps = ["Open", "In Review", "Resolved"], idx = steps.indexOf(c.status);
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={c.subject}
      sub={`${c.id} · ${c.type} · ${c.category.replace(/ & /g, " And ")} · ${fdate(c.date)}`}
      foot={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          <Icon name="x" size={15} />
          Close
        </button>
      }
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <TcBadge t={c.status} /> <span className="chip">{c.category.replace(/ & /g, " And ")}</span> <span className="chip">{c.type}</span>
      </div>
      <div className="stepper" style={{ margin: "0 0 16px" }}>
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
      <div className="card" style={{ padding: "14px 16px", background: TC_HEX.noteBg, border: "1px solid var(--border)", marginBottom: 16 }}>
        <div style={{ fontSize: 13.5, lineHeight: 1.65, color: "var(--text)" }}>{c.body}</div>
      </div>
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
    </DesignDrawer>
  );
}

/* ---------- Schedule Online Class (openOnlineForm + save-online) ---------- */
function OnlineForm({ open, onClose }: OP) {
  const v = useTcView();
  const { guard, setExt, setUi } = useTcUi();
  const subsOf = (_c?: string) => v.subjects;
  const cls0 = v.myClasses[0] ?? "";
  const minDate = minTodayIso(v.today);
  const own = useOwnSubject();
  const [f, setF] = useState({ cls: cls0, subject: own(cls0) ?? subsOf(cls0)[0] ?? "", platform: "Zoom", date: nextSchoolDay(addDays(minDate, 3)), start: "10:00", dur: "40", link: "" });
  const [err, setErr] = useState("");
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const save = () => {
    if (!guard()) return;
    if (!f.date || !f.start) return setErr("Choose a date and a start time.");
    if (f.date < minDate || (f.date === v.today && toMin(f.start) <= toMin(nowHM()))) return setErr("Pick a time later than now — online classes can’t be scheduled in the past.");
    const s0 = toMin(f.start), e0 = s0 + +f.dur;
    const over = (o: V["online"][number]) => !o.cancelled && o.date === f.date && toMin(o.start) < e0 && toMin(o.start) + o.dur > s0;
    const c1 = v.online.find((o) => o.cls === f.cls && over(o));
    if (c1) return setErr(`${f.cls} already has ${c1.subject} online at ${t12(c1.start)} that day.`);
    const c2 = v.online.find((o) => o.teacher === v.TEACHER && over(o));
    if (c2) return setErr(`${v.TEACHER} is already hosting ${c2.cls} ${c2.subject} at ${t12(c2.start)}.`);
    const n = v.online.length + 2401;
    if (v.live && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(f.link.trim())) return setErr(`Paste the ${f.platform} link for this class. It must start with https://`);
    const link = v.live ? f.link.trim() : f.platform === "Zoom" ? `https://zoom.us/j/8${String(Date.now()).slice(-9)}` : `https://meet.google.com/bwa-${String(n).slice(-3)}x-${pad(v.online.length, 3)}`;
    const time = to12(f.start);
    v.store.addOnlineClass({ date: f.date, time, className: f.cls, subject: f.subject, platform: f.platform as "Zoom" | "Google Meet", meetingUrl: link, durationMin: +f.dur });
    setExt((e) => ({ ...e, onlineMeta: { ...e.onlineMeta, [`${f.date}|${time}|${f.cls}|${f.subject}`]: { dur: +f.dur } } }));
    setUi({ tOc: "all" });
    onClose();
    designToast("Online class scheduled", "ok", `${f.subject} · ${f.cls} · ${fdate(f.date)} ${t12(f.start)} on ${f.platform}.${v.live ? " Families see it in the parent portal." : ` ${v.TEACHER} and families were notified.`}`);
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title="Schedule Online Class"
      sub={v.live ? "Create the meeting in Zoom or Google Meet, then paste its link here." : "Creates the meeting link and records auto-attendance when class starts."}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="oc-form">
            <Icon name="video" size={15} />
            Schedule Class
          </button>
        </>
      }
    >
      <form id="oc-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          {v.myClasses.length > 1 ? (
            <Field label="Class">
              <Sel name="cls" opts={v.myClasses} value={f.cls} onChange={(x) => up({ cls: x, subject: own(x) ?? subsOf(x)[0] ?? "" })} />
            </Field>
          ) : null}
          <Field label="Subject">
            <Sel name="subject" opts={subsOf(f.cls)} value={f.subject} onChange={(x) => up({ subject: x })} />
          </Field>
          <Field label="Host Teacher" div>
            <input type="hidden" name="teacher" value={v.TEACHER} />
            <div className="ro-val">
              <Icon name="user" size={13} />
              {v.TEACHER} (you)
            </div>
          </Field>
          <Field label="Platform">
            <Sel name="platform" opts={["Zoom", "Google Meet"]} value={f.platform} onChange={(x) => up({ platform: x })} />
          </Field>
          <FI label="Date" req type="date" name="date" value={f.date} min={minDate} onChange={(e) => up({ date: e.target.value })} />
          <FI label="Start Time" req type="time" name="start" value={f.start} onChange={(e) => up({ start: e.target.value })} />
          <Field label="Duration">
            <Sel name="dur" opts={["30", "35", "40", "45", "60"].map((m) => [m, `${m} minutes`] as [string, string])} value={f.dur} onChange={(x) => up({ dur: x })} />
          </Field>
          {v.live ? <FI label="Meeting Link" req cls="span2" type="url" name="link" value={f.link} placeholder={f.platform === "Zoom" ? "https://zoom.us/j/…" : "https://meet.google.com/…"} onChange={(e) => up({ link: e.target.value })} /> : null}
        </div>
        <p className="sm muted mt">
          <Icon name="info" size={13} /> {v.live ? "Students and parents see the class and its Join link in their portal." : "Students and parents see the class in their portal; join logs feed Daily Attendance automatically."}
        </p>
        <FormErr msg={err} cls="mt-s" />
      </form>
    </DesignDrawer>
  );
}

/* ---------- online class log (openOnline + oc-cancel / undo-oc / oc-copy / oc-export / oc-log-f) ---------- */
function OnlineDrawer({ id, open, onClose }: OP & { id: string }) {
  const v = useTcView();
  const { guard, setExt } = useTcUi();
  const [logF, setLogF] = useState("all");
  const [asking, setAsking] = useState(false);
  const { removeOnline } = useTeacher();
  const o = v.online.find((x) => x.id === id);
  if (!o) return null;
  const S = v.ocSum(o);
  const host = S.st === "Scheduled" || S.st === "Cancelled" ? { t: "Not started", k: "gray", d: `Starts ${t12(o.start)}` } : { t: "On time", k: "green", d: `Joined ${t12(o.start)}` };
  const cnt = (k: string) => S.rows.filter((x) => x.st === k).length;
  const shown = S.rows.filter((x) => logF === "all" || (logF === "present" ? x.mins >= o.dur * 0.5 || /In class/.test(x.st) : !/^(Present|In class)$/.test(x.st)));
  const cancel = () => {
    if (!guard()) return;
    if (v.live) v.store.setOnlineStatus(o.id, "Cancelled");
    else setExt((e) => ({ ...e, onlineMeta: { ...e.onlineMeta, [o.id]: { ...(e.onlineMeta[o.id] ?? {}), cancelled: true } } }));
    onClose();
    designToast("Online class cancelled", "ok", `${o.subject} · ${o.cls} · ${fdate(o.date)} ${t12(o.start)}.${v.live ? " It no longer shows for families." : " Host, students and parents were notified."}`, {
      label: "Undo",
      icon: "undo",
      onClick: () => {
        if (v.live) v.store.setOnlineStatus(o.id, "Scheduled");
        else setExt((e) => ({ ...e, onlineMeta: { ...e.onlineMeta, [o.id]: { ...(e.onlineMeta[o.id] ?? {}), cancelled: false } } }));
        designToast("Class restored", "info", `${o.subject} · ${o.cls} is back on the schedule.`);
      },
    });
  };
  /** Design copyText(link, 'Meeting link copied'): clipboard → execCommand fallback → warn toast with the link. */
  const copy = () => {
    const text = o.link;
    const fallback = () => {
      let ok = false;
      try {
        const t = document.createElement("textarea");
        t.value = text;
        t.setAttribute("readonly", "");
        t.style.cssText = "position:fixed;opacity:0;top:0;left:0";
        document.body.appendChild(t);
        t.select();
        ok = document.execCommand("copy");
        t.remove();
      } catch {
        /* clipboard blocked */
      }
      designToast(ok ? "Meeting link copied" : "Copy the link below", ok ? "info" : "warn", ok ? text : `Your browser blocked clipboard access — select and copy: ${text}`);
    };
    try {
      if (navigator.clipboard && window.isSecureContext !== false) {
        navigator.clipboard.writeText(text).then(() => designToast("Meeting link copied", "info", text), fallback);
        return;
      }
    } catch {
      /* fall through */
    }
    fallback();
  };
  const exportLog = () =>
    dlCSV(`${o.id}-attendance-log.csv`, [
      ["Student", "Admission no.", "Status", "Joined", "Left", "Minutes", "Auto-marked"],
      ...S.rows.map((x) => [x.s.name, x.s.id, x.st, x.join || "", x.leave || "", x.mins, S.st === "Ended" ? (x.mins >= o.dur * 0.5 ? "Present" : "Absent") : "Pending"]),
    ]);
  return (
    <>
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={`${o.subject} · ${o.cls}`}
      sub={`${o.id} · ${WEEKDAY[dow(o.date)]}, ${fdate(o.date)} · ${t12(o.start)} – ${t12(fromMin(toMin(o.start) + o.dur))}`}
      foot={
        <>
          {v.live && ocState(o.date, o.start, o.dur, v.today, nowHM()) === "Scheduled" ? (
            <button type="button" className="btn btn-danger-ghost" onClick={() => guard() && setAsking(true)}>
              <Icon name="trash" size={15} />
              Delete
            </button>
          ) : null}
          {S.st === "Scheduled" ? (
            <button className="btn btn-danger-ghost" onClick={cancel}>
              <Icon name="slash" size={15} />
              Cancel class
            </button>
          ) : null}
          {!v.live && S.st !== "Scheduled" && S.st !== "Cancelled" ? (
            <button className="btn" onClick={exportLog}>
              <Icon name="download" size={15} />
              Export log
            </button>
          ) : null}
          <button className="btn btn-primary" onClick={onClose}>
            <Icon name="check" size={15} />
            Done
          </button>
        </>
      }
    >
      <section className="dsec">
        <div className="oc-dhead">
          <OcBadge st={S.st} />
          <PlatIc p={o.platform} />
          <span className="grow" />
          {!v.live && S.st !== "Scheduled" && S.st !== "Cancelled" ? (
            <span className="sm muted">
              {S.st === "Live" ? "Joined so far" : "Auto-marked present"}:{" "}
              <b className="strong">
                {S.st === "Ended" ? S.marked : S.joined}/{S.total}
              </b>
            </span>
          ) : null}
        </div>
        <dl className="kv mt-s">
          <dt>
            <Icon name="user" size={13} />
            Host
          </dt>
          <dd>
            {o.teacher} {v.live ? null : (<><span className={`hs ${host.k}`}>{host.t}</span> <span className="sm muted">{host.d}</span></>)}
          </dd>
          <dt>
            <Icon name="clock" size={13} />
            Duration
          </dt>
          <dd>{o.dur} minutes</dd>
          <dt>
            <Icon name="link" size={13} />
            Meeting link
          </dt>
          <dd className="row" style={{ gap: 8 }}>
            <span className="mono sm oc-link">{o.link}</span>
            <button className="btn btn-sm" onClick={copy}>
              <Icon name="file" size={13} />
              Copy
            </button>
          </dd>
        </dl>
      </section>
      {v.live ? (
        S.st === "Cancelled" ? (
          <section className="dsec">
            <div className="empty-row">This class was cancelled.</div>
          </section>
        ) : null
      ) : S.st === "Scheduled" || S.st === "Cancelled" ? (
        <section className="dsec">
          <div className="empty-row">{S.st === "Cancelled" ? "This class was cancelled. Students and the host were notified." : `Attendance will be recorded automatically from ${o.platform} once the class starts at ${t12(o.start)}.`}</div>
        </section>
      ) : (
        <section className="dsec">
          <div className="oc-kpis">
            <div>
              <b>{S.st === "Live" ? cnt("In class") : cnt("Present")}</b>
              <span>{S.st === "Live" ? "In class" : "On time"}</span>
            </div>
            <div>
              <b>{cnt("Late") + cnt("Late · in class")}</b>
              <span>Late</span>
            </div>
            <div>
              <b>{cnt("Left early")}</b>
              <span>Left early</span>
            </div>
            <div>
              <b>{cnt("Absent") + cnt("Not joined") + cnt("Waiting room")}</b>
              <span>{S.st === "Live" ? "Not joined" : "Absent"}</span>
            </div>
          </div>
          <div className="row-between mt">
            <span className="lbl-i">
              <Icon name="activity" size={13} />
              Auto-attendance log
            </span>
            <div className="segx " style={{ ["--n" as string]: 3, ["--i" as string]: ["all", "present", "issues"].indexOf(logF) }}>
              <span className="segx-thumb" />
              {[["all", "All"], ["present", "Present"], ["issues", "Issues"]].map(([k, l]) => (
                <button type="button" key={k} className={logF === k ? "on" : ""} aria-pressed={logF === k} onClick={() => setLogF(k!)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="table-wrap mt-s">
            <table className="table compact">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Status</th>
                  <th>In class</th>
                  <th className="r">Marked</th>
                </tr>
              </thead>
              <tbody id="oc-log" data-id={o.id}>
                {shown.length ? (
                  shown.map((x) => (
                    <tr key={x.s.id}>
                      <td>
                        <div className="person nw">
                          <Av name={x.s.name} />
                          <div className="cell-title">{x.s.name}</div>
                        </div>
                      </td>
                      <td className="nw">
                        <TcBadge t={x.st} kind={OC_ATT_K[x.st] || "gray"} />
                      </td>
                      <td className="nw num sm">
                        {x.join ? `${t12(x.join)} → ${x.leave ? t12(x.leave) : S.st === "Live" ? "now" : "—"}` : "—"}
                        <div className="cell-sub">{x.mins ? `${x.mins} min` : ""}</div>
                      </td>
                      <td className="r">
                        {S.st === "Ended" ? (
                          x.mins >= o.dur * 0.5 ? (
                            <span className="auto ok">
                              <Icon name="check" size={12} />
                              Present
                            </span>
                          ) : (
                            <span className="auto no">
                              <Icon name="x" size={12} />
                              Absent
                            </span>
                          )
                        ) : (
                          <span className="muted sm">after class</span>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4}>
                      <div className="empty-row">No students in this view.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </DesignDrawer>
    <ConfirmPopup
      open={asking}
      onClose={() => setAsking(false)}
      title="Delete online class"
      heading="Delete this online class?"
      description={`${o.subject} · ${o.cls} · ${fdate(o.date)} ${t12(o.start)}`}
      confirmLabel="Delete"
      onConfirm={() => { setAsking(false); onClose(); removeOnline(o.id); designToast("Online class deleted.", "ok"); }}
    />
    </>
  );
}

/* ---------- test: completed summary / edit / schedule (openTest + save-test / ts-del / undo-test) ---------- */
function TestOpen({ id, open, onClose }: OP & { id: string }) {
  const v = useTcView();
  const { reload } = useTeacher();
  const [marking, setMarking] = useState(false);
  const t = v.tests.find((x) => x.id === id);
  if (!t) return null;
  if (!t.done && t.mine) return <TestForm id={id} open={open} onClose={onClose} />;
  if (!t.done)
    return (
      <DesignDrawer
        open={open}
        onClose={onClose}
        title={`${t.subject} ${t.kind}`}
        sub={`${t.cls} · ${fdate(t.date)} · Scheduled`}
        foot={
          <button type="button" className="btn btn-primary" onClick={onClose}>
            <Icon name="x" size={15} />
            Close
          </button>
        }
      >
        <section className="dsec">
          <dl className="kv">
            <dt>
              <Icon name="book" size={13} />
              Title
            </dt>
            <dd>{t.title}</dd>
            {t.topics ? (
              <>
                <dt>
                  <Icon name="book" size={13} />
                  Topics
                </dt>
                <dd>{t.topics}</dd>
              </>
            ) : null}
            <dt>
              <Icon name="clock" size={13} />
              Time
            </dt>
            <dd>
              {t12(t.time)} · {t.dur} minutes
            </dd>
            <dt>
              <Icon name="award" size={13} />
              Marks
            </dt>
            <dd>Out of {t.marks}</dd>
          </dl>
          <p className="sm muted mt">
            <Icon name="info" size={13} /> This test was scheduled by someone else, so only they or the School Admin can change it.
          </p>
        </section>
      </DesignDrawer>
    );
  return (
    <>
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={`${t.subject} ${t.kind}`}
      sub={`${t.id} · ${t.cls} · ${fdate(t.date)} · Completed`}
      foot={
        <>
          {v.live && t.mine && t.date <= v.today ? (
            <button type="button" className="btn" onClick={() => setMarking(true)}>
              <Icon name="award" size={15} />
              Marks
            </button>
          ) : null}
        <button type="button" className="btn btn-primary" onClick={onClose}>
          <Icon name="x" size={15} />
          Close
        </button>
        </>
      }
    >
      <section className="dsec">
        <dl className="kv">
          <dt>
            <Icon name="book" size={13} />
            Topics
          </dt>
          <dd>{t.topics}</dd>
          <dt>
            <Icon name="user" size={13} />
            Teacher
          </dt>
          <dd>{t.teacher}</dd>
          <dt>
            <Icon name="award" size={13} />
            Marks
          </dt>
          <dd>Out of {t.marks}</dd>
        </dl>
      </section>
      <section className="dsec">
        {/* App tests carry only the class average (no per-student scores): highest / lowest / passed show "—". */}
        <div className="oc-kpis">
          <div>
            <b>{Math.round(t.avg)}%</b>
            <span>Class average</span>
          </div>
          <div>
            <b>—/{t.marks}</b>
            <span>Highest</span>
          </div>
          <div>
            <b>—/{t.marks}</b>
            <span>Lowest</span>
          </div>
          <div>
            <b>—</b>
            <span>Passed</span>
          </div>
        </div>
      </section>
    </DesignDrawer>
    <TestMarksDrawer testId={marking ? t.id : null} title={`${t.subject} ${t.kind}`} sub={`${t.cls} · ${fdate(t.date)}`} onClose={() => setMarking(false)} onSaved={() => void reload()} />
    </>
  );
}
function TestForm({ id, open, onClose }: OP & { id?: string }) {
  const v = useTcView();
  const { guard, setExt } = useTcUi();
  const t = id ? v.tests.find((x) => x.id === id) : undefined;
  const minDate = minTodayIso(v.today);
  const own = useOwnSubject();
  const [f, setF] = useState({
    cls: t?.cls ?? (!v.live && v.myClasses.includes("Class One-A") ? "Class One-A" : v.myClasses[0] ?? ""),
    subject: t?.subject ?? own(v.myClasses[0] ?? "") ?? "English",
    kind: t?.kind ?? "Quiz",
    marks: String(t?.marks ?? 20),
    date: t?.date ?? nextSchoolDay(addDays(minDate, 5)),
    time: t?.time ?? "09:00",
    dur: String(t?.dur ?? 20),
    title: t?.title ?? "",
    topics: t?.topics ?? "",
  });
  const [err, setErr] = useState("");
  const [asking, setAsking] = useState(false);
  const [marking, setMarking] = useState(false);
  const { reload } = useTeacher();
  const [other, setOther] = useState(!TEST_KINDS.includes(f.kind));
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const remove = () => {
    if (!guard() || !t) return;
    if (v.live) {
      v.store.removeTest(t.id);
      onClose();
      const undo = t.date >= v.today ? { label: "Undo", icon: "undo", onClick: () => v.store.addTest({ date: t.date, className: t.cls, subject: t.subject, title: t.title, totalMarks: t.marks, testType: t.kind, startTime: t.time, durationMin: t.dur, topics: t.topics }) } : undefined;
      return designToast("Test deleted", "ok", `${t.subject} ${t.kind.toLowerCase()} · ${t.cls} · ${fdate(t.date)}`, undo);
    }
    setExt((e) => ({ ...e, delTests: [...e.delTests, t.id] }));
    onClose();
    designToast("Test deleted", "ok", `${t.subject} ${t.kind.toLowerCase()} · ${t.cls} · ${fdate(t.date)}`, {
      label: "Undo",
      icon: "undo",
      onClick: () => {
        setExt((e) => ({ ...e, delTests: e.delTests.filter((x) => x !== t.id) }));
        designToast("Test restored", "info");
      },
    });
  };
  const save = () => {
    if (!guard()) return;
    if (!f.kind.trim()) return setErr("Enter the test or exam type.");
    if (!f.title.trim() || !f.topics.trim() || !f.date || !f.time || !(+f.marks > 0)) return setErr("Add a title, syllabus topics, date, time and total marks.");
    if (f.title.trim().length > 160) return setErr(overLimitMsg("Title", 160));
    if (f.topics.trim().length > 2000) return setErr(overLimitMsg("Syllabus topics", 2000));
    if (v.live && (!Number.isInteger(+f.marks) || +f.marks > 1000)) return setErr("Total marks must be a whole number between 1 and 1000.");
    if (f.date < minDate) return setErr("Tests can only be scheduled from today onwards.");
    if (dow(f.date) === 0) return setErr(`${fdate(f.date)} is a ${WEEKDAY[dow(f.date)]} — pick a school day.`);
    const moved = !t || f.cls !== t.cls || f.date !== t.date || f.time !== t.time || +f.dur !== t.dur;
    const other = moved ? v.tests.find((x) => x.id !== t?.id && x.cls === f.cls && x.date === f.date && sameTime({ time: f.time, dur: +f.dur }, x)) : undefined;
    if (other) return setErr(`${f.cls} already has a paper at that time on ${fdate(f.date)} (${other.subject} ${other.kind.toLowerCase()}). Choose another time.`);
    if (v.live && (!Number.isInteger(+f.dur) || +f.dur < 10 || +f.dur > 180)) return setErr("Duration must be a whole number of minutes between 10 and 180.");
    const kind = f.kind.trim(), details = { testType: kind, startTime: f.time, durationMin: +f.dur > 0 ? Math.round(+f.dur) : 20, topics: f.topics.trim() };
    const vals: Partial<TcTest> = { cls: f.cls, subject: f.subject, kind, title: f.title.trim(), topics: f.topics.trim(), date: f.date, time: f.time, dur: +f.dur || 20, marks: +f.marks, teacher: v.TEACHER };
    if (t) {
      v.store.updateTest(t.id, { className: f.cls, subject: f.subject, date: f.date, title: vals.title!, totalMarks: +f.marks, ...details });
      setExt((e) => ({ ...e, testMeta: { ...e.testMeta, [t.id]: { ...(e.testMeta[t.id] ?? {}), ...vals } } }));
    } else {
      v.store.addTest({ date: f.date, className: f.cls, subject: f.subject, title: vals.title!, totalMarks: +f.marks, ...details });
      setExt((e) => ({ ...e, testMeta: { ...e.testMeta, [`${f.date}|${f.cls}|${f.subject}|${vals.title}`]: { kind, time: f.time, dur: vals.dur, topics: vals.topics } } }));
    }
    onClose();
    designToast(t ? "Test updated" : "Test scheduled", "ok", `${f.subject} ${f.kind.toLowerCase()} · ${f.cls} · ${WEEKDAY[dow(f.date)]}, ${fdate(f.date)} at ${t12(f.time)}.`);
  };
  return (
    <>
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={t ? "Edit Test / Exam" : "Schedule Test / Exam"}
      sub={t ? `${t.id} · ${t.cls} · ${fdate(t.date)}` : "Add a quiz, test or exam to the class schedule."}
      foot={
        <>
          {t && !t.hasMarks && ocState(t.date, t.time, 0, v.today, nowHM()) === "Scheduled" ? (
            <button type="button" className="btn btn-danger-ghost" onClick={() => guard() && setAsking(true)}>
              <Icon name="trash" size={15} />
              Delete
            </button>
          ) : null}
          {t ? (
            <>
          {v.live && t.mine && t.date <= v.today ? (
            <button type="button" className="btn" onClick={() => setMarking(true)}>
              <Icon name="award" size={15} />
              Marks
            </button>
          ) : null}
            </>
          ) : null}
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="ts-form">
            <Icon name="save" size={15} />
            {t ? "Save Changes" : "Schedule Test / Exam"}
          </button>
        </>
      }
    >
      <form id="ts-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="id" value={t?.id ?? ""} />
        <div className="form-grid">
          {v.myClasses.length > 1 ? (
            <Field label="Class">
              <Sel name="cls" opts={v.myClasses} value={f.cls} onChange={(x) => up({ cls: x })} />
            </Field>
          ) : null}
          <Field label="Subject">
            <Sel name="subject" opts={v.subjects} value={f.subject} onChange={(x) => up({ subject: x })} />
          </Field>
          <Field label="Type">
            <Sel name="kind" opts={[...TEST_KINDS, OTHER_KIND]} value={other ? OTHER_KIND : f.kind} onChange={(x) => (setOther(x === OTHER_KIND), up({ kind: x === OTHER_KIND ? "" : x }))} />
          </Field>
          {other ? <FI label="Type Name" req type="text" name="kindName" maxLength={40} value={f.kind} placeholder="e.g. Pre-Board Exam" onChange={(e) => up({ kind: e.target.value })} /> : null}
          <FI label="Total Marks" req type="number" name="marks" min={5} max={100} value={f.marks} onChange={(e) => up({ marks: e.target.value })} />
          <FI label="Date" req type="date" name="date" value={f.date} min={minDate} onChange={(e) => up({ date: e.target.value })} />
          <FI label="Start Time" req type="time" name="time" value={f.time} onChange={(e) => up({ time: e.target.value })} />
          <FI label="Duration (minutes)" type="number" name="dur" min={10} max={180} value={f.dur} onChange={(e) => up({ dur: e.target.value })} />
          <Field label="Teacher" div>
            <input type="hidden" name="teacher" value={v.TEACHER} />
            <div className="ro-val">
              <Icon name="user" size={13} />
              {v.TEACHER} (you)
            </div>
          </Field>
        </div>
        <FI label="Title" req cls="mt" type="text" name="title" value={f.title} placeholder="e.g. Place value and money" onChange={(e) => up({ title: e.target.value })} />
        <CharCount value={f.title} max={160} />
        <Field label="Syllabus Topics" req cls="mt">
          <textarea name="topics" rows={3} placeholder="Chapters, pages or skills covered" value={f.topics} onChange={(e) => up({ topics: e.target.value })} />
        </Field>
        <CharCount value={f.topics} max={2000} />
        <TopicPicker className={f.cls} subject={f.subject} value={f.topics} onChange={(x) => up({ topics: x })} />
        <FormErr msg={err} cls="mt-s" />
      </form>
    </DesignDrawer>
    {t ? (
      <>
    <ConfirmPopup
      open={asking}
      onClose={() => setAsking(false)}
      title="Delete test"
      heading="Delete this test?"
      description={`${t.subject} ${t.kind} · ${t.cls} · ${fdate(t.date)}. Any marks entered for it are removed too.`}
      confirmLabel="Delete"
      onConfirm={() => { setAsking(false); remove(); }}
    />
    <TestMarksDrawer testId={marking ? t.id : null} title={`${t.subject} ${t.kind}`} sub={`${t.cls} · ${fdate(t.date)}`} onClose={() => setMarking(false)} onSaved={() => void reload()} />
      </>
    ) : null}
    </>
  );
}

/* ---------- PTM schedule / edit (openPtm teacher branch + save-ptm) ---------- */
function PtmForm({ id, open, onClose }: OP & { id?: string }) {
  const v = useTcView();
  const { guard, ext, setExt } = useTcUi();
  const p = id ? ext.ptms.find((x) => x.id === id) : undefined;
  const minDate = minTodayIso(v.today);
  const [f, setF] = useState<Omit<TcPtm, "id">>(
    p ?? { date: nextSchoolDay(addDays(minDate, 4)), start: "14:30", end: "14:50", cls: v.myClasses[0] || "Class One-A", teacher: v.TEACHER, sids: [], mode: "In person", venue: "", link: "", agenda: "", status: "Upcoming", notes: "" }
  );
  // Another teacher's meeting for a class they also teach: they may read it, not change it.
  const locked = Boolean(p) && !(p!.mine ?? p!.teacher === v.TEACHER);
  const [sibs, setSibs] = useState(true);
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const up = (x: Partial<typeof f>) => setF((y) => ({ ...y, ...x }));
  const pool = v.students.filter((s) => f.cls === "All classes" || s.cls === f.cls).sort((a, b) => a.cls.localeCompare(b.cls) || a.roll - b.roll);
  const famOf = (sid: string) => {
    const fam = v.stu(sid)?.familyId;
    return fam ? v.students.filter((s) => s.familyId === fam) : [];
  };
  const save = () => {
    if (locked || !guard()) return;
    if (!f.date || !f.start || !f.end || !f.agenda.trim()) return setErr("Add a date, start and end time, and the agenda.");
    if (toMin(f.end) <= toMin(f.start)) return setErr("The end time must be after the start time.");
    if (f.status === "Upcoming" && f.date < minDate) return setErr("Upcoming meetings need today’s date or later. Mark past meetings Completed or Cancelled.");
    if (f.status === "Completed" && f.date > minDate) return setErr("A meeting can’t be completed before its date.");
    if (f.mode === "Online" && !/^https:\/\/\S+/.test(f.link.trim())) return setErr("Online meetings need a secure meeting link (https://…).");
    let kids = f.sids;
    if (sibs && v.feat("siblings")) kids = [...new Set(kids.flatMap((sid) => (famOf(sid).length ? famOf(sid).map((s) => s.id) : [sid])))];
    const tch = v.TEACHER;
    const clash = ext.ptms.find((x) => x.id !== p?.id && x.status === "Upcoming" && f.status === "Upcoming" && (x.mine ?? x.teacher === tch) && x.date === f.date && toMin(x.start) < toMin(f.end) && toMin(x.end) > toMin(f.start));
    if (clash) return setErr(`${tch} already has ${clash.id} (${t12(clash.start)} – ${t12(clash.end)}) at that time.`);
    const vals = { ...f, teacher: tch, sids: kids, venue: f.venue.trim() || (f.mode === "Online" ? "" : "School"), link: f.link.trim(), agenda: f.agenda.trim(), notes: f.notes.trim() };
    const nid = p ? p.id : `PTM-${Math.max(300, ...ext.ptms.map((x) => +x.id.slice(4) || 0)) + 1}`;
    setExt((e) => ({ ...e, ptms: p ? e.ptms.map((x) => (x.id === p.id ? { ...vals, id: p.id } : x)) : [...e.ptms, { ...vals, id: nid }] }));
    onClose();
    const who = kids.length ? kids.map((sid) => v.stu(sid)?.name).join(", ") : f.cls === "All classes" ? "all families" : `every family in ${f.cls}`;
    designToast(p ? "Meeting saved" : "PTM scheduled", "ok", `${nid} · ${fdate(f.date)} ${t12(f.start)} · ${who}${p ? "" : ". Families see it in the parent portal."}`);
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title={locked ? "Meeting" : p ? "Edit Meeting" : "Schedule PTM"}
      sub={locked ? `Scheduled by ${p!.teacher}. Read only.` : p ? `${p.id} · ${p.cls} · ${fdate(p.date)}` : "Schedule a parent-teacher meeting for a class or specific students."}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          {locked ? null : (
          <button type="submit" className="btn btn-primary" form="ptm-form">
            <Icon name="save" size={15} />
            {p ? "Save Meeting" : "Schedule PTM"}
          </button>
          )}
        </>
      }
    >
      <form id="ptm-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="id" value={p?.id ?? ""} />
        <fieldset disabled={locked} style={{ display: "contents" }}>
        <div className="form-grid">
          <FI label="Date" req type="date" name="date" value={f.date} min={f.status === "Upcoming" ? minDate : undefined} onChange={(e) => up({ date: e.target.value })} />
          <Field label="Status">
            <Sel name="status" opts={["Upcoming", "Completed"]} value={f.status} onChange={(x) => up({ status: x as TcPtm["status"] })} />
          </Field>
          <FI label="Start Time" req type="time" name="start" value={f.start} onChange={(e) => up({ start: e.target.value })} />
          <FI label="End Time" req type="time" name="end" value={f.end} onChange={(e) => up({ end: e.target.value })} />
          {v.myClasses.length > 1 ? (
            <Field label="Class / Section">
              <Sel name="cls" opts={v.myClasses} value={f.cls} onChange={(x) => up({ cls: x, sids: f.sids.filter((sid) => v.stu(sid)?.cls === x) })} />
            </Field>
          ) : null}
          <FI label="Teacher" type="text" name="teacher" value={p?.teacher ?? v.TEACHER} readOnly style={{ background: TC_HEX.roBg, color: "var(--text-2)" }} />
          <Field label="Format">
            <Sel name="mode" opts={["In person", "Online"]} value={f.mode} onChange={(x) => up({ mode: x as TcPtm["mode"] })} />
          </Field>
          <FI label="Venue" type="text" name="venue" value={f.venue} placeholder="e.g. Room B-02" onChange={(e) => up({ venue: e.target.value })} />
        </div>
        <FI label="Meeting Link (for online meetings)" cls="mt" type="url" name="link" value={f.link} placeholder="https://meet.google.com/…" onChange={(e) => up({ link: e.target.value })} />
        <Field label="Agenda" req cls="mt">
          <textarea name="agenda" rows={3} placeholder="What will be discussed?" value={f.agenda} onChange={(e) => up({ agenda: e.target.value })} />
        </Field>
        <div className="ptm-sec-head">
          <span className="ptm-sec-title">
            <Icon name="users" size={14} /> Students
          </span>
          <span className="ptm-sec-sub">Optional — leave empty to invite every family in the selected class.</span>
        </div>
        <div className="search fp-search">
          <Icon name="search" size={15} />
          <input type="search" placeholder="Filter students by name…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter students" />
        </div>
        <div className="fam-pick" id="fam-pick">
          {pool.length ? (
            pool.map((s) => {
              const fam = v.feat("siblings") ? famOf(s.id) : [];
              return (
                <label className="fp-row" key={s.id} hidden={!!q.trim() && !`${s.name} ${s.cls}`.toLowerCase().includes(q.trim().toLowerCase())}>
                  <input type="checkbox" name="kid" value={s.id} checked={f.sids.includes(s.id)} onChange={(e) => up({ sids: e.target.checked ? [...f.sids, s.id] : f.sids.filter((x) => x !== s.id) })} />
                  <span className="fp-box">
                    <Icon name="tick" size={12} />
                  </span>
                  <Av name={s.name} />
                  <span className="fp-t">
                    <b>{s.name}</b>
                    <small>
                      {s.cls} · {s.guardianName}
                    </small>
                  </span>
                  {fam.length > 1 ? (
                    <span className="chip" title={`Linked family ${s.familyId}`}>
                      <Icon name="link" size={10} />
                      {" "}
                      {fam.length - 1} sibling{fam.length > 2 ? "s" : ""}
                    </span>
                  ) : null}
                </label>
              );
            })
          ) : (
            <div className="empty-row">No students in this class.</div>
          )}
        </div>
        {v.feat("siblings") ? (
          <label className="cp-check mt-s">
            <input type="checkbox" name="sibs" checked={sibs} onChange={(e) => setSibs(e.target.checked)} />
            <span className="cp-sw" />
            Include linked siblings of selected students
          </label>
        ) : null}
        <Field label="Outcome Notes" cls="mt">
          <textarea name="notes" rows={2} placeholder="Filled in after the meeting" value={f.notes} onChange={(e) => up({ notes: e.target.value })} />
        </Field>
        <FormErr msg={err} cls="mt-s" />
        </fieldset>
      </form>
    </DesignDrawer>
  );
}

/* ---------- Export attendance / marks (openExport + export-go) ---------- */
function ExportModal({ k, open, onClose }: OP & { k: "att" | "marks" }) {
  const v = useTcView();
  const { ui } = useTcUi();
  const def = exportDef(k, v, ui);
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
