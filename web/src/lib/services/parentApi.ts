import { sessionEnded } from "@/lib/services/sessionEnded";
import type { FeeChallan, FeePayment, Student } from "@/lib/types/domain";
import { fromDbId } from "@/lib/supabase/idMap";
import { appDate } from "@/lib/config/demoDate";
import type { ParentData, ParentMessage } from "./parentStore";

/** Thin client for /api/parent/*. Used by parentStore only when the Supabase backend flag is on. */

type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const str = (v: unknown) => (v == null ? "" : String(v));

async function call(method: string, url: string, body?: unknown): Promise<Row> {
  const res = await fetch(url, {
    method,
    // A read that never answers must end in "Could Not Load" with Try Again, not an endless placeholder.
    signal: method === "GET" ? AbortSignal.timeout(30_000) : undefined,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  if (res.status === 401) return sessionEnded();
  const json = (await res.json().catch(() => null)) as (Row & { error?: string }) | null;
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json;
}

/** admission no -> database id of the linked children (filled by apiFetchParent). */
const admToDb = new Map<string, string>();
const rows = (v: unknown) => (v ?? []) as Row[];
/** "10:00:00" / "10:00" -> "10:00 AM"; already-formatted values pass through. */
const to12 = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(t);
  if (!m) return t;
  const h = +m[1]!;
  return `${String(h % 12 || 12).padStart(2, "0")}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
};

export async function apiFetchParent(): Promise<ParentData> {
  const [first, fb] = await Promise.all([call("GET", "/api/parent/children"), call("GET", "/api/parent/feedback")]);
  const all = rows(first.children).slice().sort((a, b) => str(a.admission_no).localeCompare(str(b.admission_no)));
  const perChild = await Promise.all(all.map((k) => call("GET", `/api/parent/children?studentId=${encodeURIComponent(str(k.id))}`)));

  const out: ParentData = { children: [], attendance: {}, diary: [], online: [], tests: [], reportCards: {}, challans: [], payments: [], messages: [], classTeacher: {}, classRanks: {}, classSubjects: {}, events: {}, feedback: [] };
  const idToAdm = new Map(all.map((k) => [str(k.id), str(k.admission_no)]));
  admToDb.clear();
  all.forEach((k) => admToDb.set(str(k.admission_no), str(k.id)));
  const seen = new Set<string>(); // class-level rows repeat for siblings in one class
  const once = <T extends { id: string }>(list: T[], item: T) => {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      list.push(item);
    }
  };

  perChild.forEach((res) => {
    const c = res.activeChild as Row;
    const id = str(c.admission_no);
    const className = str(c.class_name);
    const child: Student = {
      id,
      school_id: fromDbId(str(c.school_id)) as string,
      campus_id: fromDbId(str(c.campus_id)) as string,
      session_id: "ses-2026-27",
      roll: num(c.roll_no),
      name: str(c.full_name),
      photoUrl: c.photo_url ? str(c.photo_url) : undefined,
      className,
      guardianName: str(c.guardian_name),
      guardianPhone: str(c.guardian_phone),
      familyId: c.family_id ? str(c.family_id) : undefined,
      attendancePct: 100,
      discount: str(c.concession_type) === "None" ? "None" : `${str(c.concession_type)} ${num(c.concession_value)}${str(c.concession_unit) === "pkr" ? " PKR" : "%"}`,
    };
    out.children.push(child);
    (out.campusFees ??= {})[child.campus_id] = { bank: (res.bank as { name: string; title: string; accountNo: string } | null) ?? null, lateFine: num(res.lateFinePKR) };

    out.events![id] = (res.events ?? []) as NonNullable<ParentData["events"]>[string];
    out.feedback!.push(...((res.feedback ?? []) as NonNullable<ParentData["feedback"]>).map((f) => ({ ...f, studentId: id })));
    out.classTeacher![id] = res.classTeacher ? str(res.classTeacher) : null;
    out.classSubjects![id] = (res.classSubjects ?? []) as string[];
    out.classRanks![id] = (res.classRanks ?? {}) as Record<string, { pos: number; of: number }>;
    out.attendance[id] = rows(res.attendance).map((a) => ({
      date: str(a.att_date),
      status: str(a.status) as "Present" | "Late" | "Absent",
      note: a.note ? str(a.note) : undefined,
    }));
    out.reportCards[id] = rows(res.examMarks).map((m) => ({
      subject: str(m.subject),
      obtained: num(m.obtained_marks),
      total: num(m.total_marks),
      grade: str(m.grade),
      remark: str(m.remark),
      term: str(m.term),
    }));
    rows(res.diary).forEach((d) =>
      once(out.diary, { id: str(d.id), className: str(d.class_name), date: str(d.entry_date), subject: str(d.subject), title: str(d.title), details: str(d.instructions), type: (str(d.entry_type) || "Homework") as "Homework" | "Diary" | "Notice", due: str(d.due_date) })
    );
    rows(res.onlineClasses).forEach((o) =>
      once(out.online, {
        id: str(o.id), className: str(o.class_name), date: str(o.class_date), time: to12(str(o.class_time)), subject: str(o.subject),
        teacher: str(o.teacher_name) || "Class Teacher", joinUrl: str(o.meeting_url), status: str(o.status) === "Completed" ? "Completed" : str(o.status) === "Cancelled" ? "Cancelled" : "Upcoming", durationMin: o.duration_min == null ? undefined : Number(o.duration_min),
      })
    );
    rows(res.tests).forEach((t) => {
      once(out.tests, {
        id: str(t.id), totalMarks: Number(t.total_marks) || undefined, testType: t.test_type ? str(t.test_type) : undefined, startTime: t.start_time ? str(t.start_time) : undefined, durationMin: t.duration_min == null ? undefined : Number(t.duration_min), topics: t.topics ? str(t.topics) : undefined, className: str(t.class_name), date: str(t.test_date), subject: str(t.subject), title: str(t.title),
        status: str(t.status) === "Completed" ? "Graded" : "Upcoming",
      });
      // Two children of one family may share a class: keep each child's own score.
      const test = out.tests.find((x) => x.id === str(t.id));
      if (test && t.my_score != null) test.childScores = { ...test.childScores, [child.id]: Number(t.my_score) };
    });

    const challans: FeeChallan[] = rows(res.challans).map((x) => ({
      id: str(x.challan_no),
      school_id: child.school_id,
      campus_id: child.campus_id,
      session_id: child.session_id,
      student_id: id,
      month: str(x.billing_month),
      dueDate: str(x.due_date),
      tuition: num(x.tuition_pkr),
      activity: num(x.activity_pkr),
      computer: num(x.computer_pkr),
      extraCharges: (x.extra_charges ?? []) as FeeChallan["extraCharges"],
      discountType: str(x.discount_type) as FeeChallan["discountType"],
      discountReason: x.discount_reason ? str(x.discount_reason) : undefined,
      discountAmount: num(x.discount_amount_pkr),
      fine: num(x.fine_pkr),
      installments: (x.installments as unknown[] | null)?.length ? (x.installments as FeeChallan["installments"]) : undefined,
      paid: num(x.paid_pkr),
      status: str(x.status) as FeeChallan["status"],
    }));
    out.challans.push(...challans);

    out.payments.push(
      ...rows(res.payments).map((p): FeePayment => ({
        id: str(p.receipt_no),
        school_id: child.school_id,
        campus_id: child.campus_id,
        session_id: child.session_id,
        challan_id: str((p.fee_challans as Row | null)?.challan_no),
        student_id: id,
        date: str(p.paid_date),
        amount: num(p.amount_pkr),
        method: str(p.method) as FeePayment["method"],
        by: str(p.recorded_by_name) || undefined,
        reference: p.reference ? str(p.reference) : undefined,
      }))
    );
  });

  // The API returns newest first; display ids count up from the oldest (CF-1001…).
  const issues = rows(fb.issues);
  out.messages = issues.map((x, i): ParentMessage => ({
    id: `CF-${1000 + issues.length - i}`,
    date: x.created_at ? appDate(new Date(str(x.created_at))) : "",
    type: str(x.type) as ParentMessage["type"],
    subject: str(x.subject),
    message: str(x.detail),
    status: str(x.status) as ParentMessage["status"],
    reply: x.official_response ? str(x.official_response) : undefined,
    replyBy: x.responded_by_name ? str(x.responded_by_name) : undefined,
    replyRole: x.responded_by_role ? str(x.responded_by_role) : undefined,
    replyAt: x.responded_at ? appDate(new Date(str(x.responded_at))) : undefined,
    category: x.category ? str(x.category) : undefined,
    childId: x.about_student_id ? idToAdm.get(str(x.about_student_id)) : undefined,
  }));

  return out;
}

export async function apiSendFeedback(m: Pick<ParentMessage, "type" | "subject" | "message" | "category">, aboutChildId?: string): Promise<void> {
  await call("POST", "/api/parent/feedback", { type: m.type, subject: m.subject, detail: m.message, category: m.category, aboutStudentId: (aboutChildId && admToDb.get(aboutChildId)) || null });
}
