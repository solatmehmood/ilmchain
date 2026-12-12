import type { DiscountRuleConfig, FeeDiscountType } from "@/lib/types/domain";
import { fromDbId } from "@/lib/supabase/idMap";
import type {
  AdminStudent,
  CampusAsset,
  CampusClassSection,
  CampusExpense,
  CampusIssue,
} from "./adminStore";

/** Thin client for /api/admin/* (+ /api/executive/issues for complaints). Used by adminStore only when the Supabase backend flag is on. */

interface ApiOk { ok: true; [k: string]: unknown }
async function call(method: string, url: string, body?: unknown): Promise<ApiOk> {
  const res = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const json = (await res.json().catch(() => null)) as (ApiOk & { error?: string }) | null;
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json;
}

/** Per-class fee components the UI does not show separately (it shows one monthly total). Kept so a total edit only moves tuition. */
export type FeeParts = Record<string, { activity: number; computer: number }>;

export interface AdminSnapshot {
  rules: DiscountRuleConfig | null;
  lateFinePKR: number;
  classes: CampusClassSection[];
  feeParts: FeeParts;
  students: AdminStudent[];
  expenses: CampusExpense[];
  assets: CampusAsset[];
  issues: CampusIssue[];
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

export function mapStudentRows(rows: Row[]): AdminStudent[] {
  // roll = position inside the class by admission time (the API stores no roll on admit)
  const stuRows = rows.slice().sort((a, b) => str(a.created_at).localeCompare(str(b.created_at)));
  const rollCount: Record<string, number> = {};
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
      session_id: "ses-2026-27",
      roll: rollCount[cn],
      name: str(x.full_name),
      photoUrl: x.photo_url ? str(x.photo_url) : undefined,
      className: cn,
      guardianName: str(x.guardian_name),
      guardianPhone: str(x.guardian_phone),
      familyId: x.family_id ? str(x.family_id) : undefined,
      discount: discountLabel(type, num(x.concession_value), unit),
      concessionType: type,
      concessionValue: num(x.concession_value),
      concessionUnit: unit,
      concessionNote: x.concession_note ? str(x.concession_note) : undefined,
      attendancePct: 100, // no attendance column on students; wired with the Teacher attendance module
      admittedMonth: str(x.admitted_on).slice(0, 7),
    };
  }).reverse(); // newest first, like the mock store
}

export async function apiFetchAdmin(): Promise<AdminSnapshot> {
  const [r, c, s, e, i] = await Promise.all([
    call("GET", "/api/admin/discount-rules"),
    call("GET", "/api/admin/classes"),
    call("GET", "/api/admin/students"),
    call("GET", "/api/admin/expenses-assets"),
    call("GET", "/api/executive/issues"),
  ]);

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
    feeParts[id] = { activity: num(x.activity_pkr), computer: num(x.computer_pkr) };
    return {
      id,
      school_id: fromDbId(str(x.school_id)) as string,
      campus_id: fromDbId(str(x.campus_id)) as string,
      grade: str(x.grade),
      section: str(x.section),
      teacher: str(x.teacher_name),
      room: str(x.room),
      capacity: num(x.capacity),
      monthlyFeePKR: num(x.tuition_pkr) + num(x.activity_pkr) + num(x.computer_pkr),
    };
  });

  const students = mapStudentRows(s.students as Row[]);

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
  }));

  return { rules, lateFinePKR: rr ? num(rr.late_fine_pkr) : 500, classes, feeParts, students, expenses, assets, issues };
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

/** The UI edits one monthly total; tuition absorbs the change and activity + computer stay as stored. */
export async function apiSaveClassFee(classId: string, totalPKR: number, parts: { activity: number; computer: number }): Promise<void> {
  const tuition = totalPKR - parts.activity - parts.computer;
  if (tuition < 0) throw new Error(`Monthly fee must be at least PKR ${parts.activity + parts.computer} (activity + computer fees).`);
  await call("PATCH", "/api/admin/classes", { class_id: classId, tuition_pkr: tuition });
}

export async function apiAdmitStudent(s: Omit<AdminStudent, "id" | "school_id" | "campus_id" | "session_id" | "roll" | "attendancePct" | "dbId">, classId: string | undefined, defaultPct: number): Promise<void> {
  const type = s.concessionType ?? "None";
  await call("POST", "/api/admin/students", {
    full_name: s.name,
    photo_url: s.photoUrl ?? null,
    class_id: classId ?? null,
    class_name: s.className,
    guardian_name: s.guardianName,
    guardian_phone: s.guardianPhone,
    concession_type: type,
    concession_value: type === "None" ? 0 : s.concessionValue ?? defaultPct,
    concession_unit: s.concessionUnit ?? "pct",
    concession_note: s.concessionNote ?? "",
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
  });
}

export async function apiUpdateIssue(id: string, patch: { status: CampusIssue["status"]; response: string }): Promise<void> {
  await call("PATCH", "/api/executive/issues", { id, status: patch.status, official_response: patch.response });
}
