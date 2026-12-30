import { currentSessionId } from "@/lib/supabase/currentSession";
import {
  apiError,
  apiOk,
  asTrimmedString,
  generateTempPassword,
  isValidEmail,
  parseJsonBody,
  requireApiAuth,
  isUuid,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendEmailAndLog } from "@/lib/services/notifyEmail";
import { UUID_RE } from "@/lib/supabase/schoolExtras";
import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";

const ASSIGNABLE_STAFF_ROLES = new Set(["admin", "accountant", "teacher"]);

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group", "admin"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const campusId = url.searchParams.get("campusId");
  const roleFilter = url.searchParams.get("role");
  if (campusId && guard.mode !== "mock" && !isUuid(campusId)) return apiError("Invalid id.", 400);

  if (guard.mode === "mock") {
    let mockStaff = [
      {
        id: "st-1",
        full_name: "Dr. Nadia Karim",
        email: "admin.c1@beacons.edu",
        role: "admin",
        campus_id: "cmp-1",
        is_active: true,
      },
      {
        id: "st-2",
        full_name: "Tariq Mehmood",
        email: "accounts.c1@beacons.edu",
        role: "accountant",
        campus_id: "cmp-1",
        is_active: true,
      },
      {
        id: "st-3",
        full_name: "Ms. Sarah Ahmed",
        email: "sarah.ahmed@beacons.edu",
        role: "teacher",
        campus_id: "cmp-1",
        is_active: true,
      },
    ];
    if (campusId) mockStaff = mockStaff.filter((s) => s.campus_id === campusId);
    if (roleFilter) mockStaff = mockStaff.filter((s) => s.role === roleFilter);
    return apiOk({ mode: "mock", staff: mockStaff });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  let query = guard.supabase
    .from("profiles")
    .select("id, school_id, campus_id, role, full_name, email, phone, title, assignment, avatar_url, is_active, on_leave, created_at")
    .eq("school_id", schoolId)
    .in("role", ["group", "admin", "accountant", "teacher"])
    .order("created_at", { ascending: false });

  if (campusId) query = query.eq("campus_id", campusId);
  if (roleFilter && ["group", "admin", "accountant", "teacher"].includes(roleFilter)) {
    query = query.eq("role", roleFilter);
  }

  // A School Admin only sees staff on their own campus.
  if (guard.profile.role === "admin") {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }

  const { data, error } = await query;
  if (error) return apiError(error.message, 500);

  // The classes each person is class teacher of, this session: what School Admin > Staff shows as Assignment.
  const sessionId = (await currentSessionId(guard.supabase, schoolId)) ?? "00000000-0000-0000-0000-000000000000";
  const { data: classes, error: classError } = await guard.supabase
    .from("classes_sections")
    .select("grade, section, teacher_id")
    .eq("school_id", schoolId).eq("session_id", sessionId).not("teacher_id", "is", null)
    .order("grade").order("section");
  if (classError) return apiError(classError.message, 500);
  const staff = (data ?? []).map((s) => ({ ...s, classes: (classes ?? []).filter((c) => c.teacher_id === s.id).map((c) => `${c.grade}-${c.section}`).join(", ") }));
  return apiOk({ mode: "supabase", staff });
}

interface CreateStaffPayload {
  full_name?: string;
  email?: string;
  phone?: string;
  role?: "admin" | "accountant" | "teacher";
  campus_id?: string;
  title?: string;
  assignment?: string;
  /** Email the credentials (default true). */
  notify?: boolean;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<CreateStaffPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const fullName = asTrimmedString(body.full_name);
  const email = asTrimmedString(body.email).toLowerCase();
  const phone = asTrimmedString(body.phone);
  const role = body.role ?? "teacher";
  const campusId = guard.profile.role === "admin" ? (guard.profile.campus_id ?? "") : asTrimmedString(body.campus_id);
  if (phone && !isValidPhone(phone)) return apiError(PHONE_ERROR, 400);
  if (campusId && !UUID_RE.test(campusId)) return apiError("campus_id is not valid.", 400);

  if (!fullName || !isValidEmail(email)) {
    return apiError("Full name and a valid email address are required.", 400);
  }
  if (!ASSIGNABLE_STAFF_ROLES.has(role)) {
    return apiError("Role must be admin, accountant, or teacher.", 400);
  }
  if (!campusId) {
    return apiError("campus_id is required for campus staff.", 400);
  }

  // Verify campus belongs to caller's school
  const { data: campus, error: cmpErr } = await guard.supabase
    .from("campuses")
    .select("id")
    .eq("id", campusId)
    .eq("school_id", schoolId)
    .single();

  if (cmpErr || !campus) {
    return apiError("Selected campus does not belong to your school.", 403);
  }

  const tempPassword = generateTempPassword();
  const adminClient = createSupabaseAdminClient();
  const { data: authUser, error: authErr } = await adminClient.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: { full_name: fullName, role },
  });

  if (authErr || !authUser.user) {
    return apiError(authErr?.message ?? "Failed to create staff auth account.", 400);
  }

  const defaultTitle =
    role === "admin"
      ? "School Admin"
      : role === "accountant"
      ? "Campus Accountant"
      : "Teacher";

  const { data: createdProfile, error: profErr } = await adminClient
    .from("profiles")
    .insert({
      id: authUser.user.id,
      school_id: schoolId,
      campus_id: campusId,
      role,
      full_name: fullName,
      email,
      phone,
      title: asTrimmedString(body.title) || defaultTitle,
      assignment: asTrimmedString(body.assignment).slice(0, 120),
      must_change_password: false,
      is_active: true,
    })
    .select("id, school_id, campus_id, role, full_name, email, phone, title, assignment, is_active")
    .single();

  if (profErr) {
    await adminClient.auth.admin.deleteUser(authUser.user.id);
    return apiError(profErr.message, 500);
  }

  // Email the credentials (best effort) and report the real delivery status; the password is also
  // returned once as the fallback.
  const adminForSchool = createSupabaseAdminClient();
  const { data: schoolRow } = await adminForSchool.from("schools").select("name, slug").eq("id", schoolId).single();
  const loginUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://ilmchain.com"}/${schoolRow?.slug ?? ""}/login`;
  const emailStatus =
    body.notify === false
      ? null
      : await sendEmailAndLog({
          to: email,
          eventType: "credentials",
          schoolId,
          campusId,
          schoolName: schoolRow?.name ?? "Ilmchain School",
          payload: { recipientName: fullName, roleLabel: defaultTitle, loginUrl, email, tempPassword },
        });

  return apiOk(
    {
      staff: createdProfile,
      onboarding: {
        email,
        tempPassword,
        mustChangePassword: false,
        emailStatus,
      },
    },
    201
  );
}

interface UpdateStaffPayload {
  id?: string;
  role?: "admin" | "accountant" | "teacher";
  campus_id?: string;
  is_active?: boolean;
  on_leave?: boolean;
  title?: string;
  full_name?: string;
  phone?: string;
  assignment?: string;
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<UpdateStaffPayload>(request);
  if (!body?.id) return apiError("Staff profile id is required.", 400);
  if (typeof body.id !== "string" || !UUID_RE.test(body.id)) return apiError("Staff profile id is not valid.", 400);

  if (body.id === guard.profile.id) {
    return apiError("Self-role immutability: you cannot modify your own role or status here.", 403);
  }

  const patch: Record<string, unknown> = {};
  if (body.role !== undefined) {
    if (!ASSIGNABLE_STAFF_ROLES.has(body.role)) {
      return apiError("Role must be admin, accountant, or teacher.", 400);
    }
    patch.role = body.role;
  }
  if (body.campus_id !== undefined) {
    // A School Admin cannot move staff out of their campus.
    if (guard.profile.role === "admin" && body.campus_id !== guard.profile.campus_id) {
      return apiError("School Admin can only manage staff on their own campus.", 403);
    }
    const { data: campus } = await guard.supabase
      .from("campuses")
      .select("id")
      .eq("id", body.campus_id)
      .eq("school_id", schoolId)
      .single();
    if (!campus) return apiError("Target campus does not belong to your school.", 403);
    patch.campus_id = body.campus_id;
  }
  if (typeof body.is_active === "boolean") {
    patch.is_active = body.is_active;
  }
  if (typeof body.title === "string" && body.title.trim()) {
    patch.title = body.title.trim().slice(0, 80);
  }

  if (typeof body.full_name === "string" && body.full_name.trim()) patch.full_name = body.full_name.trim().slice(0, 120);
  if (typeof body.phone === "string") {
    if (body.phone.trim() && !isValidPhone(body.phone.trim())) return apiError(PHONE_ERROR, 400);
    patch.phone = body.phone.trim().slice(0, 40);
  }
  if (typeof body.on_leave === "boolean") patch.on_leave = body.on_leave;
  if (typeof body.assignment === "string") patch.assignment = body.assignment.trim().slice(0, 120);

  if (Object.keys(patch).length === 0) {
    return apiError("No valid fields provided to update.", 400);
  }

  // A teacher's classes belong to their campus: moving them would leave the timetable pointing across campuses.
  if (patch.campus_id !== undefined) {
    const db = createSupabaseAdminClient();
    const { data: current } = await db.from("profiles").select("campus_id").eq("id", body.id).eq("school_id", schoolId).maybeSingle();
    if (current && current.campus_id !== patch.campus_id) {
      const [subjects, classes] = await Promise.all([
        db.from("class_subjects").select("id", { count: "exact", head: true }).eq("teacher_id", body.id),
        db.from("classes_sections").select("id", { count: "exact", head: true }).eq("teacher_id", body.id),
      ]);
      if ((subjects.count ?? 0) + (classes.count ?? 0) > 0) {
        return apiError("Remove this teacher's classes and subjects first, then move them to another campus.", 409);
      }
    }
  }

  // Enforce Last-Active-Admin Lock server-side when demoting or deactivating an active School Admin
  if ((patch.role !== undefined && patch.role !== "admin") || patch.is_active === false) {
    const adminCheck = createSupabaseAdminClient();
    const { data: targetRow } = await adminCheck
      .from("profiles")
      .select("id, role, is_active, campus_id")
      .eq("id", body.id)
      .eq("school_id", schoolId)
      .maybeSingle();
    if (targetRow?.role === "admin" && targetRow.is_active && targetRow.campus_id) {
      const { count } = await adminCheck
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("school_id", schoolId)
        .eq("campus_id", targetRow.campus_id)
        .eq("role", "admin")
        .eq("is_active", true);
      if ((count ?? 0) <= 1) {
        return apiError(
          "Last-active-admin lock: campus must keep at least one active School Admin.",
          409
        );
      }
    }
  }

  let upd = guard.supabase
    .from("profiles")
    .update(patch)
    .eq("id", body.id)
    .eq("school_id", schoolId)
    .in("role", ["admin", "accountant", "teacher"]);
  if (guard.profile.role === "admin") upd = upd.eq("campus_id", guard.profile.campus_id ?? "");
  const { data, error } = await upd
    .select("id, school_id, campus_id, role, full_name, email, phone, title, assignment, is_active")
    .single();

  if (error) {
    if (error.code === "PGRST116") {
      return apiError(
        "Target staff member not found or cannot be modified (only campus admin, accountant, and teacher profiles are editable).",
        403
      );
    }
    return apiError(error.message, 400);
  }
  return apiOk({ staff: data });
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group", "admin"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return apiError("Staff profile id is required.", 400);
  if (!UUID_RE.test(id)) return apiError("Staff profile id is not valid.", 400);
  if (id === guard.profile.id) return apiError("You cannot remove your own account.", 403);

  const adminClient = createSupabaseAdminClient();
  const { data: target } = await adminClient
    .from("profiles")
    .select("id, role, is_active, campus_id")
    .eq("id", id)
    .eq("school_id", schoolId)
    .in("role", ["admin", "accountant", "teacher"])
    .maybeSingle();
  if (!target) return apiError("Staff member not found or cannot be removed.", 404);
  if (guard.profile.role === "admin" && target.campus_id !== guard.profile.campus_id) {
    return apiError("School Admin can only remove staff on their own campus.", 403);
  }
  if (target.role === "admin" && target.is_active && target.campus_id) {
    const { count } = await adminClient
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("school_id", schoolId)
      .eq("campus_id", target.campus_id)
      .eq("role", "admin")
      .eq("is_active", true);
    if ((count ?? 0) <= 1) {
      return apiError(
        "Last-active-admin lock: campus must keep at least one active School Admin.",
        409
      );
    }
  }

  const { error: profErr } = await adminClient.from("profiles").delete().eq("id", id);
  if (profErr) return apiError(profErr.message, 500);
  await adminClient.auth.admin.deleteUser(id);
  return apiOk({ removed: id });
}
