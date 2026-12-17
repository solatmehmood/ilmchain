import { appDate } from "@/lib/config/demoDate";
import {
  apiError,
  apiOk,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

const ALLOWED_STATUSES = new Set(["Draft", "Approved", "Paid"]);
const ALLOWED_METHODS = new Set(["Bank Transfer", "Cash", "Cheque"]);

const DEFAULT_BASE_BY_ROLE: Record<string, number> = {
  admin: 95000,
  accountant: 65000,
  teacher: 52000,
};

function isMissingTable(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "42P01" ||
    /payroll_slips|staff_salaries|staff_attendance/i.test(err.message ?? "")
  );
}

function calcNet(
  base: number,
  allowances: number,
  bonus: number,
  attDed: number,
  otherDed: number
): number {
  return Math.max(0, Math.round(base + allowances + bonus - attDed - otherDed));
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const monthFilter = url.searchParams.get("month");
  const campusFilter = url.searchParams.get("campusId");

  if (monthFilter && !/^\d{4}-\d{2}$/.test(monthFilter)) {
    return apiError("month must be YYYY-MM.", 400);
  }

  if (guard.mode === "mock") {
    return apiOk({
      mode: "mock",
      staff: [],
      salaries: [],
      slips: [],
      attendanceByStaff: {},
    });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  let staffQ = guard.supabase
    .from("profiles")
    .select("id, school_id, campus_id, role, full_name, email, phone, title, assignment, is_active")
    .eq("school_id", schoolId)
    .in("role", ["admin", "accountant", "teacher"])
    .order("full_name", { ascending: true });

  let salQ = guard.supabase
    .from("staff_salaries")
    .select("*")
    .eq("school_id", schoolId);

  let slipQ = guard.supabase
    .from("payroll_slips")
    .select("*")
    .eq("school_id", schoolId)
    .order("payroll_month", { ascending: false })
    .order("created_at", { ascending: false });

  if (guard.profile.role === "group") {
    if (campusFilter) {
      staffQ = staffQ.eq("campus_id", campusFilter);
      salQ = salQ.eq("campus_id", campusFilter);
      slipQ = slipQ.eq("campus_id", campusFilter);
    }
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    staffQ = staffQ.eq("campus_id", guard.profile.campus_id);
    salQ = salQ.eq("campus_id", guard.profile.campus_id);
    slipQ = slipQ.eq("campus_id", guard.profile.campus_id);
  }

  if (monthFilter) {
    slipQ = slipQ.eq("payroll_month", monthFilter);
  }

  const [staffRes, salRes, slipRes] = await Promise.all([staffQ, salQ, slipQ]);

  if (staffRes.error) return apiError(staffRes.error.message, 500);
  if (salRes.error && !isMissingTable(salRes.error)) {
    return apiError(salRes.error.message, 500);
  }
  if (slipRes.error && !isMissingTable(slipRes.error)) {
    return apiError(slipRes.error.message, 500);
  }

  // Optional monthly staff attendance tally (auto-pulled for deductions)
  const attendanceByStaff: Record<
    string,
    { present: number; late: number; leave: number; absent: number }
  > = {};

  if (monthFilter) {
    const [y, m] = monthFilter.split("-").map(Number) as [number, number];
    const lastDay = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    let attQ = guard.supabase
      .from("staff_attendance")
      .select("staff_id, status")
      .eq("school_id", schoolId)
      .gte("attendance_date", `${monthFilter}-01`)
      .lte("attendance_date", lastDay);

    if (guard.profile.role !== "group" && guard.profile.campus_id) {
      attQ = attQ.eq("campus_id", guard.profile.campus_id);
    } else if (campusFilter) {
      attQ = attQ.eq("campus_id", campusFilter);
    }

    const attRes = await attQ;
    if (!attRes.error && Array.isArray(attRes.data)) {
      for (const row of attRes.data) {
        const sid = String(row.staff_id);
        const cur = (attendanceByStaff[sid] ??= {
          present: 0,
          late: 0,
          leave: 0,
          absent: 0,
        });
        if (row.status === "P") cur.present += 1;
        else if (row.status === "L") cur.late += 1;
        else if (row.status === "Lv") cur.leave += 1;
        else if (row.status === "A") cur.absent += 1;
      }
    }
  }

  return apiOk({
    mode: "supabase",
    staff: staffRes.data ?? [],
    salaries: salRes.error ? [] : salRes.data ?? [],
    slips: slipRes.error ? [] : slipRes.data ?? [],
    attendanceByStaff,
    pendingMigration: Boolean(salRes.error || slipRes.error),
  });
}

interface GeneratePayrollPayload {
  payroll_month?: string;
  month?: string;
  role?: string; // "all" | "teacher" | "admin" | "accountant"
  use_attendance_deductions?: boolean;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<GeneratePayrollPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const payrollMonth = (body.payroll_month ?? body.month ?? "").trim();
  if (!/^\d{4}-\d{2}$/.test(payrollMonth)) {
    return apiError("payroll_month must be in YYYY-MM format.", 400);
  }
  const roleFilter = (body.role ?? "all").trim().toLowerCase();
  const useAtt = body.use_attendance_deductions !== false;

  const { data: session, error: sessErr } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .limit(1)
    .single();
  if (sessErr || !session) return apiError("Active academic session not found.", 400);

  const [y, m] = payrollMonth.split("-").map(Number) as [number, number];
  const lastDay = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);

  let staffQ = guard.supabase
    .from("profiles")
    .select("id, role, is_active")
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .eq("is_active", true)
    .in("role", ["admin", "accountant", "teacher"]);

  if (roleFilter !== "all" && ["admin", "accountant", "teacher"].includes(roleFilter)) {
    staffQ = staffQ.eq("role", roleFilter);
  }

  const [staffRes, salRes, existRes, attRes] = await Promise.all([
    staffQ,
    guard.supabase
      .from("staff_salaries")
      .select("*")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId),
    guard.supabase
      .from("payroll_slips")
      .select("staff_id")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .eq("payroll_month", payrollMonth),
    guard.supabase
      .from("staff_attendance")
      .select("staff_id, status")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .gte("attendance_date", `${payrollMonth}-01`)
      .lte("attendance_date", lastDay),
  ]);

  if (staffRes.error) return apiError(staffRes.error.message, 500);
  if (salRes.error) return apiError(salRes.error.message, 500);
  if (existRes.error) return apiError(existRes.error.message, 500);

  const salByStaff = new Map((salRes.data ?? []).map((r) => [r.staff_id, r]));
  const existingSet = new Set((existRes.data ?? []).map((r) => r.staff_id));
  const absentByStaff = new Map<string, number>();

  if (!attRes.error && Array.isArray(attRes.data)) {
    for (const r of attRes.data) {
      if (r.status === "A") {
        absentByStaff.set(r.staff_id, (absentByStaff.get(r.staff_id) ?? 0) + 1);
      }
    }
  }

  const toInsert = [];
  let seq = 1;
  for (const st of staffRes.data ?? []) {
    if (existingSet.has(st.id)) continue;
    const cfg = salByStaff.get(st.id);
    const base = Number(cfg?.base_salary_pkr ?? DEFAULT_BASE_BY_ROLE[st.role] ?? 48000);
    const allowances = Number(cfg?.allowances_pkr ?? 5000);
    const otherDed = Number(cfg?.default_deduction_pkr ?? 0);
    const workingDays = Number(cfg?.working_days_per_month ?? 26);
    const absentDays = useAtt ? (absentByStaff.get(st.id) ?? 0) : 0;
    const attDed =
      useAtt && absentDays > 0 && workingDays > 0
        ? Math.round((base / workingDays) * absentDays)
        : 0;
    const net = calcNet(base, allowances, 0, attDed, otherDed);

    toInsert.push({
      slip_no: `PAY-${payrollMonth.replace("-", "")}-${Date.now().toString().slice(-4)}${String(seq++).padStart(2, "0")}`,
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      staff_id: st.id,
      payroll_month: payrollMonth,
      base_salary_pkr: base,
      allowances_pkr: allowances,
      bonus_pkr: 0,
      working_days: workingDays,
      absent_days: absentDays,
      attendance_deduction_pkr: attDed,
      other_deduction_pkr: otherDed,
      deduction_note: absentDays > 0 ? `${absentDays} absent day(s) auto-deducted` : null,
      net_payable_pkr: net,
      status: "Draft",
    });
  }

  if (toInsert.length === 0) {
    return apiOk({ generatedCount: 0, slips: [] });
  }

  const { data: created, error: insErr } = await guard.supabase
    .from("payroll_slips")
    .insert(toInsert)
    .select();

  if (insErr) return apiError(insErr.message, 500);
  return apiOk({ generatedCount: (created ?? []).length, slips: created ?? [] }, 201);
}

interface PatchPayrollPayload {
  action?: "update" | "pay";
  id?: string;
  ids?: string[];
  base_salary_pkr?: number;
  allowances_pkr?: number;
  bonus_pkr?: number;
  working_days?: number;
  absent_days?: number;
  attendance_deduction_pkr?: number;
  other_deduction_pkr?: number;
  deduction_note?: string | null;
  status?: string;
  paid_date?: string;
  payment_method?: string;
  payment_ref?: string | null;
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["accountant", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<PatchPayrollPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  // Action: Disburse / mark paid (single or bulk)
  if (body.action === "pay") {
    const ids = Array.isArray(body.ids) && body.ids.length > 0
      ? body.ids.map(String)
      : body.id
      ? [String(body.id)]
      : [];
    if (ids.length === 0) return apiError("At least one payslip id is required.", 400);

    const method = (body.payment_method ?? "Bank Transfer").trim();
    if (!ALLOWED_METHODS.has(method)) {
      return apiError("Invalid payment_method. Use Bank Transfer, Cash, or Cheque.", 400);
    }
    const paidDate =
      (body.paid_date ?? "").trim() || appDate();
    if (!isValidIsoDate(paidDate)) {
      return apiError("paid_date must be YYYY-MM-DD.", 400);
    }
    const ref = body.payment_ref?.trim().slice(0, 120) || null;

    const { data: updated, error: upErr } = await guard.supabase
      .from("payroll_slips")
      .update({
        status: "Paid",
        paid_date: paidDate,
        payment_method: method,
        payment_ref: ref,
        paid_by: guard.profile.id,
        updated_at: new Date().toISOString(),
      })
      .in("id", ids)
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .neq("status", "Paid")
      .select();

    if (upErr) return apiError(upErr.message, 500);
    return apiOk({ paidCount: (updated ?? []).length, slips: updated ?? [] });
  }

  // Action: Edit single payslip (allowances, bonus, deductions, attendance override, Draft/Approved)
  if (!body.id) return apiError("Payslip id is required.", 400);

  const { data: existing, error: fetchErr } = await guard.supabase
    .from("payroll_slips")
    .select("*")
    .eq("id", body.id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .single();

  if (fetchErr || !existing) {
    return apiError("Payslip not found in your campus.", 404);
  }
  if (existing.status === "Paid") {
    return apiError("Cannot edit an already Paid payslip.", 400);
  }

  const base = body.base_salary_pkr !== undefined ? Math.round(Number(body.base_salary_pkr)) : Number(existing.base_salary_pkr);
  const allowances = body.allowances_pkr !== undefined ? Math.round(Number(body.allowances_pkr)) : Number(existing.allowances_pkr);
  const bonus = body.bonus_pkr !== undefined ? Math.round(Number(body.bonus_pkr)) : Number(existing.bonus_pkr);
  const workingDays = body.working_days !== undefined ? Math.round(Number(body.working_days)) : Number(existing.working_days);
  const absentDays = body.absent_days !== undefined ? Math.round(Number(body.absent_days)) : Number(existing.absent_days);
  const attDed = body.attendance_deduction_pkr !== undefined ? Math.round(Number(body.attendance_deduction_pkr)) : Number(existing.attendance_deduction_pkr);
  const otherDed = body.other_deduction_pkr !== undefined ? Math.round(Number(body.other_deduction_pkr)) : Number(existing.other_deduction_pkr);

  if ([base, allowances, bonus, absentDays, attDed, otherDed].some((n) => !Number.isFinite(n) || n < 0)) {
    return apiError("Salary, bonus, absent days, and deductions must be non-negative.", 400);
  }
  if (!Number.isFinite(workingDays) || workingDays < 1 || workingDays > 31) {
    return apiError("working_days must be between 1 and 31.", 400);
  }

  const nextStatus = body.status ?? existing.status;
  if (!ALLOWED_STATUSES.has(nextStatus) || nextStatus === "Paid") {
    return apiError("Use action='pay' to mark a payslip as Paid; status must be Draft or Approved.", 400);
  }

  const netPayable = calcNet(base, allowances, bonus, attDed, otherDed);
  const note =
    body.deduction_note !== undefined
      ? body.deduction_note?.trim().slice(0, 240) || null
      : existing.deduction_note;

  const { data: updated, error: upErr } = await guard.supabase
    .from("payroll_slips")
    .update({
      base_salary_pkr: base,
      allowances_pkr: allowances,
      bonus_pkr: bonus,
      working_days: workingDays,
      absent_days: absentDays,
      attendance_deduction_pkr: attDed,
      other_deduction_pkr: otherDed,
      deduction_note: note,
      net_payable_pkr: netPayable,
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", existing.id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .select()
    .single();

  if (upErr) return apiError(upErr.message, 500);
  return apiOk({ slip: updated });
}
