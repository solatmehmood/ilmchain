import {
  apiError,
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

  const grade = body.grade?.trim() ?? "";
  const section = body.section?.trim().toUpperCase() ?? "";
  const room = body.room?.trim() ?? "";
  const capacity = Number(body.capacity ?? 32);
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

  const { data: feeRow, error: feeErr } = await guard.supabase
    .from("fee_structures")
    .upsert(
      {
        school_id: schoolId,
        campus_id: campusId,
        session_id: session.id,
        grade: createdClass.grade,
        tuition_pkr: Math.round(tuition),
        activity_pkr: Math.round(activity),
        computer_pkr: Math.round(computer),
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

  return apiOk({ classSection: createdClass, feeStructure: feeRow }, 201);
}

interface UpdateClassFeePayload {
  class_id?: string;
  tuition_pkr?: number;
  activity_pkr?: number;
  computer_pkr?: number;
  room?: string;
  capacity?: number;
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
    (body.room !== undefined || body.capacity !== undefined) &&
    guard.profile.role !== "admin"
  ) {
    return apiError("Only School Admin can modify class room or capacity.", 403);
  }

  if (
    guard.profile.role === "admin" &&
    (body.room !== undefined || body.capacity !== undefined)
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
      if (!Number.isFinite(val) || val < 0) {
        return apiError(`${key} must be a non-negative number.`, 400);
      }
      feePatch[key] = Math.round(val);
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
