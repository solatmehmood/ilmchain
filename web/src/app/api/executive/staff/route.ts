import {
  apiError,
  apiOk,
  generateTempPassword,
  isValidEmail,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const ASSIGNABLE_STAFF_ROLES = new Set(["admin", "accountant", "teacher"]);

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  const url = new URL(request.url);
  const campusId = url.searchParams.get("campusId");
  const roleFilter = url.searchParams.get("role");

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
    .select("id, school_id, campus_id, role, full_name, email, phone, title, assignment, avatar_url, is_active, created_at")
    .eq("school_id", schoolId)
    .in("role", ["group", "admin", "accountant", "teacher"])
    .order("created_at", { ascending: false });

  if (campusId) query = query.eq("campus_id", campusId);
  if (roleFilter && ["group", "admin", "accountant", "teacher"].includes(roleFilter)) {
    query = query.eq("role", roleFilter);
  }

  const { data, error } = await query;
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", staff: data ?? [] });
}

interface CreateStaffPayload {
  full_name?: string;
  email?: string;
  phone?: string;
  role?: "admin" | "accountant" | "teacher";
  campus_id?: string;
  title?: string;
  assignment?: string;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<CreateStaffPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const fullName = body.full_name?.trim() ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  const phone = body.phone?.trim() ?? "";
  const role = body.role ?? "teacher";
  const campusId = body.campus_id?.trim() ?? "";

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
      title: body.title?.trim() || defaultTitle,
      assignment: (body.assignment ?? "").trim().slice(0, 120),
      must_change_password: true,
      is_active: true,
    })
    .select("id, school_id, campus_id, role, full_name, email, phone, title, assignment, is_active")
    .single();

  if (profErr) {
    await adminClient.auth.admin.deleteUser(authUser.user.id);
    return apiError(profErr.message, 500);
  }

  return apiOk(
    {
      staff: createdProfile,
      onboarding: { email, mustChangePassword: true },
    },
    201
  );
}

interface UpdateStaffPayload {
  id?: string;
  role?: "admin" | "accountant" | "teacher";
  campus_id?: string;
  is_active?: boolean;
  title?: string;
  full_name?: string;
  phone?: string;
  assignment?: string;
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["group"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const body = await parseJsonBody<UpdateStaffPayload>(request);
  if (!body?.id) return apiError("Staff profile id is required.", 400);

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
  if (typeof body.phone === "string") patch.phone = body.phone.trim().slice(0, 40);
  if (typeof body.assignment === "string") patch.assignment = body.assignment.trim().slice(0, 120);

  if (Object.keys(patch).length === 0) {
    return apiError("No valid fields provided to update.", 400);
  }

  const { data, error } = await guard.supabase
    .from("profiles")
    .update(patch)
    .eq("id", body.id)
    .eq("school_id", schoolId)
    .in("role", ["admin", "accountant", "teacher"])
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
    allowedRoles: ["group"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return apiError("Staff profile id is required.", 400);
  if (id === guard.profile.id) return apiError("You cannot remove your own account.", 403);

  const adminClient = createSupabaseAdminClient();
  const { data: target } = await adminClient
    .from("profiles")
    .select("id")
    .eq("id", id)
    .eq("school_id", schoolId)
    .in("role", ["admin", "accountant", "teacher"])
    .maybeSingle();
  if (!target) return apiError("Staff member not found or cannot be removed.", 404);

  const { error: profErr } = await adminClient.from("profiles").delete().eq("id", id);
  if (profErr) return apiError(profErr.message, 500);
  await adminClient.auth.admin.deleteUser(id);
  return apiOk({ removed: id });
}
