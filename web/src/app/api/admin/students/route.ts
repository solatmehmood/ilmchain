import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";
import { NAME_ERROR } from "@/lib/utils/studentCsv";
import { TEACHER_STUDENT_COLUMNS, runningSession } from "@/lib/supabase/teacherScope";
import { appDate, voucherDueDate } from "@/lib/config/demoDate";
import { schoolModuleOn } from "@/lib/supabase/schoolFeatures";
import { concessionCapError, freeSeats, nextRollNumbers, studentDetails } from "@/lib/supabase/studentFields";
import {
  apiError,
  asTrimmedString,
  apiOk,
  isValidEmail,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
  fetchAllRows,
  isUuid,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { changeGuardianEmail, parentPortalOn, provisionGuardian, type GuardianLogin, type GuardianEmailChange } from "@/lib/supabase/guardianLogin";
import { MOCK_STUDENTS } from "@/lib/services/mockData";

const ALLOWED_CONCESSIONS = new Set([
  "None",
  "Sibling",
  "Merit",
  "Teacher Child",
  "Reference",
  "Custom",
]);

function isSafePhotoUrl(url: string): boolean {
  if (url.length > 500) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin", "accountant", "teacher", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const classNameFilter = url.searchParams.get("className");
  const search = url.searchParams.get("search")?.trim().toLowerCase() ?? "";
  const campusFilter = url.searchParams.get("campusId");

  if (guard.mode === "mock") {
    let rows = MOCK_STUDENTS;
    if (classNameFilter && classNameFilter !== "All") {
      rows = rows.filter((s) => s.className === classNameFilter);
    }
    if (search) {
      rows = rows.filter(
        (s) =>
          s.name.toLowerCase().includes(search) ||
          s.id.toLowerCase().includes(search) ||
          s.guardianName.toLowerCase().includes(search)
      );
    }
    return apiOk({ mode: "mock", students: rows });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const isGroup = guard.profile.role === "group";
  const scopeCampus = isGroup ? campusFilter : guard.profile.campus_id;
  if (!isGroup && !scopeCampus) return apiError("Campus scope missing.", 403);

  const isTeacher = guard.profile.role === "teacher";
  // A teacher only receives students (and guardian phones) of the classes they teach as class teacher.
  let teacherClasses: string[] | null = null;
  if (isTeacher) {
    const session = await runningSession(guard.supabase, schoolId);
    const { data: own, error: ownErr } = session
      ? await guard.supabase.from("classes_sections").select("grade, section").eq("campus_id", scopeCampus!).eq("session_id", session.id).eq("teacher_id", guard.profile.id)
      : { data: [], error: null };
    if (ownErr) return apiError("Could not check your classes.", 500);
    teacherClasses = (own ?? []).map((c) => `${c.grade}-${c.section}`);
    if (!teacherClasses.length) return apiOk({ mode: "supabase", students: [] });
  }
  const { data, error } = await fetchAllRows<any>((from, to) => {
    let query = (isTeacher ? createSupabaseAdminClient().from("students").select(TEACHER_STUDENT_COLUMNS) : guard.supabase.from("students").select("*")).eq("school_id", schoolId).eq("is_active", true);
    if (scopeCampus) query = query.eq("campus_id", scopeCampus);
    if (classNameFilter && classNameFilter !== "All") query = query.eq("class_name", classNameFilter);
    if (teacherClasses) query = query.in("class_name", teacherClasses);
    return query.order("created_at", { ascending: false }).order("id").range(from, to);
  });
  if (error) return apiError(error.message, 500);

  const filtered = search
    ? (data ?? []).filter(
        (s) =>
          s.full_name.toLowerCase().includes(search) ||
          s.admission_no.toLowerCase().includes(search) ||
          s.guardian_name.toLowerCase().includes(search)
      )
    : data ?? [];

  return apiOk({ mode: "supabase", students: filtered });
}

interface AdmitStudentPayload {
  full_name?: string;
  photo_url?: string | null;
  class_id?: string | null;
  class_name?: string;
  guardian_name?: string;
  guardian_email?: string;
  guardian_phone?: string;
  gen_challan?: unknown;
  concession_type?: string;
  concession_value?: number;
  concession_unit?: "pct" | "pkr";
  concession_note?: string;
  admitted_on?: string;
  gender?: string;
  date_of_birth?: string;
  guardian_relation?: string;
  address?: string;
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

  const body = await parseJsonBody<AdmitStudentPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);
  const details = studentDetails(body);
  if (typeof details === "string") return apiError(details, 400);

  const fullName = asTrimmedString(body.full_name).replace(/\s+/g, " ");
  const className = asTrimmedString(body.class_name);
  const guardianName = asTrimmedString(body.guardian_name);
  const guardianEmail = asTrimmedString(body.guardian_email).toLowerCase();
  const guardianPhone = asTrimmedString(body.guardian_phone);
  if (guardianPhone && !isValidPhone(guardianPhone)) return apiError(PHONE_ERROR, 400);
  const concessionType = body.concession_type ?? "None";
  const concessionUnit = body.concession_unit === "pkr" ? "pkr" : "pct";
  const concessionValue = concessionType === "None" ? 0 : Number(body.concession_value ?? 0);
  const concessionNote = asTrimmedString(body.concession_note);
  const photoUrl = asTrimmedString(body.photo_url) || null;

  if (fullName.length > 120 || guardianName.length > 120) return apiError(NAME_ERROR, 400);
  if (!fullName || !className || !guardianName) {
    return apiError("full_name, class_name, and guardian_name are required.", 400);
  }
  if (photoUrl && !isSafePhotoUrl(photoUrl)) {
    return apiError("photo_url must be a valid https:// or http:// URL (max 500 chars).", 400);
  }
  if (guardianEmail && !isValidEmail(guardianEmail)) {
    return apiError("guardian_email is not a valid email address.", 400);
  }
  if (!ALLOWED_CONCESSIONS.has(concessionType)) {
    return apiError("Invalid concession_type.", 400);
  }
  if (!Number.isFinite(concessionValue) || concessionValue < 0) {
    return apiError("concession_value must be a non-negative number.", 400);
  }
  if (concessionUnit === "pct" && concessionValue > 100) {
    return apiError("Percentage concession cannot exceed 100%.", 400);
  }
  if (
    (concessionType === "Reference" || concessionType === "Custom") &&
    !concessionNote
  ) {
    return apiError("concession_note is required for Reference and Custom concessions.", 400);
  }

  // Resolve active academic session
  const { data: session, error: sessErr } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .limit(1)
    .single();

  if (sessErr || !session) {
    return apiError("Active academic session not found.", 400);
  }

  // Verify class_id ownership if provided (prevents cross-tenant FK injection)
  let verifiedClassId: string | null = null;
  let resolvedGrade = className.split("-")[0]?.trim() || className;
  if (body.class_id) {
    const { data: cls, error: clsErr } = await guard.supabase
      .from("classes_sections")
      .select("id, grade")
      .eq("id", body.class_id)
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .single();
    if (clsErr || !cls) {
      return apiError("Selected class_id does not belong to your campus.", 403);
    }
    verifiedClassId = cls.id;
    resolvedGrade = cls.grade;
  } else {
    // A student without class_id is missing from section counts, so resolve it from the name.
    const { data: sections } = await guard.supabase.from("classes_sections").select("id, grade, section").eq("campus_id", campusId).eq("session_id", session.id);
    const target = (sections ?? []).find((c) => `${c.grade}-${c.section}` === className);
    if (!target) return apiError(`${className} is not a section of this campus.`, 400);
    verifiedClassId = target.id;
    resolvedGrade = target.grade;
  }

  const capError = await concessionCapError(guard.supabase, { schoolId, campusId, sessionId: session.id, grade: resolvedGrade, type: concessionType, unit: concessionUnit, value: concessionValue });
  if (capError) return apiError(capError, 400);

  const seats = await freeSeats(guard.supabase, campusId, session.id, [className]);
  if (!seats) return apiError("Could not check the section capacity. Please try again.", 500);
  if (seats.get(className) === 0) return apiError(`${className} is full. Raise its capacity or choose another section.`, 409);

  const rolls = await nextRollNumbers(guard.supabase, campusId, [className]);
  if (!rolls) return apiError("Could not assign a roll number. Please try again.", 500);

  const rand = String(Math.floor(10 + Math.random() * 90));
  const admissionNo = `STU-${Date.now().toString().slice(-6)}${rand}`;
  const { data: student, error: stuErr } = await guard.supabase
    .from("students")
    .insert({
      admission_no: admissionNo,
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      class_id: verifiedClassId,
      class_name: className,
      roll_no: rolls(className),
      ...details,
      full_name: fullName,
      photo_url: photoUrl,
      guardian_name: guardianName,
      guardian_email: guardianEmail || null,
      guardian_phone: guardianPhone.slice(0, 40),
      concession_type: concessionType,
      concession_value: concessionValue,
      concession_unit: concessionUnit,
      concession_note: concessionNote || null,
      ...(body.admitted_on && isValidIsoDate(body.admitted_on) ? { admitted_on: body.admitted_on } : {}),
    })
    .select()
    .single();

  if (stuErr || !student) {
    return apiError(stuErr?.message ?? "Failed to add student.", 400);
  }

  // Guardian login (siblings share one). Parent portal off: the contact details are saved, nothing is sent.
  let guardianProvisioned: GuardianLogin | null = null;
  if (guardianEmail && (await parentPortalOn(schoolId))) {
    const res = await provisionGuardian({
      schoolId, campusId, studentId: student.id, name: guardianName, email: guardianEmail, phone: guardianPhone,
    });
    if ("error" in res) {
      await guard.supabase.from("students").delete().eq("id", student.id);
      return apiError(res.error, 500);
    }
    guardianProvisioned = res.login;
  }

  // Optional first fee challan (the admit form's "Generate ... challan" checkbox).
  let challanCreated: string | null = null;
  if (body.gen_challan) {
    const month = appDate().slice(0, 7);
    const { data: fee, error: feeErr } = await guard.supabase
      .from("fee_structures")
      .select("tuition_pkr, activity_pkr, computer_pkr")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .eq("session_id", session.id)
      .eq("grade", resolvedGrade)
      .maybeSingle();
    if (feeErr) {
      return apiError(`Student admitted, but the fee challan could not be created: ${feeErr.message}`, 500);
    }
    // No fee structure: never invent a price. The student is admitted and the caller is told.
    if (!fee) {
      return apiOk({ student, guardian: guardianProvisioned, challan: null, challanSkipped: resolvedGrade }, 201);
    }
    const tuition = Number(fee.tuition_pkr ?? 0);
    const activity = Number(fee.activity_pkr ?? 0);
    const computer = Number(fee.computer_pkr ?? 0);
    const base = tuition + activity + computer;
    const discountAmount =
      concessionType === "None"
        ? 0
        : concessionUnit === "pct"
          ? Math.min(base, Math.round((tuition * concessionValue) / 100))
          : Math.min(base, Math.round(concessionValue));
    const challanNo = `CH-${month.replace("-", "")}-${admissionNo}`;
    const { error: chErr } = await guard.supabase.from("fee_challans").insert({
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      student_id: student.id,
      billing_month: month,
      due_date: voucherDueDate(appDate()),
      challan_no: challanNo,
      tuition_pkr: tuition,
      activity_pkr: activity,
      computer_pkr: computer,
      discount_type: concessionType,
      discount_reason: concessionNote || null,
      discount_amount_pkr: discountAmount,
      fine_pkr: 0,
      paid_pkr: 0,
      status: "Unpaid",
    });
    if (chErr) {
      return apiError(`Student admitted, but the fee challan could not be created: ${chErr.message}`, 500);
    }
    challanCreated = challanNo;
  }

  return apiOk({ student, guardian: guardianProvisioned, challan: challanCreated }, 201);
}

/** Correct an admitted student. A changed guardian e-mail moves the parent login with it; a missing key leaves it. */
export async function PATCH(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], allowMockRead: false, requireWritable: true });
  if (!guard.ok) return guard.response;
  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  if (!(await schoolModuleOn(guard.supabase, schoolId, "students"))) return apiError("Students And Admissions is turned off for this school.", 403);

  const body = await parseJsonBody<AdmitStudentPayload & { id?: string }>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);
  if (!isUuid(body.id)) return apiError("Student not found in your campus.", 404);
  const details = studentDetails(body);
  if (typeof details === "string") return apiError(details, 400);
  const fullName = asTrimmedString(body.full_name).replace(/\s+/g, " ");
  const className = asTrimmedString(body.class_name);
  const guardianName = asTrimmedString(body.guardian_name);
  if (!fullName || !className || !guardianName) return apiError("full_name, class_name, and guardian_name are required.", 400);
  if (fullName.length > 120 || guardianName.length > 120) return apiError(NAME_ERROR, 400);
  const concessionType = body.concession_type ?? "None";
  const concessionUnit = body.concession_unit === "pkr" ? "pkr" : "pct";
  const concessionValue = concessionType === "None" ? 0 : Number(body.concession_value ?? 0);
  const concessionNote = asTrimmedString(body.concession_note);
  if (!ALLOWED_CONCESSIONS.has(concessionType)) return apiError("Invalid concession_type.", 400);
  if (!Number.isFinite(concessionValue) || concessionValue < 0 || (concessionUnit === "pct" && concessionValue > 100)) return apiError("Invalid concession value.", 400);
  if ((concessionType === "Reference" || concessionType === "Custom") && !concessionNote) return apiError("concession_note is required for Reference and Custom concessions.", 400);

  const { data: current, error: curErr } = await guard.supabase.from("students").select("id, class_name, concession_type, concession_unit, concession_value, guardian_email, guardian_phone").eq("id", body.id!).eq("school_id", schoolId).eq("campus_id", campusId).eq("is_active", true).maybeSingle();
  if (curErr) return apiError("Could not load the student.", 500);
  if (!current) return apiError("Student not found in your campus.", 404);
  // A number stored before this check stays editable until someone changes it.
  const newPhone = asTrimmedString(body.guardian_phone);
  if (newPhone && newPhone !== (current.guardian_phone ?? "") && !isValidPhone(newPhone)) return apiError(PHONE_ERROR, 400);

  // A changed concession obeys the same campus caps as an admission; an untouched one is kept as it was granted.
  if (concessionType !== current.concession_type || concessionUnit !== current.concession_unit || concessionValue !== Number(current.concession_value)) {
    const { data: ses } = await guard.supabase.from("academic_sessions").select("id").eq("school_id", schoolId).eq("is_default", true).limit(1).maybeSingle();
    if (!ses) return apiError("Active academic session not found.", 400);
    const capError = await concessionCapError(guard.supabase, { schoolId, campusId, sessionId: ses.id, grade: className.slice(0, className.lastIndexOf("-")) || className, type: concessionType, unit: concessionUnit, value: concessionValue });
    if (capError) return apiError(capError, 400);
  }

  const move: Record<string, unknown> = {};
  if (className !== current.class_name) {
    const { data: session } = await guard.supabase.from("academic_sessions").select("id").eq("school_id", schoolId).eq("is_default", true).limit(1).maybeSingle();
    if (!session) return apiError("Active academic session not found.", 400);
    const { data: sections } = await guard.supabase.from("classes_sections").select("id, grade, section").eq("campus_id", campusId).eq("session_id", session.id);
    const target = (sections ?? []).find((c) => `${c.grade}-${c.section}` === className);
    if (!target) return apiError(`${className} is not a section of this campus.`, 400);
    const seats = await freeSeats(guard.supabase, campusId, session.id, [className]);
    const rolls = await nextRollNumbers(guard.supabase, campusId, [className]);
    if (!seats || !rolls) return apiError("Could not move the student. Please try again.", 500);
    if (seats.get(className) === 0) return apiError(`${className} is full. Raise its capacity or choose another section.`, 409);
    Object.assign(move, { class_name: className, class_id: target.id, roll_no: rolls(className) });
  }

  // Last check before the write, so a refused class move or concession never touches the login.
  const oldEmail = (current.guardian_email ?? "").trim().toLowerCase();
  const newEmail = typeof body.guardian_email === "string" ? body.guardian_email.trim().toLowerCase() : oldEmail;
  let change: GuardianEmailChange | null = null;
  if (newEmail !== oldEmail) {
    if (newEmail && !isValidEmail(newEmail)) return apiError("guardian_email is not a valid email address.", 400);
    const res = await changeGuardianEmail({ schoolId, studentId: current.id, oldEmail, newEmail });
    if ("error" in res) return apiError(res.error, res.status);
    change = res;
  }

  const { data: student, error } = await guard.supabase
    .from("students")
    .update({
      ...(change ? { guardian_email: newEmail || null } : {}),
      ...details,
      // An emptied optional field is cleared, not kept.
      gender: details.gender ?? null,
      date_of_birth: details.date_of_birth ?? null,
      address: details.address ?? null,
      ...move,
      full_name: fullName,
      guardian_name: guardianName,
      guardian_phone: asTrimmedString(body.guardian_phone).slice(0, 40),
      concession_type: concessionType,
      concession_value: concessionValue,
      concession_unit: concessionUnit,
      concession_note: concessionNote || null,
      ...(body.admitted_on && isValidIsoDate(body.admitted_on) ? { admitted_on: body.admitted_on } : {}),
    })
    .eq("id", current.id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .select()
    .single();
  if (error || !student) {
    await change?.undo();
    return apiError("Could not save the student.", 500);
  }

  let guardian: GuardianLogin | null = null;
  if (change?.needsLogin && (await parentPortalOn(schoolId))) {
    const res = await provisionGuardian({
      schoolId, campusId, studentId: current.id, name: student.guardian_name, email: newEmail, phone: student.guardian_phone ?? "",
    });
    if ("error" in res) {
      await guard.supabase.from("students").update({ guardian_email: current.guardian_email }).eq("id", current.id);
      return apiError(res.error, 500);
    }
    guardian = res.login;
  }
  return apiOk({ student, guardian });
}
