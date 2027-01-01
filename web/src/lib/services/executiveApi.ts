import { apiFetch } from "@/lib/services/apiFetch";
import { sessionEnded } from "@/lib/services/sessionEnded";
import { appDate } from "@/lib/config/demoDate";
import { fromDbId, toDbId } from "@/lib/supabase/idMap";
import type { CampusFinanceSummary } from "@/lib/services/executiveStore";
import type {
  ExecutiveIssue,
  ExecutiveNotice,
  ExecutiveStaffMember,
  IssueStatus,
  StaffRoleLabel,
} from "./executiveStore";

/** Thin client for /api/executive/*. Used by executiveStore only when the Supabase backend flag is on. */

interface ApiOk { ok: true; [k: string]: unknown }
/** The server no longer knows this session (expired, signed out elsewhere, or revoked). */

async function call(method: string, url: string, body?: unknown): Promise<ApiOk> {
  const res = await apiFetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });
  const json = (await res.json().catch(() => null)) as (ApiOk & { error?: string }) | null;
  if (res.status === 401) return sessionEnded();
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json;
}

type DbRole = "admin" | "accountant" | "teacher";
const ROLE_TO_LABEL: Record<DbRole, StaffRoleLabel> = { admin: "School Admin", accountant: "Accountant", teacher: "Teacher" };
const LABEL_TO_ROLE: Record<StaffRoleLabel, DbRole> = { "School Admin": "admin", Accountant: "accountant", Teacher: "teacher" };

type CampusName = (campusId: string) => string;

interface DbStaff {
  id: string; school_id: string; campus_id: string | null; role: string; full_name: string; email: string;
  phone: string; title: string; assignment: string; classes?: string; is_active: boolean; on_leave?: boolean;
}
interface DbNotice {
  id: string; school_id: string; campus_id: string | null; kind: "Notice" | "PTM"; title: string;
  event_date: string; audience: string; summary: string;
}
interface DbIssue {
  id: string; school_id: string; campus_id: string; type: ExecutiveIssue["type"]; subject: string; detail: string;
  reporter_name: string; reporter_role: string; status: IssueStatus; official_response: string; created_at: string;
  responded_by_name?: string | null; responded_by_role?: string | null; responded_at?: string | null;
}

const REPORTER: Record<string, ExecutiveIssue["reporterRole"]> = { parent: "Parent", teacher: "Teacher", admin: "School Admin" };

export async function apiFetchStaff(campusName: CampusName): Promise<ExecutiveStaffMember[]> {
  const j = await call("GET", "/api/executive/staff");
  return (j.staff as DbStaff[])
    .filter((s) => s.role in ROLE_TO_LABEL)
    .map((s) => {
      const campus_id = fromDbId(s.campus_id) ?? "";
      // A stored title that only repeats the role ("teacher") is not an assignment: the Role column already says it.
      const assignment = s.assignment || s.title || "";
      const repeatsRole = [s.role, ROLE_TO_LABEL[s.role as DbRole]].some((r) => assignment.trim().toLowerCase() === r.toLowerCase());
      return {
        id: s.id,
        school_id: fromDbId(s.school_id) ?? "",
        campus_id,
        campusName: campusName(campus_id),
        name: s.full_name,
        role: ROLE_TO_LABEL[s.role as DbRole],
        assignment: repeatsRole ? "" : assignment,
        classes: s.classes,
        email: s.email,
        phone: s.phone,
        status: s.is_active && !s.on_leave ? "Active" : "On Leave",
      } satisfies ExecutiveStaffMember;
    });
}

export async function apiFetchNotices(campusName: CampusName): Promise<ExecutiveNotice[]> {
  const j = await call("GET", "/api/executive/notices");
  return (j.notices as DbNotice[]).map((n) => ({
    id: n.id,
    school_id: fromDbId(n.school_id) ?? "",
    campusScope: n.campus_id ? campusName(fromDbId(n.campus_id) ?? "") : "All Campuses",
    kind: n.kind,
    title: n.title,
    date: n.event_date,
    audience: n.audience as ExecutiveNotice["audience"],
    summary: n.summary,
  }));
}

export async function apiFetchIssues(campusName: CampusName): Promise<ExecutiveIssue[]> {
  const j = await call("GET", "/api/executive/issues");
  return (j.issues as DbIssue[]).map((i) => {
    const campus_id = fromDbId(i.campus_id) ?? "";
    return {
      id: i.id,
      school_id: fromDbId(i.school_id) ?? "",
      campus_id,
      campusName: campusName(campus_id),
      type: i.type,
      subject: i.subject,
      detail: i.detail,
      reporterName: i.reporter_name,
      reporterRole: REPORTER[i.reporter_role] ?? "Parent",
      date: i.created_at.slice(0, 10),
      status: i.status,
      response: i.official_response,
      responseBy: i.responded_by_name ?? undefined,
      responseRole: i.responded_by_role ?? undefined,
      responseAt: i.responded_at ? appDate(new Date(i.responded_at)) : undefined,
    } satisfies ExecutiveIssue;
  });
}

export interface EmailDelivery {
  status: "sent" | "queued" | "failed";
  provider: string;
  error?: string;
}

export interface BulkDelivery {
  attempted: number;
  sent: number;
  queued: number;
  failed: number;
}

export interface StaffOnboarding {
  email: string;
  tempPassword: string;
  mustChangePassword: boolean;
  emailStatus?: EmailDelivery | null;
}

export async function apiCreateStaff(m: Omit<ExecutiveStaffMember, "id" | "school_id">): Promise<StaffOnboarding | null> {
  const j = await call("POST", "/api/executive/staff", {
    full_name: m.name,
    email: m.email,
    phone: m.phone,
    role: LABEL_TO_ROLE[m.role],
    campus_id: toDbId(m.campus_id),
    assignment: m.assignment,
  });
  return (j.onboarding as StaffOnboarding | undefined) ?? null;
}

/** Campus rename/city/head. Other campus fields (email, phone, status) have no DB column. */
export async function apiPatchCampus(
  campusId: string,
  patch: { name?: string; city?: string; head_name?: string }
): Promise<void> {
  await call("PATCH", "/api/executive/campuses", { campusId: toDbId(campusId), ...patch });
}

export async function apiFetchCampusBank(campusId: string): Promise<{ name: string; title: string; accountNo: string }> {
  const res = await fetch("/api/executive/campuses", { credentials: "same-origin" });
  const j = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; campuses?: Array<Record<string, unknown>> } | null;
  if (!res.ok || !j?.ok) throw new Error(j?.error ?? "Could not load the bank account.");
  const c = (j.campuses ?? []).find((x) => x.id === toDbId(campusId));
  return { name: String(c?.bank_name ?? ""), title: String(c?.bank_account_title ?? ""), accountNo: String(c?.bank_account_no ?? "") };
}

export async function apiSaveCampusBank(campusId: string, b: { name: string; title: string; accountNo: string }): Promise<void> {
  await call("PATCH", "/api/executive/campuses", { campusId: toDbId(campusId), bank_name: b.name, bank_account_title: b.title, bank_account_no: b.accountNo });
}

export interface DbExpenseRow {
  id: string;
  campus_id: string;
  date: string;
  type: "OpEx" | "CapEx";
  cat: string;
  desc: string;
  amount: number;
}

/** Live per-campus figures, keyed with the UI's campus ids. */
export async function apiFetchCampusStats(): Promise<{ stats: CampusFinanceSummary[]; partial: boolean }> {
  const j = await call("GET", "/api/executive/overview");
  const errors = j.errors as unknown;
  // The API flags figures it could not count; the UI then shows "could not load" instead of a wrong number.
  const partial = j.partial === true || (Array.isArray(errors) ? errors.length > 0 : !!errors && typeof errors === "object" && Object.keys(errors).length > 0);
  return { stats: ((j.campusStats as CampusFinanceSummary[]) ?? []).map((s) => ({ ...s, campus_id: fromDbId(s.campus_id) ?? s.campus_id })), partial };
}

/** Exam marks of one campus (the current session), for the campus Results card. */
export async function apiFetchCampusMarks(campusId: string): Promise<Array<{ term: string; subject: string; obtained_marks: number; total_marks: number }>> {
  const j = await call("GET", `/api/teacher/exam-marks?campusId=${encodeURIComponent(toDbId(campusId) ?? campusId)}`);
  return (j.marks as Array<{ term: string; subject: string; obtained_marks: number; total_marks: number }>) ?? [];
}

/** Salaries paid (or fees received) by one campus in one month, by payment date (for Net Surplus). */
export interface PayrollMonthRow {
  campus_id: string;
  month: string;
  amount: number;
}

export async function apiFetchExpenses(): Promise<{ expenses: DbExpenseRow[]; payroll: PayrollMonthRow[]; received: PayrollMonthRow[] }> {
  const j = await call("GET", "/api/executive/expenses");
  return { expenses: (j.expenses as DbExpenseRow[]) ?? [], payroll: (j.payroll as PayrollMonthRow[]) ?? [], received: (j.received as PayrollMonthRow[]) ?? [] };
}

export async function apiCreateExpense(row: Omit<DbExpenseRow, "id">): Promise<void> {
  await call("POST", "/api/executive/expenses", {
    campus_id: toDbId(row.campus_id),
    date: row.date,
    type: row.type,
    category: row.cat,
    description: row.desc,
    amount: row.amount,
  });
}

export async function apiPatchStaff(id: string, patch: Partial<Omit<ExecutiveStaffMember, "id" | "school_id">>): Promise<void> {
  const body: Record<string, unknown> = { id };
  if (patch.name !== undefined) body.full_name = patch.name;
  if (patch.phone !== undefined) body.phone = patch.phone;
  if (patch.assignment !== undefined) body.assignment = patch.assignment;
  if (patch.role !== undefined) body.role = LABEL_TO_ROLE[patch.role];
  if (patch.campus_id !== undefined) body.campus_id = toDbId(patch.campus_id);
  if (patch.status !== undefined) {
    // On Leave is an HR status: the person keeps their login.
    body.is_active = true;
    body.on_leave = patch.status === "On Leave";
  }
  if (Object.keys(body).length === 1) return; // e.g. email/campusName: no column to write
  await call("PATCH", "/api/executive/staff", body);
}

/** Access switch used by delete + Undo: the account is suspended first and removed only after the Undo window. */
export async function apiSetStaffAccess(id: string, active: boolean): Promise<void> {
  await call("PATCH", "/api/executive/staff", { id, is_active: active });
}

export async function apiDeleteStaff(id: string): Promise<void> {
  await call("DELETE", `/api/executive/staff?id=${encodeURIComponent(id)}`);
}

export async function apiCreateNotice(
  n: Omit<ExecutiveNotice, "id" | "school_id">,
  campusId: string | null,
  notify = true
): Promise<BulkDelivery | null> {
  const j = await call("POST", "/api/executive/notices", {
    kind: n.kind,
    title: n.title,
    summary: n.summary,
    audience: n.audience,
    event_date: n.date,
    campus_id: campusId ? toDbId(campusId) : null,
    notify,
  });
  return (j.delivery as BulkDelivery | undefined) ?? null;
}

export async function apiPatchIssue(
  id: string,
  patch: { status: IssueStatus; response: string; notify?: boolean }
): Promise<EmailDelivery | null> {
  const j = await call("PATCH", "/api/executive/issues", {
    id,
    status: patch.status,
    official_response: patch.response,
    notify: patch.notify !== false,
  });
  return (j.emailStatus as EmailDelivery | undefined) ?? null;
}
