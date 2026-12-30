"use client";

/**
 * App-only page (owner, 2026-12-17): year-end promotion. The class teacher recommends; the School Admin
 * confirms the campus plan and starts the new year. The Principal has no part in it.
 */

import { usePersistedState } from "@/lib/services/usePersistedState";
import { DateField } from "@/components/design/CalendarFilter";
import { passPct } from "@/lib/config/passMark";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { Badge, DesignDrawer, Field, FormError, PageHead, Stat } from "@/components/design/kit";
import { designToast } from "@/lib/design/toasts";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { useAuth } from "@/components/auth/AuthProvider";

type Action = "promote" | "repeat" | "pass_out" | "left";
type Decision = { action: Action; to_class?: string | null };
type Student = { id: string; admission_no: string; full_name: string; class_name: string; roll_no: number; campus_id: string };
type Batch = { id: string; campus_id: string; status: "draft" | "submitted" | "approved" | "rejected" | "applied"; reject_reason: string | null };
type Data = {
  session: { id: string; name: string; start_date: string; end_date: string };
  pendingCampuses: string[];
  classes: Array<{ name: string; campus_id: string }>;
  students: Student[];
  recommendations: Array<{ student_id: string; action: "promote" | "repeat"; note: string | null }>;
  batches: Batch[];
  items: Array<{ batch_id: string; student_id: string; from_class: string; action: Action; to_class: string | null }>;
  unpaid: Record<string, number>;
  /** Final Term marks of the running session, summed over the subjects entered so far. */
  results: Record<string, { obtained: number; total: number; subjects: number }>;
};

/** Owner, 2026-12-17: 40% and above is promoted, below 40% repeats. */
const PASS_PERCENT = passPct();
type Result = "pass" | "fail" | "none";
const resultOf = (r: Data["results"][string] | undefined): Result => (!r || !r.total ? "none" : (r.obtained * 100) / r.total >= PASS_PERCENT ? "pass" : "fail");
/** Null means there are no marks, so the School Admin has to choose. */
function autoDecision(data: Data, s: Student, map: Record<string, string>): Decision | null {
  const res = resultOf(data.results[s.id]);
  if (res === "none") return null;
  if (res === "fail") return { action: "repeat" };
  return map[s.class_name] === PASS_OUT ? { action: "pass_out" } : { action: "promote", to_class: map[s.class_name] || null };
}

const ROLE_LABEL = { admin: "School Admin", teacher: "Teacher" };
const ACTION_LABEL: Record<Action, string> = { promote: "Promote", repeat: "Repeat", pass_out: "Pass Out", left: "Left School" };
const ACTION_KIND: Record<Action, string> = { promote: "green", repeat: "amber", pass_out: "blue", left: "gray" };
const STATUS: Record<Batch["status"], [string, string]> = {
  draft: ["Draft", "gray"],
  submitted: ["Waiting For Approval", "amber"],
  approved: ["Confirmed", "green"],
  rejected: ["Sent Back", "red"],
  applied: ["Applied", "green"],
};
const PASS_OUT = "__pass_out";
const GRADES = ["playgroup", "nursery", "prep", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const gradeIndex = (cls: string) => {
  const g = cls.replace(/-[^-]*$/, "").toLowerCase();
  const n = g.match(/\d+/);
  if (n) return GRADES.indexOf("one") + Number(n[0]) - 1;
  return GRADES.findIndex((w) => new RegExp(`\\b${w}\\b`).test(g));
};
/** Suggested "goes to" for a class: the same section one grade up when it exists. Blank means the admin has to choose. */
function suggestNext(cls: string, all: string[]) {
  const i = gradeIndex(cls);
  if (i < 0) return "";
  const up = all.filter((c) => gradeIndex(c) === i + 1);
  const sec = cls.match(/-([^-]*)$/)?.[1];
  return up.find((c) => c.endsWith(`-${sec}`)) ?? up[0] ?? "";
}

async function post(body: Record<string, unknown>) {
  const res = await fetch("/api/promotion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error || "Could not save. Try again.");
  return json;
}

export function PromotionView({ role }: { role: "admin" | "teacher" }) {
  const { activeSchool, session } = useAuth();
  const campusName = activeSchool?.campuses.find((c) => c.id === session?.user.campus_id)?.name ?? "";
  const live = isSupabaseConfigured();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/promotion", { cache: "no-store" }).catch(() => null);
    if (!res) return setError("Could not load the promotion data. Check your connection and reload.");
    const json = await res.json().catch(() => null);
    if (!res.ok) return setError(json?.error || "Could not load the promotion data.");
    setError("");
    setData(json as Data);
  }, []);
  useEffect(() => {
    if (live) void load();
  }, [live, load]);

  const run = useCallback(
    async (body: Record<string, unknown>, done: string) => {
      if (lock.current) return false;
      lock.current = true;
      setBusy(true);
      try {
        await post(body);
        await load();
        designToast(done, "ok");
        return true;
      } catch (e) {
        // Part of a bulk save may have gone through: show what is really stored.
        await load().catch(() => {});
        designToast((e as Error).message, "err");
        return false;
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [load]
  );

  const head = (sub: string, actions?: React.ReactNode) => (
    <PageHead crumb={campusName ? <>{activeSchool?.name ?? "School"}<span>/</span>{campusName}</> : activeSchool?.name ?? "School"} role={ROLE_LABEL[role]} title="Promotion" sub={sub} actions={actions} />
  );
  if (!live) return <>{head("Move students to their next class at the end of the year.")}<div className="card"><div className="empty-row">Promotion works with the live database.</div></div></>;
  if (error) return <>{head("Move students to their next class at the end of the year.")}<div className="card"><div className="empty-row">{error}</div></div></>;
  if (!data) return <>{head("Move students to their next class at the end of the year.")}<div className="card"><div className="empty-row">Loading…</div></div></>;

  if (role === "teacher") return <TeacherPanel data={data} head={head} run={run} busy={busy} />;
  return <AdminPanel data={data} head={head} run={run} busy={busy} />;
}

type PanelProps = {
  data: Data;
  head: (sub: string, actions?: React.ReactNode) => React.ReactNode;
  run: (body: Record<string, unknown>, done: string) => Promise<boolean>;
  busy: boolean;
};

function TeacherPanel({ data, head, run, busy }: PanelProps) {
  const rec = new Map(data.recommendations.map((r) => [r.student_id, r.action]));
  const savedNotes = new Map(data.recommendations.map((r) => [r.student_id, r.note ?? ""]));
  const [notes, setNotes] = useState<Record<string, string>>(() => Object.fromEntries(data.recommendations.map((r) => [r.student_id, r.note ?? ""])));
  const [query, setQuery] = useState("");
  const [cls, setCls] = useState("all");
  const [tab, setTab] = useState<"all" | "none" | "promote" | "repeat">("all");
  const classes = [...new Set(data.students.map((s) => s.class_name))].sort();
  const needle = query.trim().toLowerCase();
  const scoped = data.students
    .filter((s) => (cls === "all" || s.class_name === cls) && (!needle || `${s.full_name} ${s.admission_no}`.toLowerCase().includes(needle)))
    .sort((a, b) => a.class_name.localeCompare(b.class_name) || a.roll_no - b.roll_no);
  const inTab = (s: Student, t: typeof tab) => t === "all" || (t === "none" ? !rec.has(s.id) : rec.get(s.id) === t);
  const shown = scoped.filter((s) => inTab(s, tab));
  /** Students on screen who have no recommendation yet; one click promotes them all. */
  const left = shown.filter((s) => !rec.has(s.id));
  const [asking, setAsking] = useState(false);
  const promoteLeft = async () => {
    setAsking(false);
    await run({ action: "recommend", recommendation: "promote", items: left.map((s) => ({ student_id: s.id, note: notes[s.id] ?? "" })) }, `Promote recommended for ${left.length} student${left.length === 1 ? "" : "s"}.`);
  };
  const many = classes.length > 1;
  const tabs = [["all", "All"], ["none", "Not Given"], ["promote", "Promote"], ["repeat", "Repeat"]] as const;
  return (
    <>
      {head(`Your recommendation for session ${data.session.name}. The School Admin makes the final plan.`)}
      {data.students.length ? (
        <div className="pg-filters mb">
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search…" aria-label="Search students" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {many ? <SearchSelect compact aria-label="Filter by class" opts={[["all", "All Classes"], ...classes]} value={cls} onChange={setCls} /> : null}
          {needle || cls !== "all" || tab !== "all" ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setQuery(""); setCls("all"); setTab("all"); }}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="card">
        {data.students.length ? (
          <>
            <div className="toolbar att-filter">
              <div className="seg-pills">
                <div className="segx" role="tablist">
                  {tabs.map(([k, label]) => (
                    <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
                      {label} ({scoped.filter((s) => inTab(s, k)).length})
                    </button>
                  ))}
                </div>
              </div>
              <span className="grow" />
              {left.length ? (
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setAsking(true)}>
                  <Icon name="check" size={15} />
                  Promote Remaining ({left.length})
                </button>
              ) : null}
            </div>
            <div className="table-wrap">
              <table className="table promo-t">
                <thead>
                  <tr>
                    <th>Roll</th>
                    <th>Student</th>
                    {many ? <th>Class</th> : null}
                    <th>Recommendation</th>
                    <th>Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((s) => {
                    const cur = rec.get(s.id);
                    return (
                      <tr key={s.id}>
                        <td className="num">{s.roll_no}</td>
                        <td>
                          <div className="cell-title">{s.full_name}</div>
                        </td>
                        {many ? <td className="nw">{s.class_name}</td> : null}
                        <td className="nw">
                          <div className="promo-acts promo-seg">
                            {(["promote", "repeat"] as const).map((a) => (
                              <button key={a} type="button" className={cur === a ? `on ${a}` : ""} disabled={busy} aria-pressed={cur === a} onClick={() => run({ action: "recommend", student_id: s.id, recommendation: a, note: notes[s.id] ?? "" }, `${ACTION_LABEL[a]} recommended for ${s.full_name}.`)}>
                                {ACTION_LABEL[a]}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td>
                          <input className="promo-in" type="text" maxLength={300} placeholder="Add a remark…" aria-label={`Remark for ${s.full_name}`} value={notes[s.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [s.id]: e.target.value }))} onBlur={(e) => {
                            // Leaving for Promote / Repeat saves the remark with that click; anywhere else, save it now.
                            const to = (e.relatedTarget as HTMLElement | null)?.closest(".promo-acts");
                            if ((to && to.closest("tr") === e.currentTarget.closest("tr")) || !cur || busy) return;
                            if ((notes[s.id] ?? "").trim() === (savedNotes.get(s.id) ?? "")) return;
                            void run({ action: "recommend", student_id: s.id, recommendation: cur, note: notes[s.id] ?? "" }, `Remark saved for ${s.full_name}.`);
                          }} />
                          {!cur && (notes[s.id] ?? "").trim() ? <div className="cell-sub">Choose Promote or Repeat to save this remark.</div> : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!shown.length ? <div className="empty-row">No students match this filter.</div> : null}
            </div>
          </>
        ) : (
          <div className="empty-row">You are not the class teacher of any class with students.</div>
        )}
      </div>
      <ConfirmPopup
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => void promoteLeft()}
        tone="info"
        title="Promote Remaining"
        heading={`Recommend Promote for ${left.length} student${left.length === 1 ? "" : "s"}?`}
        description="Students you already marked stay as they are. You can change anyone afterwards."
        confirmLabel="Yes, Promote"
      />
    </>
  );
}

function AdminPanel({ data, head, run, busy }: PanelProps) {
  const batch = data.batches[0];
  const editable = !batch || batch.status === "draft" || batch.status === "rejected";
  const classNames = useMemo(() => [...new Set(data.classes.map((c) => c.name))].sort((a, b) => gradeIndex(a) - gradeIndex(b) || a.localeCompare(b)), [data.classes]);
  const fromClasses = useMemo(() => [...new Set(data.students.map((s) => s.class_name))].sort((a, b) => gradeIndex(a) - gradeIndex(b) || a.localeCompare(b)), [data.students]);
  const rec = useMemo(() => new Map(data.recommendations.map((r) => [r.student_id, r])), [data.recommendations]);
  const saved = useMemo(() => new Map(data.items.map((i) => [i.student_id, i])), [data.items]);

  const suggested = useMemo(() => {
    const m: Record<string, string> = {};
    for (const c of fromClasses) {
      const of = data.items.filter((i) => i.from_class === c);
      m[c] = of.find((i) => i.action === "promote")?.to_class ?? (of.some((i) => i.action === "pass_out") ? PASS_OUT : suggestNext(c, classNames));
    }
    return m;
  }, [data.items, fromClasses, classNames]);
  // A plan only stores students with a decision, so the chosen "Goes to" is kept on its own, per session.
  const { session: login } = useAuth();
  const [picks, setPicks] = usePersistedState<Record<string, string>>("promotionNext", {}, login?.user.id);
  const map = useMemo(
    () => ({ ...suggested, ...Object.fromEntries(fromClasses.flatMap((c) => (editable && picks[`${data.session.id}:${c}`] !== undefined ? [[c, picks[`${data.session.id}:${c}`]!]] : []))) }),
    [suggested, fromClasses, picks, editable, data.session.id]
  );
  /** Only the students the admin changed by hand; everyone else follows the class map. */
  const handSet = (next: Record<string, string>): Record<string, Decision> => {
    const byId = new Map(data.students.map((s) => [s.id, s]));
    return Object.fromEntries(
      data.items
        .filter((i) => {
          const s = byId.get(i.student_id);
          const auto = s ? autoDecision(data, s, next) : null;
          return !auto || auto.action !== i.action || (i.action === "promote" && auto.to_class !== i.to_class);
        })
        .map((i) => [i.student_id, { action: i.action, to_class: i.to_class }])
    );
  };
  const [own, setOwn] = useState<Record<string, Decision>>(() => handSet(map));
  // The kept "Goes to" loads after the first render: until the admin edits, sort out again who was set by hand.
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) setOwn(handSet(map));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | Result>("all");
  /** Class opened from the class list; null shows the list. */
  const [cls, setCls] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [starting, setStarting] = useState(false);
  /** Pass Out / Left School waiting for the "Move to Alumni?" answer. */
  const [moving, setMoving] = useState<{ students: Student[]; action: "pass_out" | "left" } | null>(null);
  const choose = (s: Student, k: Action) => {
    touched.current = true;
    if (k === "pass_out" || k === "left") return setMoving({ students: [s], action: k });
    setOwn((o) => ({ ...o, [s.id]: { action: k, to_class: k === "promote" ? toNext(s) : null } }));
  };

  const decide = (s: Student): Decision | null => {
    if (!editable) {
      const i = saved.get(s.id);
      if (i) return { action: i.action, to_class: i.to_class };
    }
    return own[s.id] ?? autoDecision(data, s, map);
  };
  const all = data.students.map((s) => ({ s, d: decide(s) }));
  const count = (a: Action) => all.filter((x) => x.d?.action === a).length;
  const open = all.filter((x) => x.d?.action === "promote" && !x.d.to_class).length;
  const undecided = all.filter((x) => !x.d).length;
  const items = () => all.flatMap(({ s, d }) => (d ? [{ student_id: s.id, action: d.action, to_class: d.action === "promote" ? d.to_class : null }] : []));
  const inClass = all.filter((x) => x.s.class_name === cls).sort((a, b) => a.s.roll_no - b.s.roll_no);
  const needle = query.trim().toLowerCase();
  const shown = inClass.filter(({ s }) => (filter === "all" || resultOf(data.results[s.id]) === filter) && (!needle || `${s.full_name} ${s.admission_no}`.toLowerCase().includes(needle)));
  const selected = shown.filter((x) => picked.has(x.s.id));
  const openClass = (c: string | null) => {
    setCls(c);
    setPicked(new Set());
    setQuery("");
    setFilter("all");
  };
  const toNext = (s: Student) => (map[s.class_name] === PASS_OUT ? null : map[s.class_name] || null);
  const bulk = (a: Action) => {
    touched.current = true;
    if (a === "pass_out" || a === "left") return setMoving({ students: selected.map((x) => x.s), action: a });
    setOwn((o) => ({ ...o, ...Object.fromEntries(selected.map(({ s }) => [s.id, { action: a, to_class: a === "promote" ? toNext(s) : null }])) }));
    designToast(`${selected.length} ${selected.length === 1 ? "student" : "students"} set to ${ACTION_LABEL[a]}.`, "ok");
    setPicked(new Set());
  };
  const classStatus = (rows: typeof all): [string, string] => {
    if (batch && !editable) return STATUS[batch.status];
    if (rows.some((x) => x.d?.action === "promote" && !x.d.to_class)) return ["Choose Next Class", "amber"];
    const left = rows.filter((x) => !x.d).length;
    if (left) return [`${left} To Decide`, "amber"];
    if (batch?.status === "rejected") return STATUS.rejected;
    const same = rows.every(({ s, d }) => {
      const i = saved.get(s.id);
      return d && i && i.from_class === s.class_name && i.action === d.action && (d.action !== "promote" || i.to_class === d.to_class);
    });
    return same ? ["Saved", "green"] : ["Not Started", "gray"];
  };
  const submit = () => {
    if (undecided) return designToast(`${undecided} student${undecided === 1 ? " has" : "s have"} no Final Term marks. Choose a decision for them first.`, "err");
    if (open) return designToast(`Choose the next class for ${open} student${open === 1 ? "" : "s"}.`, "err");
    setConfirm(true);
  };

  const actions = editable ? (
    <>
      <button type="button" className="btn" disabled={busy || !all.length} onClick={() => run({ action: "save", items: items().filter((i) => i.action !== "promote" || i.to_class) }, "Draft saved.")}>
        <Icon name="save" size={14} />
        Save Draft
      </button>
      <button type="button" className="btn btn-primary" disabled={busy || !all.length} onClick={submit}>
        <Icon name="send" size={14} />
        Confirm Promotion
      </button>
    </>
  ) : batch?.status === "approved" ? (
    <>
      <button type="button" className="btn" disabled={busy} onClick={() => run({ action: "reopen" }, "Plan is open for changes.")}>
        <Icon name="edit" size={14} />
        Edit Plan
      </button>
      <button type="button" className="btn btn-primary" disabled={busy || data.pendingCampuses.length > 0} onClick={() => setStarting(true)}>
        <Icon name="calendar" size={14} />
        Start New Year
      </button>
    </>
  ) : null;

  return (
    <>
      {head(`Decide where every student goes after session ${data.session.name}. Nothing changes until the new year is started.`, actions)}
      {batch && batch.status !== "draft" ? (
        <div className="info-box mb">
          <Icon name="info" size={18} />
          <div>
            <b>Plan status: {STATUS[batch.status][0]}</b>
            <p className="sm muted mt-s" style={{ marginBottom: 0 }}>
              {batch.status === "approved" ? (data.pendingCampuses.length ? `Waiting for these campuses to confirm: ${data.pendingCampuses.join(", ")}. The new year can start after that.` : "You can start the new year.") : "Not confirmed yet."}
            </p>
          </div>
        </div>
      ) : null}
      {!all.length ? (
        <div className="card">
          <div className="empty-row">This campus has no active students.</div>
        </div>
      ) : (
        <>
          {cls === null ? (
            <div className="card">
              <div className="card-head">
                <div>
                  <h3>
                    <span className="h-ic t-green">
                      <Icon name="grid" size={15} />
                    </span>
                    Class plan
                  </h3>
                  <p>
                    {all.length} students in {fromClasses.length} classes
                    {editable && undecided ? ` · ${undecided} still to decide (no Final Term marks)` : ""}
                  </p>
                </div>
              </div>
              <div className="table-wrap">
                <table className="table promo-cls">
                  <thead>
                    <tr>
                      <th>Class</th>
                      <th>Students</th>
                      <th>Goes to</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {fromClasses.map((c) => {
                      const rows = all.filter((x) => x.s.class_name === c);
                      const [label, kind] = classStatus(rows);
                      const to = map[c];
                      return (
                        <tr key={c} data-class={c}>
                          <td className="nw">
                            <div className="cell-title">{c}</div>
                          </td>
                          <td data-label="Students">{rows.length}</td>
                          <td className="promo-sel" data-label="Goes to">
                            {editable ? (
                              <SearchSelect compact aria-label={`Next class for ${c}`} placeholder="Choose next class" opts={[...classNames.filter((x) => x !== c), [PASS_OUT, "Pass Out (last class)"]]} value={to ?? ""} onChange={(x) => { touched.current = true; setPicks((m) => ({ ...m, [`${data.session.id}:${c}`]: x })); }} />
                            ) : (
                              [...new Set(rows.map((x) => (x.d?.action === "promote" ? x.d.to_class : null)).filter(Boolean))].join(", ") || (rows.some((x) => x.d?.action === "pass_out") ? "Pass Out" : "—")
                            )}
                          </td>
                          <td className="nw" data-label="Status">
                            <Badge kind={kind}>{label}</Badge>
                          </td>
                          <td className="nw">
                            <div className="promo-acts">
                              <button type="button" className="btn btn-sm" onClick={() => openClass(c)}>
                                <Icon name="users" size={13} />
                                Review Students
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
          <>
          <div className="pg-filters mb">
            <button type="button" className="btn btn-sm" onClick={() => openClass(null)}>
              <Icon name="undo" size={13} />
              All Classes
            </button>
            <b>{cls}</b>
            <div className="search">
              <Icon name="search" size={15} />
              <input type="search" placeholder="Search…" aria-label="Search student" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            {needle || filter !== "all" ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setQuery(""); setFilter("all"); }}>
                <Icon name="x" size={13} />
                Reset
              </button>
            ) : null}
          </div>
          <div className="card">
            <div className="toolbar att-filter">
              <div className="seg-pills">
                <div className="segx" role="tablist">
                  {([["all", "All"], ["pass", "Pass"], ["fail", "Fail"], ["none", "No Marks"]] as const).map(([k, label]) => (
                    <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>
                      {label} ({k === "all" ? inClass.length : inClass.filter((x) => resultOf(data.results[x.s.id]) === k).length})
                    </button>
                  ))}
                </div>
              </div>
              <span className="grow" />
              <span className="sm muted">Pass mark {PASS_PERCENT}%</span>
            </div>
            {editable && selected.length ? (
              <div className="t-att-tb1 promo-bar promo-bulk">
                <b>{selected.length} selected</b>
                <span className="grow" />
                {(Object.keys(ACTION_LABEL) as Action[]).map((k) => (
                  <button key={k} type="button" className="btn btn-sm" onClick={() => bulk(k)}>
                    {ACTION_LABEL[k]}
                  </button>
                ))}
              </div>
            ) : null}
            {shown.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      {editable ? (
                        <th>
                          <input type="checkbox" className="promo-cb" aria-label={`Select all ${shown.length} students`} checked={selected.length === shown.length} onChange={(e) => setPicked(e.target.checked ? new Set(shown.map((x) => x.s.id)) : new Set())} />
                        </th>
                      ) : null}
                      <th>Student</th>
                      <th>Final %</th>
                      <th>Teacher remarks</th>
                      <th>Fees</th>
                      <th>Decision</th>
                      <th>Next class</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(({ s, d }) => {
                      const r = rec.get(s.id), due = data.unpaid[s.id] ?? 0, m = data.results[s.id], res = resultOf(m);
                      return (
                        <tr key={s.id} data-student={s.admission_no}>
                          {editable ? (
                            <td>
                              <input
                                type="checkbox"
                                className="promo-cb"
                                aria-label={`Select ${s.full_name}`}
                                checked={picked.has(s.id)}
                                onChange={(e) =>
                                  setPicked((p) => {
                                    const next = new Set(p);
                                    if (e.target.checked) next.add(s.id);
                                    else next.delete(s.id);
                                    return next;
                                  })
                                }
                              />
                            </td>
                          ) : null}
                          <td>
                            <div className="cell-title">{s.full_name}</div>
                            <div className="cell-sub">{s.admission_no}</div>
                          </td>
                          <td className="nw">
                            {res === "none" ? (
                              <span className="muted">—</span>
                            ) : (
                              <>
                                <div className={res === "fail" ? "cell-title promo-fail" : "cell-title"}>{Math.floor((m!.obtained * 1000) / m!.total) / 10}%</div>
                                <div className="cell-sub">
                                  {m!.obtained}/{m!.total} · {m!.subjects} {m!.subjects === 1 ? "subject" : "subjects"}
                                </div>
                              </>
                            )}
                          </td>
                          <td className="promo-note">
                            {r ? (
                              <>
                                <Badge kind={ACTION_KIND[r.action]}>{ACTION_LABEL[r.action]}</Badge>
                                {r.note ? <div className="cell-sub">{r.note}</div> : null}
                              </>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                          <td className="nw">{due ? <Badge kind="red">{`${due} unpaid`}</Badge> : <span className="muted">Clear</span>}</td>
                          <td className="promo-sel">
                            {editable ? (
                              <SearchSelect compact aria-label={`Decision for ${s.full_name}`} placeholder="Choose" opts={(Object.keys(ACTION_LABEL) as Action[]).map((k) => [k, ACTION_LABEL[k]])} value={d?.action ?? ""} onChange={(k) => choose(s, k as Action)} />
                            ) : d ? (
                              <Badge kind={ACTION_KIND[d.action]}>{ACTION_LABEL[d.action]}</Badge>
                            ) : null}
                          </td>
                          <td className="promo-sel">
                            {!d ? (
                              <span className="muted">—</span>
                            ) : d.action !== "promote" ? (
                              <span className="muted">{d.action === "repeat" ? s.class_name : "Alumni"}</span>
                            ) : editable ? (
                              <SearchSelect compact aria-label={`Next class for ${s.full_name}`} placeholder="Choose class" opts={classNames.filter((x) => x !== s.class_name)} value={d.to_class ?? ""} onChange={(x) => { touched.current = true; setOwn((o) => ({ ...o, [s.id]: { action: "promote", to_class: x } })); }} />
                            ) : (
                              d.to_class
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-row">No students match.</div>
            )}
          </div>
          </>
          )}
        </>
      )}
      <ConfirmPopup
        open={confirm}
        onClose={() => setConfirm(false)}
        tone="info"
        title="Confirm promotion"
        heading={`${count("promote")} promoted, ${count("repeat")} repeating, ${count("pass_out")} passing out, ${count("left")} leaving`}
        description="Students do not move yet. They move when the new year is started, and you can edit the plan until then."
        confirmLabel="Yes, Confirm"
        onConfirm={async () => {
          setConfirm(false);
          await run({ action: "submit", items: items() }, "Promotion confirmed.");
        }}
      />
      <ConfirmPopup
        open={!!moving}
        onClose={() => setMoving(null)}
        tone="info"
        title="Move to Alumni"
        heading={moving ? `Move ${moving.students.length === 1 ? moving.students[0]!.full_name : `${moving.students.length} students`} to Alumni as ${ACTION_LABEL[moving.action]}?` : ""}
        description={`This happens now. They leave the class list, attendance, marks entry and new fee challans.${moving?.action === "left" ? " Their parents lose access to them." : ""} You can undo it with Move Back on the Alumni page.`}
        confirmLabel="Yes, Move"
        onConfirm={async () => {
          const m = moving!;
          setMoving(null);
          const n = m.students.length;
          if (await run({ action: "move_to_alumni", outcome: m.action, student_ids: m.students.map((s) => s.id) }, `${n === 1 ? m.students[0]!.full_name : `${n} students`} moved to Alumni.`)) setPicked(new Set());
        }}
      />
      <StartYearDrawer open={starting} onClose={() => setStarting(false)} session={data.session} run={run} busy={busy} />
    </>
  );
}

function StartYearDrawer({ open, onClose, session, run, busy }: { open: boolean; onClose: () => void; session: Data["session"]; run: PanelProps["run"]; busy: boolean }) {
  const plusYear = (d: string) => `${Number(d.slice(0, 4)) + 1}${d.slice(4).replace("-02-29", "-02-28")}`;
  const y = Number(session.start_date.slice(0, 4)) + 1;
  const [f, setF] = useState({ name: `${y}–${String((y + 1) % 100).padStart(2, "0")}`, start: plusYear(session.start_date), end: plusYear(session.end_date) });
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState("");
  const save = async () => {
    if (!f.name.trim() || !f.start || !f.end) return setErr("Enter the session name, start date and end date.");
    if (f.end <= f.start) return setErr("The end date must be after the start date.");
    if (!sure) return setErr("Tick the box to confirm. This cannot be undone.");
    setErr("");
    if (await run({ action: "start_year", name: f.name.trim(), start_date: f.start, end_date: f.end }, `Session ${f.name.trim()} has started.`)) onClose();
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title="Start New Year"
      sub={`Closes session ${session.name} and applies the confirmed plan of every campus.`}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>
            <Icon name="check" size={15} />
            Start New Year
          </button>
        </>
      }
    >
      <div className="danger-box">
        <Icon name="alert" size={18} />
        <div>
          <b>This cannot be undone.</b>
          <p className="sm muted mt-s" style={{ marginBottom: 0 }}>
            Students move to their new classes on every campus, pass-outs move to Alumni, and classes and fee amounts are copied into the new session. Fee challans and receipts stay visible. Last year’s marks and attendance stay on record but leave the everyday screens, so print any result cards you need first.
          </p>
        </div>
      </div>
      <div className="form-grid mt">
        <Field label="Session name" req cls="span2">
          <input type="text" maxLength={40} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Starts" req>
          <DateField value={f.start} onChange={(value) => setF({ ...f, start: value })} />
        </Field>
        <Field label="Ends" req>
          <DateField value={f.end} onChange={(value) => setF({ ...f, end: value })} />
        </Field>
      </div>
      <label className="promo-check mt">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} />
        <span>I have checked the plans and want to start the new year.</span>
      </label>
      <FormError msg={err} cls="mt-s" />
    </DesignDrawer>
  );
}
