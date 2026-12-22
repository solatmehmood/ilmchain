import { TEACHER_STUDENT_COLUMNS, runningSession } from "@/lib/supabase/teacherScope";
import { appDate } from "@/lib/config/demoDate";
import { schoolModuleOn } from "@/lib/supabase/schoolFeatures";
import { nextRollNumbers, studentDetails } from "@/lib/supabase/studentFields";
import {
  apiError,
  asTrimmedString,
  apiOk,
  generateTempPassword,
  isValidEmail,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
  fetchAllRows,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendEmailAndLog } from "@/lib/services/notifyEmail";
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
  const concessionType = body.concession_type ?? "None";
  const concessionUnit = body.concession_unit === "pkr" ? "pkr" : "pct";
  const concessionValue = concessionType === "None" ? 0 : Number(body.concession_value ?? 0);
  const concessionNote = asTrimmedString(body.concession_note);
  const photoUrl = asTrimmedString(body.photo_url) || null;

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
  }

  // Enforce campus discount_rules caps for both pct and pkr units
  const { data: rules } = await guard.supabase
    .from("discount_rules")
    .select("reference_max_pct, custom_max_pct")
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .maybeSingle();

  if (rules && (concessionType === "Reference" || concessionType === "Custom")) {
    const maxPct =
      concessionType === "Reference"
        ? Number(rules.reference_max_pct)
        : Number(rules.custom_max_pct);

    if (concessionUnit === "pct" && concessionValue > maxPct) {
      return apiError(
        `${concessionType} discount (${concessionValue}%) exceeds campus cap (${maxPct}%).`,
        400
      );
    }
    if (concessionUnit === "pkr") {
      const { data: feeRow } = await guard.supabase
        .from("fee_structures")
        .select("tuition_pkr")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId)
        .eq("session_id", session.id)
        .eq("grade", resolvedGrade)
        .maybeSingle();
      if (!feeRow) {
        return apiError(`Set the fee structure for ${resolvedGrade} before giving a fixed PKR discount.`, 400);
      }
      const baseTuition = Number(feeRow.tuition_pkr);
      const maxPKR = Math.round((baseTuition * maxPct) / 100);
      if (concessionValue > maxPKR) {
        return apiError(
          `${concessionType} discount (PKR ${concessionValue}) exceeds campus cap (PKR ${maxPKR} / ${maxPct}%).`,
          400
        );
      }
    }
  }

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
      full_name: fullName.slice(0, 120),
      photo_url: photoUrl,
      guardian_name: guardianName.slice(0, 120),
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
    return apiError(stuErr?.message ?? "Failed to admit student.", 400);
  }

  // Optional Guardian Account Provisioning with Sibling Deduplication
  let guardianProvisioned: {
    guardianId: string;
    reusedExisting: boolean;
    email: string;
    tempPassword?: string;
    emailStatus?: Awaited<ReturnType<typeof sendEmailAndLog>> | null;
  } | null = null;

  if (guardianEmail) {
    const adminClient = createSupabaseAdminClient();
    const { data: existingParent } = await adminClient
      .from("profiles")
      .select("id")
      .eq("school_id", schoolId)
      .eq("email", guardianEmail)
      .eq("role", "parent")
      .maybeSingle();

    let parentId = existingParent?.id ?? null;
    let createdNewAuthUser = false;
    let generatedTempPassword: string | undefined;

    if (!parentId) {
      const tempPassword = generateTempPassword();
      generatedTempPassword = tempPassword;
      const { data: authUser, error: authErr } =
        await adminClient.auth.admin.createUser({
          email: guardianEmail,
          password: tempPassword,
          email_confirm: true,
          user_metadata: { full_name: guardianName, role: "parent" },
        });

      if (authErr || !authUser.user) {
        await guard.supabase.from("students").delete().eq("id", student.id);
        return apiError(
          `Guardian account creation failed: ${authErr?.message ?? "unknown"}`,
          500
        );
      }

      parentId = authUser.user.id;
      createdNewAuthUser = true;

      const { error: profErr } = await adminClient.from("profiles").insert({
        id: parentId,
        school_id: schoolId,
        campus_id: campusId,
        role: "parent",
        full_name: guardianName.slice(0, 120),
        email: guardianEmail,
        phone: guardianPhone.slice(0, 40),
        title: "Parent / Guardian",
        must_change_password: true,
        is_active: true,
      });

      if (profErr) {
        await adminClient.auth.admin.deleteUser(parentId);
        await guard.supabase.from("students").delete().eq("id", student.id);
        return apiError(`Guardian profile creation failed: ${profErr.message}`, 500);
      }
    }

    const { error: linkErr } = await adminClient
      .from("parent_students")
      .insert({
        parent_id: parentId,
        student_id: student.id,
        school_id: schoolId,
      });

    if (linkErr) {
      if (createdNewAuthUser) {
        await adminClient.from("profiles").delete().eq("id", parentId);
        await adminClient.auth.admin.deleteUser(parentId);
      }
      await guard.supabase.from("students").delete().eq("id", student.id);
      return apiError(`Failed to link guardian to student: ${linkErr.message}`, 500);
    }

    let emailStatus: Awaited<ReturnType<typeof sendEmailAndLog>> | null = null;
    if (createdNewAuthUser && generatedTempPassword) {
      const { data: schoolRow } = await adminClient
        .from("schools")
        .select("name, slug")
        .eq("id", schoolId)
        .single();
      const loginUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://ilmchain.com"}/${schoolRow?.slug ?? ""}/login`;
      emailStatus = await sendEmailAndLog({
        to: guardianEmail,
        eventType: "credentials",
        schoolId,
        campusId,
        schoolName: schoolRow?.name ?? "Ilmchain School",
        payload: {
          recipientName: guardianName,
          roleLabel: "Parent / Guardian",
          loginUrl,
          email: guardianEmail,
          tempPassword: generatedTempPassword,
        },
      });
    }

    guardianProvisioned = {
      guardianId: parentId,
      reusedExisting: !createdNewAuthUser,
      email: guardianEmail,
      ...(createdNewAuthUser && generatedTempPassword
        ? { tempPassword: generatedTempPassword, emailStatus }
        : {}),
    };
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
          ? Math.min(base, Math.round((base * concessionValue) / 100))
          : Math.min(base, Math.round(concessionValue));
    const challanNo = `CH-${month.replace("-", "")}-${admissionNo}`;
    const { error: chErr } = await guard.supabase.from("fee_challans").insert({
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      student_id: student.id,
      billing_month: month,
      due_date: `${month}-10` < appDate() ? appDate() : `${month}-10`,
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
