import { apiFetch } from "@/lib/services/apiFetch";
import { sessionEnded } from "@/lib/services/sessionEnded";
import type { DiscountRuleConfig, FeeChallan, FeeDiscountType } from "@/lib/types/domain";
import { fromDbId, toDbId } from "@/lib/supabase/idMap";
import { appDate } from "@/lib/config/demoDate";
import type {
  AdminStudent,
  CampusAsset,
  CampusClassSection,
  CampusExpense,
  CampusIssue,
  CampusPtm,
  CampusStaffMember,
  CampusTest,
  OnlineClassLog, StudentEdit } from "./adminStore";

/** Thin client for /api/admin/* (+ /api/executive/issues for complaints). Used by adminStore only when the Supabase backend flag is on. */

interface ApiOk { ok: true; [k: string]: unknown }
/** Turns API field names ("guardian_email") into plain words for the error shown to the operator. */
const readable = (m: string) => m.replace(/\b[a-z]+(?:_[a-z]+)+\b/g, (k) => k.replace(/_/g, " ")).replace(/^./, (c) => c.toUpperCase());

async function call(method: string, url: string, body?: unknown): Promise<ApiOk> {
  const res = await apiFetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  if (res.status === 401) return sessionEnded();
  const json = (await res.json().catch(() => null)) as (ApiOk & { error?: string }) | null;
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ? readable(json.error) : `Request failed (${res.status}).`);
  return json;
}

/** Per-class fee components stored alongside monthly total. */
export type FeeParts = Record<string, { tuition: number; activity: number; computer: number }>;

export interface CampusProfileData {
  motto?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
}

export interface AdminSnapshot {
  rules: DiscountRuleConfig | null;
  lateFinePKR: number;
  classes: CampusClassSection[];
  feeParts: FeeParts;
  students: AdminStudent[];
  staff: CampusStaffMember[];
  onlineClasses: OnlineClassLog[];
  challans: FeeChallan[];
  tests: CampusTest[];
  ptms: CampusPtm[];
  expenses: CampusExpense[];
  assets: CampusAsset[];
  issues: CampusIssue[];
  campusProfile: CampusProfileData;
  subjects: string[];
  academicSession: AcademicSessionData | null;
  /** Optional feeds that failed to load; their numbers must not be shown as real zeros. */
  failed: string[];
}

export interface AcademicSessionData {
  name: string;
  term: string;
  startDate: string;
  endDate: string;
}

const GRADE_ORDER = ["Playgroup", "Nursery", "Prep", "KG", "Class One", "Class Two", "Class Three", "Class Four", "Class Five", "Class Six", "Class Seven", "Class Eight", "Class Nine", "Class Ten"];
type Row = Record<string, unknown>;
const num = (v: unknown) => Number(v ?? 0);
const str = (v: unknown) => (v == null ? "" : String(v));

function discountLabel(type: string, value: number, unit: string): string {
  if (type === "None") return "None";
  if (!value) return type;
  return unit === "pkr" ? `${type} PKR ${value}` : `${type} ${value}%`;
}

export function mapStudentRows(rows: Row[], attendance: Record<string, number> = {}): AdminStudent[] {
  // roll = stored roll_no; older rows all hold the column default, so a class with repeated numbers falls back to admission order.
  const stuRows = rows.slice().sort((a, b) => str(a.created_at).localeCompare(str(b.created_at)));
  const rollCount: Record<string, number> = {};
  const stored: Record<string, Set<number>> = {};
  const clash = new Set<string>();
  for (const x of stuRows) {
    const seen = (stored[str(x.class_name)] ??= new Set());
    if (seen.has(num(x.roll_no))) clash.add(str(x.class_name));
    seen.add(num(x.roll_no));
  }
  return stuRows.map((x) => {
    const cn = str(x.class_name);
    rollCount[cn] = (rollCount[cn] ?? 0) + 1;
    const type = str(x.concession_type) as FeeDiscountType;
    const unit: "pct" | "pkr" = str(x.concession_unit) === "pkr" ? "pkr" : "pct";
    return {
      id: str(x.admission_no),
      dbId: str(x.id),
      school_id: fromDbId(str(x.school_id)) as string,
      campus_id: fromDbId(str(x.campus_id)) as string,
      session_id: str(x.session_id) || "ses-2026-27",
      roll: clash.has(cn) ? rollCount[cn] : num(x.roll_no),
      gender: x.gender ? str(x.gender) : undefined,
      dob: x.date_of_birth ? str(x.date_of_birth) : undefined,
      relation: x.guardian_relation ? str(x.guardian_relation) : undefined,
      address: x.address ? str(x.address) : undefined,
      name: str(x.full_name),
      photoUrl: x.photo_url ? str(x.photo_url) : undefined,
      className: cn,
      guardianName: str(x.guardian_name),
      guardianPhone: str(x.guardian_phone),
      guardianEmail: x.guardian_email ? str(x.guardian_email) : undefined,
      familyId: x.family_id ? str(x.family_id) : undefined,
      discount: discountLabel(type, num(x.concession_value), unit),
      concessionType: type,
      concessionValue: num(x.concession_value),
      concessionUnit: unit,
      concessionNote: x.concession_note ? str(x.concession_note) : undefined,
      attendancePct: attendance[str(x.id)] ?? null,
      admittedMonth: (str(x.admitted_on) || str(x.created_at)).slice(0, 7),
      admittedOn: (() => {
        const raw = str(x.admitted_on).slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
        const created = str(x.created_at).slice(0, 10);
        return /^\d{4}-\d{2}-\d{2}$/.test(created) ? created : undefined;
      })(),
    };
  }).reverse(); // newest first, like the mock store
}

/** Maps fee_challans rows (with or without the joined student) to app challans; student_id becomes the admission number. */
export function mapChallanRows(rows: Row[], students: AdminStudent[]): FeeChallan[] {
  const stuAdmByDbId = new Map(students.filter((x) => x.dbId).map((x) => [x.dbId!, x.id]));
  return rows.map((x) => {
    const stuRel = x.students as Row | null | undefined;
    const admNo = (stuRel?.admission_no ? str(stuRel.admission_no) : "") || stuAdmByDbId.get(str(x.student_id)) || str(x.student_id);
    return {
      id: str(x.challan_no) || str(x.id),
      school_id: fromDbId(str(x.school_id)) as string,
      campus_id: fromDbId(str(x.campus_id)) as string,
      session_id: str(x.session_id) || "ses-2026-27",
      student_id: admNo,
      month: str(x.billing_month),
      dueDate: str(x.due_date),
      tuition: num(x.tuition_pkr),
      activity: num(x.activity_pkr),
      computer: num(x.computer_pkr),
      extraCharges: Array.isArray(x.extra_charges) ? (x.extra_charges as FeeChallan["extraCharges"]) : [],
      discountType: (str(x.discount_type) || "None") as FeeDiscountType,
      discountReason: x.discount_reason ? str(x.discount_reason) : undefined,
      discountAmount: num(x.discount_amount_pkr),
      fine: num(x.fine_pkr),
      installments: Array.isArray(x.installments) ? (x.installments as FeeChallan["installments"]) : [],
      paid: num(x.paid_pkr),
      status: (str(x.status) || "Unpaid") as FeeChallan["status"],
    };
  });
}

/** Months of challans the admin snapshot loads up front (the current month, plus unpaid arrears of older months). */
export const SNAPSHOT_CHALLAN_MONTHS = 1;

/** First "YYYY-MM" of the snapshot window, counted back from a "YYYY-MM-DD" today. */
export function challanWindowStart(today: string, months = SNAPSHOT_CHALLAN_MONTHS): string {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - (months - 1);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Challans on demand: from a month on (older history for reports) or one student's history (fee drawer). */
export async function apiFetchChallans(
  q: { since?: string; arrears?: boolean; studentDbId?: string },
  students: AdminStudent[]
): Promise<FeeChallan[]> {
  const sp = new URLSearchParams({ slim: "1" });
  if (q.since) sp.set("since", q.since);
  if (q.arrears) sp.set("arrears", "1");
  if (q.studentDbId) sp.set("studentId", toDbId(q.studentDbId) ?? q.studentDbId);
  const res = await call("GET", `/api/accountant/challans?${sp.toString()}`);
  return mapChallanRows((res.challans as Row[]) ?? [], students);
}

export async function apiFetchAdmin(): Promise<AdminSnapshot> {
  const failed: string[] = [];
  const soft = (label: string, p: Promise<ApiOk>, fallback: ApiOk): Promise<ApiOk> =>
    p.catch(() => {
      failed.push(label);
      return fallback;
    });
  const [r, c, s, e, i, st, tt, pm, oc, ch, br, sub, se, att] = await Promise.all([
    call("GET", "/api/admin/discount-rules"),
    call("GET", "/api/admin/classes"),
    call("GET", "/api/admin/students"),
    call("GET", "/api/admin/expenses-assets"),
    call("GET", "/api/executive/issues"),
    call("GET", "/api/executive/staff"),
    call("GET", "/api/admin/tests"),
    call("GET", "/api/admin/ptms"),
    soft("online classes", call("GET", "/api/teacher/online-classes"), { ok: true as const, onlineClasses: [] }),
    soft("fee challans", call("GET", `/api/accountant/challans?slim=1&arrears=1&since=${challanWindowStart(appDate())}`), { ok: true as const, challans: [] }),
    soft("school profile", call("GET", "/api/admin/branding"), { ok: true as const, profile: {} }),
    soft("subjects", call("GET", "/api/admin/subjects"), { ok: true as const, subjects: [] }),
    soft("academic session", call("GET", "/api/admin/session"), { ok: true as const, session: null }),
    soft("attendance summary", call("GET", "/api/admin/attendance-summary"), { ok: true as const, byStudent: {} }),
  ]);
  const ses = se.session as Row | null;
  const academicSession: AcademicSessionData | null = ses
    ? { name: str(ses.name), term: str(ses.term), startDate: str(ses.start_date), endDate: str(ses.end_date) }
    : null;

  const rr = r.rules as Row | null;
  const rules: DiscountRuleConfig | null = rr
    ? {
        school_id: fromDbId(str(rr.school_id)) as string,
        campus_id: fromDbId(str(rr.campus_id)) as string,
        siblingSecondChildPct: num(rr.sibling_second_child_pct),
        siblingThirdPlusPct: num(rr.sibling_third_plus_pct),
        teacherChildPct: num(rr.teacher_child_pct),
        meritDefaultPct: num(rr.merit_default_pct),
        referenceDefaultPct: num(rr.reference_default_pct),
        referenceMaxPct: num(rr.reference_max_pct),
        customMaxPct: num(rr.custom_max_pct),
        requireReasonForCustomAndRef: Boolean(rr.require_reason_for_custom_and_ref),
      }
    : null;

  const feeParts: FeeParts = {};
  const rank = (g: string) => { const k = GRADE_ORDER.indexOf(g); return k < 0 ? GRADE_ORDER.length : k; };
  const classRows = (c.classes as Row[]).slice().sort((a, b) => rank(str(a.grade)) - rank(str(b.grade)) || str(a.grade).localeCompare(str(b.grade), undefined, { numeric: true }) || str(a.section).localeCompare(str(b.section)));
  const classes: CampusClassSection[] = classRows.map((x) => {
    const id = str(x.id);
    feeParts[id] = { tuition: num(x.tuition_pkr), activity: num(x.activity_pkr), computer: num(x.computer_pkr) };
    return {
      id,
      school_id: fromDbId(str(x.school_id)) as string,
      campus_id: fromDbId(str(x.campus_id)) as string,
      grade: str(x.grade),
      section: str(x.section),
      teacher: str(x.teacher_name),
      teacherId: x.teacher_id ? str(x.teacher_id) : undefined,
      room: str(x.room),
      capacity: num(x.capacity),
      monthlyFeePKR: num(x.tuition_pkr) + num(x.activity_pkr) + num(x.computer_pkr),
    };
  });

  const students = mapStudentRows(s.students as Row[], att.byStudent as Record<string, number>);

  const expenses: CampusExpense[] = (e.expenses as Row[]).map((x) => ({
    id: str(x.id),
    school_id: fromDbId(str(x.school_id)) as string,
    campus_id: fromDbId(str(x.campus_id)) as string,
    month: str(x.expense_month),
    date: str(x.expense_date),
    category: str(x.category) as CampusExpense["category"],
    title: str(x.title),
    amountPKR: num(x.amount_pkr),
    status: str(x.status) as CampusExpense["status"],
    vendor: str(x.vendor) || undefined,
    paymentMethod: str(x.payment_method) || undefined,
    invoiceNo: str(x.invoice_no) || undefined,
  }));

  const assets: CampusAsset[] = (e.assets as Row[]).map((x) => ({
    id: str(x.id),
    school_id: fromDbId(str(x.school_id)) as string,
    campus_id: fromDbId(str(x.campus_id)) as string,
    name: str(x.name),
    category: str(x.category) as CampusAsset["category"],
    qty: num(x.qty),
    valuePKR: num(x.value_pkr),
    condition: str(x.condition) as CampusAsset["condition"],
    date: str(x.created_at).slice(0, 10) || undefined,
    vendor: str(x.vendor) || undefined,
    paymentMethod: str(x.payment_method) || undefined,
    invoiceNo: str(x.invoice_no) || undefined,
    location: str(x.location) || undefined,
    usefulLifeYears: num(x.useful_life_years) || undefined,
  }));

  const issues: CampusIssue[] = (i.issues as Row[]).map((x) => ({
    id: str(x.id),
    school_id: fromDbId(str(x.school_id)) as string,
    campus_id: fromDbId(str(x.campus_id)) as string,
    type: str(x.type) as CampusIssue["type"],
    subject: str(x.subject),
    detail: str(x.detail),
    reporterName: str(x.reporter_name),
    reporterRole: (str(x.reporter_role) === "teacher" ? "Teacher" : "Parent"),
    date: str(x.created_at).slice(0, 10),
    status: str(x.status) as CampusIssue["status"],
    response: str(x.official_response),
    responseBy: str(x.responded_by_name) || undefined,
    responseRole: str(x.responded_by_role) || undefined,
    responseAt: x.responded_at ? appDate(new Date(str(x.responded_at))) : undefined,
  }));

  const staff: CampusStaffMember[] = (st.staff as Row[])
    .filter((x) => ["admin", "accountant", "teacher"].includes(str(x.role)))
    .map((x) => ({
      id: str(x.id),
      school_id: fromDbId(str(x.school_id)) as string,
      campus_id: fromDbId(str(x.campus_id)) as string,
      name: str(x.full_name),
      email: str(x.email),
      phone: str(x.phone),
      role: str(x.role) === "admin" ? "School Admin" : str(x.role) === "accountant" ? "Accountant" : "Teacher",
      assignment: str(x.assignment) || str(x.title) || "—",
      status: x.is_active ? "Active" : "Inactive",
    }));

  const tests: CampusTest[] = (tt.tests as Row[]).map((x) => ({
    id: str(x.id),
    school_id: fromDbId(str(x.school_id)) as string,
    campus_id: fromDbId(str(x.campus_id)) as string,
    date: str(x.test_date),
    className: str(x.class_name),
    subject: str(x.subject),
    title: str(x.title),
    totalMarks: num(x.total_marks),
    avgScore: x.avg_score == null ? undefined : num(x.avg_score),
    passPct: x.pass_pct == null ? undefined : num(x.pass_pct),
    status: str(x.status) === "Completed" ? "Completed" : "Scheduled",
    testType: x.test_type ? str(x.test_type) : undefined,
    startTime: x.start_time ? str(x.start_time) : undefined,
    durationMin: x.duration_min == null ? undefined : num(x.duration_min),
    topics: x.topics ? str(x.topics) : undefined,
  }));

  const ptms: CampusPtm[] = Array.isArray(pm.ptms) ? (pm.ptms as CampusPtm[]) : [];

  const staffById = new Map(staff.map((m) => [m.id, m.name]));
  const onlineClasses: OnlineClassLog[] = ((oc.onlineClasses as Row[]) ?? []).filter((x) => str(x.status) !== "Cancelled").map((x) => ({
    id: str(x.id),
    school_id: fromDbId(str(x.school_id)) as string,
    campus_id: fromDbId(str(x.campus_id)) as string,
    date: str(x.class_date),
    time: str(x.class_time),
    className: str(x.class_name),
    durationMin: x.duration_min == null ? undefined : num(x.duration_min),
    subject: str(x.subject),
    teacher: staffById.get(str(x.teacher_id)) || "Teacher",
    platform: str(x.platform) === "Google Meet" ? "Google Meet" : "Zoom",
    attendees: num(x.attendees_count),
    status: str(x.status) === "Completed" ? "Completed" : "Scheduled",
    meetingUrl: x.meeting_url ? str(x.meeting_url) : undefined,
  }));

  const challans = mapChallanRows((ch.challans as Row[]) ?? [], students);

  const campusProfile: CampusProfileData =
    br.profile && typeof br.profile === "object" && !Array.isArray(br.profile)
      ? (br.profile as CampusProfileData)
      : {};

  const subjects: string[] = Array.isArray(sub.subjects)
    ? (sub.subjects as unknown[]).map((x) => str(x).trim()).filter(Boolean)
    : [];

  return { rules, lateFinePKR: rr ? num(rr.late_fine_pkr) : 500, classes, feeParts, students, staff, onlineClasses, challans, tests, ptms, expenses, assets, issues, campusProfile, subjects, academicSession, failed };
}

export async function apiSaveSession(s: { term: string; startDate: string; endDate: string }): Promise<void> {
  await call("PATCH", "/api/admin/session", { term: s.term, start_date: s.startDate, end_date: s.endDate });
}

export interface FamilyLogin {
  email: string;
  created: boolean;
  tempPassword?: string;
  emailStatus?: EmailDelivery | null;
}

export async function apiLinkFamily(input: {
  studentIds: string[];
  familyId?: string;
  portal: boolean;
  siblingDiscount?: boolean;
  parent: { name: string; phone: string; email: string };
}): Promise<{ familyId: string; login: FamilyLogin | null }> {
  const j = await call("POST", "/api/admin/families", {
    student_ids: input.studentIds,
    family_id: input.familyId,
    sibling_discount: input.siblingDiscount,
    portal: input.portal,
    parent: input.parent,
  });
  return { familyId: str(j.family_id), login: (j.login as FamilyLogin | null) ?? null };
}

/** Parent access that a family granted to one child; returned by an unlink and sent back by Undo. */
export interface FamilyGrant {
  parent_id: string;
  student_id: string;
  family_id: string;
}

export async function apiAssignFamilies(
  assign: Record<string, string | null>,
  opts: { keep?: string[]; restore?: FamilyGrant[] } = {}
): Promise<FamilyGrant[]> {
  const j = await call("POST", "/api/admin/families", { assign, ...opts });
  return (j.revoked as FamilyGrant[] | undefined) ?? [];
}

export async function apiSaveCampusProfile(profile: CampusProfileData): Promise<void> {
  await call("PATCH", "/api/admin/branding", { profile });
}

export async function apiSaveSubjects(subjects: string[]): Promise<void> {
  await call("PUT", "/api/admin/subjects", { subjects });
}

export async function apiSaveRules(patch: Partial<DiscountRuleConfig>, lateFinePKR?: number): Promise<void> {
  const b: Record<string, unknown> = {};
  if (patch.siblingSecondChildPct !== undefined) b.sibling_second_child_pct = patch.siblingSecondChildPct;
  if (patch.siblingThirdPlusPct !== undefined) b.sibling_third_plus_pct = patch.siblingThirdPlusPct;
  if (patch.teacherChildPct !== undefined) b.teacher_child_pct = patch.teacherChildPct;
  if (patch.meritDefaultPct !== undefined) b.merit_default_pct = patch.meritDefaultPct;
  if (patch.referenceDefaultPct !== undefined) b.reference_default_pct = patch.referenceDefaultPct;
  if (patch.referenceMaxPct !== undefined) b.reference_max_pct = patch.referenceMaxPct;
  if (patch.customMaxPct !== undefined) b.custom_max_pct = patch.customMaxPct;
  if (patch.requireReasonForCustomAndRef !== undefined) b.require_reason_for_custom_and_ref = patch.requireReasonForCustomAndRef;
  if (lateFinePKR !== undefined) b.late_fine_pkr = lateFinePKR;
  if (Object.keys(b).length === 0) return;
  await call("PATCH", "/api/admin/discount-rules", b);
}

export async function apiCreateClass(input: {
  grade: string;
  section: string;
  room: string;
  capacity: number;
  teacherId?: string | null;
  monthlyFeePKR?: number;
  feeParts?: { tuition: number; activity: number; computer: number };
}): Promise<void> {
  const body: Record<string, unknown> = {
    grade: input.grade,
    section: input.section,
    room: input.room,
    capacity: input.capacity,
  };
  if (input.teacherId !== undefined) body.teacher_id = input.teacherId;
  if (input.monthlyFeePKR !== undefined && input.monthlyFeePKR > 0) {
    body.tuition_pkr = Math.max(0, Math.round(input.monthlyFeePKR));
  }
  if (input.feeParts) Object.assign(body, { tuition_pkr: input.feeParts.tuition, activity_pkr: input.feeParts.activity, computer_pkr: input.feeParts.computer });
  await call("POST", "/api/admin/classes", body);
}

export async function apiPatchClass(
  classId: string,
  patch: { room?: string; capacity?: number; teacherId?: string | null }
): Promise<void> {
  const body: Record<string, unknown> = { class_id: classId };
  if (patch.room !== undefined) body.room = patch.room;
  if (patch.capacity !== undefined) body.capacity = patch.capacity;
  if (patch.teacherId !== undefined) body.teacher_id = patch.teacherId;
  await call("PATCH", "/api/admin/classes", body);
}

export async function apiDeleteClass(classId: string): Promise<void> {
  await call("DELETE", `/api/admin/classes?id=${encodeURIComponent(classId)}`);
}

export async function apiSaveClassFee(classId: string, totalPKR: number, parts: { activity: number; computer: number }): Promise<void> {
  const tuition = totalPKR - parts.activity - parts.computer;
  if (tuition < 0) throw new Error(`Monthly fee must be at least PKR ${parts.activity + parts.computer} (activity + computer fees).`);
  await call("PATCH", "/api/admin/classes", { class_id: classId, tuition_pkr: tuition });
}

export async function apiSaveClassFeeParts(
  classId: string,
  parts: { tuition_pkr: number; activity_pkr: number; computer_pkr: number }
): Promise<void> {
  await call("PATCH", "/api/admin/classes", {
    class_id: classId,
    tuition_pkr: Math.max(0, Math.round(parts.tuition_pkr)),
    activity_pkr: Math.max(0, Math.round(parts.activity_pkr)),
    computer_pkr: Math.max(0, Math.round(parts.computer_pkr)),
  });
}

export async function apiDeleteExpenseOrAsset(kind: "expense" | "asset", id: string): Promise<void> {
  await call("DELETE", `/api/admin/expenses-assets?kind=${encodeURIComponent(kind)}&id=${encodeURIComponent(id)}`);
}

export async function apiFetchStudentAttendance(
  date: string
): Promise<Array<{ studentId: string; admissionNo: string; status: "Present" | "Absent" | "Late"; note: string | null }>> {
  const j = await call("GET", `/api/teacher/attendance?date=${encodeURIComponent(date)}`);
  const rows = (j.attendance as Row[]) ?? [];
  return rows.map((x) => {
    const stuRel = x.students as Row | null | undefined;
    return {
      studentId: str(x.student_id),
      admissionNo: stuRel?.admission_no ? str(stuRel.admission_no) : str(x.student_id),
      status: (str(x.status) === "Absent" ? "Absent" : str(x.status) === "Late" ? "Late" : "Present"),
      note: x.note ? str(x.note) : null,
    };
  });
}

export async function apiSaveStudentAttendance(
  date: string,
  entries: Array<{ student_id: string; status: "Present" | "Absent" | "Late"; note?: string | null }>
): Promise<{ savedCount: number; absentCount: number }> {
  const j = await call("POST", "/api/teacher/attendance", { att_date: date, entries });
  return {
    savedCount: Number(j.savedCount ?? entries.length),
    absentCount: Number(j.absentCount ?? 0),
  };
}

/** One student's marks in the current session, newest first. */
export async function apiFetchOneStudentAttendance(studentId: string): Promise<Array<{ date: string; status: string }>> {
  const j = await call("GET", `/api/teacher/attendance?studentId=${encodeURIComponent(studentId)}`);
  return ((j.attendance as Row[]) ?? []).map((x) => ({ date: str(x.att_date), status: str(x.status) }));
}

export async function apiFetchStudentAttendanceMonth(
  month: string
): Promise<Array<{ studentId: string; admissionNo: string; date: string; status: "Present" | "Absent" | "Late"; note: string | null }>> {
  const j = await call("GET", `/api/teacher/attendance?month=${encodeURIComponent(month)}`);
  const rows = (j.attendance as Row[]) ?? [];
  return rows.map((x) => {
    const stuRel = x.students as Row | null | undefined;
    return {
      studentId: str(x.student_id),
      admissionNo: stuRel?.admission_no ? str(stuRel.admission_no) : str(x.student_id),
      date: str(x.att_date),
      status: str(x.status) === "Absent" ? "Absent" : str(x.status) === "Late" ? "Late" : "Present",
      note: x.note ? str(x.note) : null,
    };
  });
}

export async function apiFetchStaffAttendanceMonth(
  month: string
): Promise<Array<{ staffId: string; date: string; status: "P" | "A" | "L" | "Lv"; note: string | null }>> {
  const j = await call("GET", `/api/admin/staff-attendance?month=${encodeURIComponent(month)}`);
  const rows = (j.records as Row[]) ?? [];
  return rows.map((x) => ({
    staffId: str(x.staff_id),
    date: str(x.attendance_date),
    status: (str(x.status) as "P" | "A" | "L" | "Lv") || "P",
    note: x.note ? str(x.note) : null,
  }));
}

export interface AdminExamMarkRow {
  id: string;
  studentId: string;
  admissionNo: string;
  studentName: string;
  className: string;
  term: string;
  subject: string;
  obtained: number;
  total: number;
  grade: string;
  remark: string;
  updatedAt: string;
}

export async function apiFetchExamMarks(term?: string): Promise<AdminExamMarkRow[]> {
  const qs = term ? `?term=${encodeURIComponent(term)}` : "";
  const j = await call("GET", `/api/teacher/exam-marks${qs}`);
  const rows = (j.marks as Row[]) ?? [];
  return rows.map((x) => {
    const stuRel = x.students as Row | null | undefined;
    return {
      id: str(x.id),
      studentId: str(x.student_id),
      admissionNo: stuRel?.admission_no ? str(stuRel.admission_no) : str(x.student_id),
      studentName: stuRel?.full_name ? str(stuRel.full_name) : "",
      className: stuRel?.class_name ? str(stuRel.class_name) : "",
      term: str(x.term) || "First Term",
      subject: str(x.subject),
      obtained: num(x.obtained_marks),
      total: num(x.total_marks) || 100,
      grade: str(x.grade) || "",
      remark: str(x.remark),
      updatedAt: str(x.updated_at),
    };
  });
}

export async function apiAdmitStudent(s: Omit<AdminStudent, "id" | "school_id" | "campus_id" | "session_id" | "roll" | "attendancePct" | "dbId">, classId: string | undefined, defaultPct: number): Promise<{ roll?: number; challanSkipped?: string }> {
  const type = s.concessionType ?? "None";
  const j = await call("POST", "/api/admin/students", {
    gender: s.gender,
    date_of_birth: s.dob || undefined,
    guardian_relation: s.relation,
    address: s.address || undefined,
    full_name: s.name,
    photo_url: s.photoUrl ?? null,
    class_id: classId ?? null,
    class_name: s.className,
    guardian_name: s.guardianName,
    guardian_email: s.guardianEmail ?? null,
    guardian_phone: s.guardianPhone,
    gen_challan: (s as { genChallan?: boolean }).genChallan !== false,
    concession_type: type,
    concession_value: type === "None" ? 0 : s.concessionValue ?? defaultPct,
    concession_unit: s.concessionUnit ?? "pct",
    concession_note: s.concessionNote ?? "",
    ...(s.admittedOn ? { admitted_on: s.admittedOn } : {}),
  });
  const roll = Number((j.student as Row | undefined)?.roll_no);
  return { roll: Number.isFinite(roll) ? roll : undefined, challanSkipped: typeof j.challanSkipped === "string" ? j.challanSkipped : undefined };
}

export async function apiPatchStudent(dbId: string, s: StudentEdit, classId: string | undefined, defaultPct: number): Promise<void> {
  const type = s.concessionType ?? "None";
  await call("PATCH", "/api/admin/students", {
    id: dbId,
    full_name: s.name,
    class_id: classId ?? null,
    class_name: s.className,
    gender: s.gender,
    date_of_birth: s.dob || "",
    guardian_relation: s.relation,
    address: s.address || "",
    guardian_name: s.guardianName,
    guardian_phone: s.guardianPhone,
    guardian_email: s.guardianEmail ?? "",
    concession_type: type,
    concession_value: type === "None" ? 0 : s.concessionValue ?? defaultPct,
    concession_unit: s.concessionUnit ?? "pct",
    concession_note: s.concessionNote ?? "",
    ...(s.admittedOn ? { admitted_on: s.admittedOn } : {}),
  });
}

export async function apiAddExpense(x: Omit<CampusExpense, "id" | "school_id" | "campus_id">): Promise<void> {
  await call("POST", "/api/admin/expenses-assets", {
    kind: "expense",
    expense_month: x.month,
    expense_date: x.date,
    category: x.category,
    title: x.title,
    amount_pkr: x.amountPKR,
    status: x.status,
    vendor: x.vendor,
    payment_method: x.paymentMethod,
    invoice_no: x.invoiceNo,
  });
}

export async function apiAddAsset(x: Omit<CampusAsset, "id" | "school_id" | "campus_id">): Promise<void> {
  await call("POST", "/api/admin/expenses-assets", {
    kind: "asset",
    name: x.name,
    category: x.category,
    qty: x.qty,
    value_pkr: x.valuePKR,
    condition: x.condition,
    vendor: x.vendor,
    payment_method: x.paymentMethod,
    invoice_no: x.invoiceNo,
    location: x.location,
    useful_life_years: x.usefulLifeYears,
    ...(x.date ? { purchase_date: x.date } : {}),
  });
}

export interface EmailDelivery {
  status: "sent" | "queued" | "failed";
  provider: string;
  error?: string;
}

export async function apiUpdateIssue(
  id: string,
  patch: { status: CampusIssue["status"]; response: string; notify?: boolean }
): Promise<EmailDelivery | null> {
  const j = await call("PATCH", "/api/executive/issues", {
    id,
    status: patch.status,
    official_response: patch.response,
    notify: patch.notify !== false,
  });
  return (j.emailStatus as EmailDelivery | undefined) ?? null;
}

export interface StaffOnboarding {
  email: string;
  tempPassword: string;
  mustChangePassword: boolean;
  emailStatus?: EmailDelivery | null;
}

const LABEL_TO_DB_ROLE: Record<CampusStaffMember["role"], string> = {
  "School Admin": "admin",
  Accountant: "accountant",
  Teacher: "teacher",
};

export async function apiCreateStaffMember(
  m: Omit<CampusStaffMember, "id" | "school_id" | "campus_id"> & { campus_id?: string },
  notify = true
): Promise<StaffOnboarding | null> {
  const j = await call("POST", "/api/executive/staff", {
    full_name: m.name,
    email: m.email,
    phone: m.phone,
    role: LABEL_TO_DB_ROLE[m.role],
    campus_id: m.campus_id ? toDbId(m.campus_id) : undefined,
    assignment: m.assignment,
    notify,
  });
  return (j.onboarding as StaffOnboarding | undefined) ?? null;
}

export async function apiPatchStaffMember(
  id: string,
  patch: Partial<Pick<CampusStaffMember, "role" | "status" | "name" | "phone" | "assignment">>
): Promise<void> {
  const body: Record<string, unknown> = { id };
  if (patch.name !== undefined) body.full_name = patch.name;
  if (patch.phone !== undefined) body.phone = patch.phone;
  if (patch.assignment !== undefined) body.assignment = patch.assignment;
  if (patch.role !== undefined) body.role = LABEL_TO_DB_ROLE[patch.role];
  if (patch.status !== undefined) body.is_active = patch.status === "Active";
  await call("PATCH", "/api/executive/staff", body);
}

export async function apiDeleteStaffMember(id: string): Promise<void> {
  await call("DELETE", `/api/executive/staff?id=${encodeURIComponent(id)}`);
}

function testDetails(t: { testType?: string; startTime?: string; durationMin?: number; topics?: string }) {
  return {
    ...(t.testType ? { test_type: t.testType } : {}),
    ...(t.startTime ? { start_time: t.startTime } : {}),
    ...(t.durationMin ? { duration_min: t.durationMin } : {}),
    ...(t.topics !== undefined ? { topics: t.topics } : {}),
  };
}

export async function apiCreateTest(input: {
  className: string;
  subject: string;
  title: string;
  date: string;
  totalMarks: number;
  testType?: string;
  startTime?: string;
  durationMin?: number;
  topics?: string;
}): Promise<void> {
  await call("POST", "/api/admin/tests", {
    ...testDetails(input),
    class_name: input.className,
    subject: input.subject,
    title: input.title,
    test_date: input.date,
    total_marks: input.totalMarks,
  });
}

export async function apiPatchTest(
  id: string,
  patch: { className?: string; subject?: string; title?: string; date?: string; totalMarks?: number; testType?: string; startTime?: string; durationMin?: number; topics?: string }
): Promise<void> {
  const body: Record<string, unknown> = { id, ...testDetails(patch) };
  if (patch.className !== undefined) body.class_name = patch.className;
  if (patch.subject !== undefined) body.subject = patch.subject;
  if (patch.title !== undefined) body.title = patch.title;
  if (patch.date !== undefined) body.test_date = patch.date;
  if (patch.totalMarks !== undefined) body.total_marks = patch.totalMarks;
  await call("PATCH", "/api/admin/tests", body);
}

export async function apiDeleteTest(id: string): Promise<void> {
  await call("DELETE", `/api/admin/tests?id=${encodeURIComponent(id)}`);
}

export async function apiSavePtms(ptms: CampusPtm[]): Promise<void> {
  await call("PUT", "/api/admin/ptms", { ptms });
}

export interface BulkImportRowPayload {
  rowNum: number;
  full_name: string;
  class_name: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_email?: string;
  concession_type: FeeDiscountType;
  concession_value: number;
  concession_unit: "pct" | "pkr";
  concession_note?: string;
  gender?: string;
}

export interface BulkImportResult {
  imported: number;
  challansCreated: number;
  /** Classes whose students got no voucher because the class has no fee structure. */
  skippedGrades?: string[];
  challanError?: string;
  failed: Array<{ rowNum: number; name: string; error: string }>;
}

export async function apiImportStudents(
  rows: BulkImportRowPayload[],
  genChallan = false
): Promise<BulkImportResult> {
  const j = await call("POST", "/api/admin/students/import", {
    rows,
    gen_challan: genChallan,
  });
  return {
    imported: Number(j.imported ?? 0),
    challansCreated: Number(j.challansCreated ?? 0),
    skippedGrades: (j.skippedGrades as string[] | undefined) ?? [],
    challanError: typeof j.challanError === "string" ? j.challanError : undefined,
    failed: (j.failed as BulkImportResult["failed"]) ?? [],
  };
}
