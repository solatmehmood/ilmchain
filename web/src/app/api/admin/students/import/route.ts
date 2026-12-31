import { appDate, voucherDueDate } from "@/lib/config/demoDate";
import { schoolModuleOn } from "@/lib/supabase/schoolFeatures";
import { freeSeats, nextRollNumbers, studentDetails } from "@/lib/supabase/studentFields";
import {
  apiError,
  asTrimmedString,
  apiOk,
  isValidEmail,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";
import { NAME_ERROR } from "@/lib/utils/studentCsv";

const ALLOWED_CONCESSIONS = new Set([
  "None",
  "Sibling",
  "Merit",
  "Teacher Child",
  "Reference",
  "Custom",
]);

const MAX_BATCH = 500;

interface BulkRowPayload {
  rowNum?: number;
  full_name?: string;
  class_name?: string;
  guardian_name?: string;
  guardian_email?: string;
  guardian_phone?: string;
  concession_type?: string;
  concession_value?: number;
  concession_unit?: "pct" | "pkr";
  concession_note?: string;
}

interface BulkImportPayload {
  rows?: BulkRowPayload[];
  gen_challan?: boolean;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  if (!(await schoolModuleOn(guard.supabase, schoolId, "students"))) return apiError("Students And Admissions is turned off for this school.", 403);

  const body = await parseJsonBody<BulkImportPayload>(request);
  if (!body || !Array.isArray(body.rows) || body.rows.length === 0) {
    return apiError("rows array is required and must contain at least one student.", 400);
  }
  if (body.rows.length > MAX_BATCH) {
    return apiError(`Maximum ${MAX_BATCH} students per CSV import batch.`, 400);
  }

  // Load campus session, classes, discount rules, and fee structures once.
  const [{ data: session, error: sessErr }, { data: classRows }, { data: rules }, { data: feeRows }] =
    await Promise.all([
      guard.supabase
        .from("academic_sessions")
        .select("id")
        .eq("school_id", schoolId)
        .eq("is_default", true)
        .limit(1)
        .single(),
      guard.supabase
        .from("classes_sections")
        .select("id, grade, section, session_id")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId),
      guard.supabase
        .from("discount_rules")
        .select("reference_max_pct, custom_max_pct")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId)
        .maybeSingle(),
      guard.supabase
        .from("fee_structures")
        .select("session_id, grade, tuition_pkr, activity_pkr, computer_pkr")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId),
    ]);

  if (sessErr || !session) {
    return apiError("Active academic session not found.", 400);
  }

  const classMap = new Map<string, { id: string; grade: string; label: string }>();
  for (const c of (classRows ?? []).filter((r) => r.session_id === session.id)) {
    const label = `${c.grade}-${c.section}`;
    classMap.set(label.toLowerCase(), { id: c.id, grade: c.grade, label });
  }
  const feeMap = new Map<string, { tuition: number; activity: number; computer: number }>();
  for (const f of (feeRows ?? []).filter((r) => r.session_id === session.id)) {
    feeMap.set(String(f.grade).toLowerCase(), {
      tuition: Number(f.tuition_pkr ?? 0),
      activity: Number(f.activity_pkr ?? 0),
      computer: Number(f.computer_pkr ?? 0),
    });
  }

  const failed: Array<{ rowNum: number; name: string; error: string }> = [];
  const toInsert: Array<{
    rowNum: number;
    insert: Record<string, unknown>;
    grade: string;
    concessionType: string;
    concessionValue: number;
    concessionUnit: "pct" | "pkr";
    concessionNote: string;
    admissionNo: string;
  }> = [];

  const batchTag = Date.now().toString().slice(-5);

  const seats = await freeSeats(guard.supabase, campusId, session.id, body.rows.map((r) => classMap.get(asTrimmedString(r.class_name).toLowerCase())?.label ?? ""));
  if (!seats) return apiError("Could not check the section capacity. Please try again.", 500);

  body.rows.forEach((raw, idx) => {
    const rowNum = Number(raw.rowNum ?? idx + 2);
    const fullName = asTrimmedString(raw.full_name).replace(/\s+/g, " ");
    const rawClass = asTrimmedString(raw.class_name);
    const guardianName = asTrimmedString(raw.guardian_name);
    const guardianEmail = asTrimmedString(raw.guardian_email).toLowerCase();
    const guardianPhone = asTrimmedString(raw.guardian_phone);
    const concessionType = asTrimmedString(raw.concession_type) || "None";
    const concessionUnit: "pct" | "pkr" = raw.concession_unit === "pkr" ? "pkr" : "pct";
    const concessionValue = concessionType === "None" ? 0 : Number(raw.concession_value ?? 0);
    const concessionNote = asTrimmedString(raw.concession_note);

    if (!fullName || !rawClass || !guardianName) {
      failed.push({ rowNum, name: fullName || "(unnamed)", error: "Name, class, and guardian are required." });
      return;
    }
    if (fullName.length > 120 || guardianName.length > 120) {
      failed.push({ rowNum, name: fullName, error: NAME_ERROR });
      return;
    }
    if (guardianEmail && !isValidEmail(guardianEmail)) {
      failed.push({ rowNum, name: fullName, error: "Invalid guardian email." });
      return;
    }
    if (guardianPhone && !isValidPhone(guardianPhone)) {
      failed.push({ rowNum, name: fullName, error: PHONE_ERROR });
      return;
    }
    if (!ALLOWED_CONCESSIONS.has(concessionType)) {
      failed.push({ rowNum, name: fullName, error: `Invalid concession type "${concessionType}".` });
      return;
    }
    if (!Number.isFinite(concessionValue) || concessionValue < 0 || (concessionUnit === "pct" && concessionValue > 100)) {
      failed.push({ rowNum, name: fullName, error: "Invalid concession value." });
      return;
    }
    if ((concessionType === "Reference" || concessionType === "Custom") && !concessionNote) {
      failed.push({ rowNum, name: fullName, error: `Note required for ${concessionType} discount.` });
      return;
    }

    const cls = classMap.get(rawClass.toLowerCase());
    if (classMap.size > 0 && !cls) {
      failed.push({ rowNum, name: fullName, error: `Class "${rawClass}" not found on this campus.` });
      return;
    }
    const resolvedGrade = cls?.grade ?? (rawClass.split("-")[0]?.trim() || rawClass);
    const resolvedClassName = cls?.label ?? rawClass;

    if (rules && (concessionType === "Reference" || concessionType === "Custom")) {
      const maxPct =
        concessionType === "Reference"
          ? Number(rules.reference_max_pct)
          : Number(rules.custom_max_pct);
      if (concessionUnit === "pct" && concessionValue > maxPct) {
        failed.push({ rowNum, name: fullName, error: `${concessionType} discount exceeds campus cap (${maxPct}%).` });
        return;
      }
      if (concessionUnit === "pkr") {
        const baseTuition = feeMap.get(resolvedGrade.toLowerCase())?.tuition;
        if (baseTuition === undefined) {
          failed.push({ rowNum, name: fullName, error: `Set the fee structure for ${resolvedGrade} before giving a fixed PKR discount.` });
          return;
        }
        const maxPKR = Math.round((baseTuition * maxPct) / 100);
        if (concessionValue > maxPKR) {
          failed.push({ rowNum, name: fullName, error: `${concessionType} discount exceeds campus cap (PKR ${maxPKR}).` });
          return;
        }
      }
    }

    const rowDetails = studentDetails(raw as Record<string, unknown>);
    if (typeof rowDetails === "string") {
      failed.push({ rowNum, name: fullName, error: rowDetails });
      return;
    }
    const left = seats.get(resolvedClassName);
    if (left === 0) {
      failed.push({ rowNum, name: fullName, error: `${resolvedClassName} is full.` });
      return;
    }
    if (left !== undefined) seats.set(resolvedClassName, left - 1);
    const admissionNo = `STU-${batchTag}${String(idx + 1).padStart(3, "0")}`;
    toInsert.push({
      rowNum,
      admissionNo,
      grade: resolvedGrade,
      concessionType,
      concessionValue,
      concessionUnit,
      concessionNote,
      insert: {
        ...rowDetails,
        admission_no: admissionNo,
        school_id: schoolId,
        campus_id: campusId,
        session_id: session.id,
        class_id: cls?.id ?? null,
        class_name: resolvedClassName,
        full_name: fullName,
        guardian_name: guardianName,
        guardian_email: guardianEmail || null,
        guardian_phone: guardianPhone.slice(0, 40),
        concession_type: concessionType,
        concession_value: concessionValue,
        concession_unit: concessionUnit,
        concession_note: concessionNote || null,
      },
    });
  });

  const rolls = await nextRollNumbers(guard.supabase, campusId, [...new Set(toInsert.map((x) => String(x.insert.class_name)))]);
  if (!rolls) return apiError("Could not assign roll numbers. Please try again.", 500);
  for (const x of toInsert) x.insert.roll_no = rolls(String(x.insert.class_name));

  if (toInsert.length === 0) {
    return apiError(failed[0]?.error ?? "No valid student rows to import.", 400);
  }

  const { data: inserted, error: insErr } = await guard.supabase
    .from("students")
    .insert(toInsert.map((x) => x.insert))
    .select("id, admission_no, full_name, class_name");

  if (insErr || !inserted) {
    return apiError(insErr?.message ?? "Failed to import students.", /Plan student limit/.test(insErr?.message ?? "") ? 400 : 500);
  }

  // Optional current-month fee challan generation
  let challansCreated = 0;
  let challanError: string | null = null;
  const skippedGrades = new Set<string>();
  if (body.gen_challan && inserted.length > 0) {
    const month = appDate().slice(0, 7);
    const metaByAdm = new Map(toInsert.map((x) => [x.admissionNo, x]));
    const challanRows = inserted.flatMap((stu) => {
      const m = metaByAdm.get(stu.admission_no);
      const fee = feeMap.get((m?.grade ?? "").toLowerCase());
      // No fee structure: never invent a price.
      if (!fee) {
        skippedGrades.add(m?.grade ?? "");
        return [];
      }
      const base = fee.tuition + fee.activity + fee.computer;
      const cType = m?.concessionType ?? "None";
      const cVal = m?.concessionValue ?? 0;
      const cUnit = m?.concessionUnit ?? "pct";
      const discountAmount =
        cType === "None"
          ? 0
          : cUnit === "pct"
            ? Math.min(base, Math.round((fee.tuition * cVal) / 100))
            : Math.min(base, Math.round(cVal));
      return [{
        school_id: schoolId,
        campus_id: campusId,
        session_id: session.id,
        student_id: stu.id,
        billing_month: month,
        due_date: voucherDueDate(appDate()),
        challan_no: `CH-${month.replace("-", "")}-${stu.admission_no}`,
        tuition_pkr: fee.tuition,
        activity_pkr: fee.activity,
        computer_pkr: fee.computer,
        discount_type: cType,
        discount_reason: m?.concessionNote || null,
        discount_amount_pkr: discountAmount,
        fine_pkr: 0,
        paid_pkr: 0,
        status: "Unpaid",
      }];
    });
    if (challanRows.length) {
      const { error: chErr } = await guard.supabase.from("fee_challans").insert(challanRows);
      if (chErr) challanError = chErr.message;
      else challansCreated = challanRows.length;
    }
  }

  return apiOk(
    {
      imported: inserted.length,
      challansCreated,
      ...(skippedGrades.size ? { skippedGrades: [...skippedGrades] } : {}),
      ...(challanError ? { challanError } : {}),
      failed,
    },
    201
  );
}
