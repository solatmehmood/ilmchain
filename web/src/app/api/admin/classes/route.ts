import { currentSessionId } from "@/lib/supabase/currentSession";
import { UUID_RE } from "@/lib/supabase/schoolExtras";
import {
  apiError,
  asTrimmedString,
  apiOk,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";

const MOCK_CLASSES = [
  {
    id: "cls-1",
    grade: "Class One",
    section: "A",
    room: "R-101",
    capacity: 32,
    tuition_pkr: 14000,
    activity_pkr: 1000,
    computer_pkr: 500,
  },
  {
    id: "cls-2",
    grade: "Class Two",
    section: "A",
    room: "R-102",
    capacity: 32,
    tuition_pkr: 15000,
    activity_pkr: 1000,
    computer_pkr: 500,
  },
];

/** A single monthly fee line above this is a typing error (PKR 1,000,000 a month). */
const MAX_MONTHLY_FEE_LINE_PKR = 1_000_000;

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin", "accountant", "teacher", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") {
    return apiOk({ mode: "mock", classes: MOCK_CLASSES });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const url = new URL(request.url);
  const campusFilter = url.searchParams.get("campusId");

  let clsQuery = guard.supabase
    .from("classes_sections")
    .select("id, school_id, campus_id, session_id, grade, section, room, capacity, teacher_id, teacher:profiles!teacher_id(full_name)")
    .eq("school_id", schoolId)
    .order("grade", { ascending: true });

  let feeQuery = guard.supabase
    .from("fee_structures")
    .select("id, campus_id, session_id, grade, tuition_pkr, activity_pkr, computer_pkr")
    .eq("school_id", schoolId);

  if (guard.profile.role === "group") {
    if (campusFilter) {
      clsQuery = clsQuery.eq("campus_id", campusFilter);
      feeQuery = feeQuery.eq("campus_id", campusFilter);
    }
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    clsQuery = clsQuery.eq("campus_id", guard.profile.campus_id);
    feeQuery = feeQuery.eq("campus_id", guard.profile.campus_id);
  }

  const sessionId = await currentSessionId(guard.supabase, schoolId);
  if (sessionId) clsQuery = clsQuery.eq("session_id", sessionId);

  const [clsRes, feeRes] = await Promise.all([clsQuery, feeQuery]);
  if (clsRes.error) return apiError(clsRes.error.message, 500);
  if (feeRes.error) return apiError(feeRes.error.message, 500);

  const feeByKey = new Map(
    (feeRes.data ?? []).map((f) => [`${f.campus_id}:${f.session_id}:${f.grade}`, f])
  );

  const enriched = (clsRes.data ?? []).map((c) => {
    const fs = feeByKey.get(`${c.campus_id}:${c.session_id}:${c.grade}`);
    const { teacher, ...rest } = c as unknown as Record<string, unknown> & { teacher?: { full_name: string } | { full_name: string }[] | null };
    const teacherName = Array.isArray(teacher) ? teacher[0]?.full_name : teacher?.full_name;
    if (guard.profile.role === "teacher") return rest;
    return {
      ...rest,
      teacher_name: teacherName ?? "",
      tuition_pkr: fs?.tuition_pkr ?? 0,
      activity_pkr: fs?.activity_pkr ?? 0,
      computer_pkr: fs?.computer_pkr ?? 0,
    };
  });

  return apiOk({ mode: "supabase", classes: enriched });
}

interface CreateClassPayload {
  grade?: string;
  section?: string;
  room?: string;
  capacity?: number;
  teacher_id?: string | null;
  tuition_pkr?: number;
  activity_pkr?: number;
  computer_pkr?: number;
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

  const body = await parseJsonBody<CreateClassPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const grade = asTrimmedString(body.grade);
  const section = asTrimmedString(body.section).toUpperCase();
  const room = asTrimmedString(body.room);
  const capacity = Number(body.capacity ?? 32);
  const hasExplicitFee =
    body.tuition_pkr !== undefined ||
    body.activity_pkr !== undefined ||
    body.computer_pkr !== undefined;
  const tuition = Number(body.tuition_pkr ?? 14000);
  const activity = Number(body.activity_pkr ?? 1000);
  const computer = Number(body.computer_pkr ?? 500);

  if (!grade || !section) {
    return apiError("grade and section are required.", 400);
  }
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 200) {
    return apiError("capacity must be an integer between 1 and 200.", 400);
  }
  if (
    !Number.isFinite(tuition) ||
    !Number.isFinite(activity) ||
    !Number.isFinite(computer) ||
    tuition < 0 ||
    activity < 0 ||
    computer < 0
  ) {
    return apiError("Fee amounts must be non-negative numbers.", 400);
  }
  if (![tuition, activity, computer].every((n) => Number.isInteger(n) && n <= MAX_MONTHLY_FEE_LINE_PKR)) {
    return apiError(`Fee amounts must be whole rupees, at most ${MAX_MONTHLY_FEE_LINE_PKR.toLocaleString("en-US")} per month.`, 400);
  }

  const { data: session, error: sessErr } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .limit(1)
    .single();

  if (sessErr || !session) {
    return apiError("Active academic session not found for this school.", 400);
  }

  let verifiedTeacherId: string | null = null;
  if (typeof body.teacher_id === "string" && body.teacher_id.trim()) {
    const { data: teacherRow } = await guard.supabase
      .from("profiles")
      .select("id")
      .eq("id", body.teacher_id.trim())
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .eq("role", "teacher")
      .maybeSingle();
    if (!teacherRow) {
      return apiError("Selected teacher does not belong to your campus.", 403);
    }
    verifiedTeacherId = teacherRow.id;
  }

  const { data: createdClass, error: clsErr } = await guard.supabase
    .from("classes_sections")
    .insert({
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      grade: grade.slice(0, 40),
      section: section.slice(0, 10),
      room: room.slice(0, 40),
      capacity,
      teacher_id: verifiedTeacherId,
    })
    .select()
    .single();

  if (clsErr || !createdClass) {
    const status = clsErr?.code === "23505" ? 409 : 500;
    return apiError(
      status === 409
        ? `${grade}-${section} already exists in this session.`
        : clsErr?.message ?? "Failed to create class.",
      status
    );
  }

  // Only create/update the grade-level fee structure if none exists yet or fees were explicitly supplied,
  // preserving existing activity/computer heads when adding another section of an existing grade.
  const { data: existingFee } = await guard.supabase
    .from("fee_structures")
    .select("*")
    .eq("campus_id", campusId)
    .eq("session_id", session.id)
    .eq("grade", createdClass.grade)
    .maybeSingle();

  let feeRow = existingFee;
  if (!existingFee || hasExplicitFee) {
    const nextActivity =
      body.activity_pkr !== undefined
        ? Math.round(activity)
        : existingFee
          ? Number(existingFee.activity_pkr)
          : Math.round(activity);
    const nextComputer =
      body.computer_pkr !== undefined
        ? Math.round(computer)
        : existingFee
          ? Number(existingFee.computer_pkr)
          : Math.round(computer);
    const nextTuition =
      body.tuition_pkr !== undefined
        ? Math.round(tuition)
        : existingFee
          ? Number(existingFee.tuition_pkr)
          : Math.round(tuition);
    const { data: upsertedFee, error: feeErr } = await guard.supabase
      .from("fee_structures")
      .upsert(
        {
          school_id: schoolId,
          campus_id: campusId,
          session_id: session.id,
          grade: createdClass.grade,
          tuition_pkr: nextTuition,
          activity_pkr: nextActivity,
          computer_pkr: nextComputer,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "campus_id,session_id,grade" }
      )
      .select()
      .single();

    if (feeErr) {
      await guard.supabase.from("classes_sections").delete().eq("id", createdClass.id);
      return apiError(`Class fee structure creation failed: ${feeErr.message}`, 500);
    }
    feeRow = upsertedFee;
  }

  return apiOk({ classSection: createdClass, feeStructure: feeRow }, 201);
}

interface UpdateClassFeePayload {
  class_id?: string;
  tuition_pkr?: number;
  activity_pkr?: number;
  computer_pkr?: number;
  room?: string;
  capacity?: number;
  teacher_id?: string | null;
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin", "accountant"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<UpdateClassFeePayload>(request);
  if (!body?.class_id) return apiError("class_id is required.", 400);

  // Verify class belongs to caller's school & campus
  const { data: targetClass, error: clsErr } = await guard.supabase
    .from("classes_sections")
    .select("id, session_id, grade")
    .eq("id", body.class_id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .single();

  if (clsErr || !targetClass) {
    return apiError("Class not found in your campus.", 404);
  }

  if (
    (body.room !== undefined || body.capacity !== undefined || body.teacher_id !== undefined) &&
    guard.profile.role !== "admin"
  ) {
    return apiError("Only School Admin can modify class room, capacity, or teacher.", 403);
  }

  if (
    guard.profile.role === "admin" &&
    (body.room !== undefined || body.capacity !== undefined || body.teacher_id !== undefined)
  ) {
    const classPatch: Record<string, unknown> = {};
    if (typeof body.room === "string") classPatch.room = body.room.trim().slice(0, 40);
    if (body.capacity !== undefined) {
      const cap = Number(body.capacity);
      if (!Number.isInteger(cap) || cap < 1 || cap > 200) {
        return apiError("capacity must be an integer between 1 and 200.", 400);
      }
      classPatch.capacity = cap;
    }
    if (body.teacher_id !== undefined) {
      if (body.teacher_id === null || body.teacher_id === "") {
        classPatch.teacher_id = null;
      } else if (typeof body.teacher_id === "string") {
        const { data: teacherRow } = await guard.supabase
          .from("profiles")
          .select("id")
          .eq("id", body.teacher_id.trim())
          .eq("school_id", schoolId)
          .eq("campus_id", campusId)
          .eq("role", "teacher")
          .maybeSingle();
        if (!teacherRow) {
          return apiError("Selected teacher does not belong to your campus.", 403);
        }
        classPatch.teacher_id = teacherRow.id;
      }
    }
    const { error: upClsErr } = await guard.supabase
      .from("classes_sections")
      .update(classPatch)
      .eq("id", targetClass.id)
      .eq("school_id", schoolId)
      .eq("campus_id", campusId);
    if (upClsErr) return apiError(upClsErr.message, 500);
  }

  const feePatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  let hasFeeUpdate = false;
  for (const key of ["tuition_pkr", "activity_pkr", "computer_pkr"] as const) {
    if (body[key] !== undefined) {
      const val = Number(body[key]);
      if (!Number.isInteger(val) || val < 0 || val > MAX_MONTHLY_FEE_LINE_PKR) {
        return apiError(`Fee amounts must be whole rupees between 0 and ${MAX_MONTHLY_FEE_LINE_PKR.toLocaleString("en-US")}.`, 400);
      }
      feePatch[key] = val;
      hasFeeUpdate = true;
    }
  }

  if (hasFeeUpdate) {
    const { data: fee, error: feeErr } = await guard.supabase
      .from("fee_structures")
      .upsert(
        {
          school_id: schoolId,
          campus_id: campusId,
          session_id: targetClass.session_id,
          grade: targetClass.grade,
          ...feePatch,
        },
        { onConflict: "campus_id,session_id,grade" }
      )
      .select()
      .single();

    if (feeErr) return apiError(feeErr.message, 500);
    return apiOk({ feeStructure: fee });
  }

  return apiOk({ updated: true });
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return apiError("class_id (id) is required.", 400);
  if (!UUID_RE.test(id)) return apiError("Class section not found in your campus.", 404);

  const { data: target, error: fetchErr } = await guard.supabase
    .from("classes_sections")
    .select("id, grade, section")
    .eq("id", id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .maybeSingle();

  if (fetchErr) return apiError(fetchErr.message, 500);
  if (!target) return apiError("Class section not found in your campus.", 404);

  // Students point at a section by its label: deleting it would strand them and block promotion.
  const { count: enrolled, error: countErr } = await guard.supabase
    .from("students")
    .select("id", { count: "exact", head: true })
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .eq("class_name", `${target.grade}-${target.section}`)
    .eq("is_active", true);
  if (countErr) return apiError("Could not check the students of this section.", 500);
  if (enrolled) return apiError(`Move its ${enrolled} student${enrolled === 1 ? "" : "s"} to another section before deleting it.`, 409);

  const { data: deletedRow, error: delErr } = await guard.supabase
    .from("classes_sections")
    .delete()
    .eq("id", target.id)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .select("id")
    .maybeSingle();

  if (delErr) return apiError(delErr.message, 500);
  if (!deletedRow) return apiError("Class section could not be deleted.", 403);
  return apiOk({ deleted: deletedRow.id });
}
