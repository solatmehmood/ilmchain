import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { apiError, apiOk, fetchAllRows, isUuid, requireApiAuth } from "@/lib/supabase/apiGuard";

type Row = { id: string; full_name: string; email: string; role: string; campuses: { name: string } | { name: string }[] | null };

/** Who Super Admin can sign in as in this school: its enabled portals and active accounts. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"] });
  if (!guard.ok) return guard.response;
  const { id } = await params;
  if (!isUuid(id)) return apiError("School not found.", 404);

  const admin = createSupabaseAdminClient();
  const { data: school } = await admin.from("schools").select("enabled_roles").eq("id", id).maybeSingle();
  if (!school) return apiError("School not found.", 404);
  const flags = (school.enabled_roles ?? {}) as Record<string, boolean>;
  const roles = ["group", "admin", "accountant", "teacher", "parent"].filter((r) => flags[r] !== false);

  const { data, error } = await fetchAllRows<Row>((from, to) =>
    admin
      .from("profiles")
      .select("id, full_name, email, role, campuses(name)")
      .eq("school_id", id)
      .eq("is_active", true)
      .in("role", roles)
      .order("full_name")
      .order("id")
      .range(from, to) as unknown as PromiseLike<{ data: Row[] | null; error: { message: string } | null }>
  );
  if (error) return apiError("Could not load the accounts.", 500);
  const users = data.map((u) => ({
    id: u.id,
    name: u.full_name,
    email: u.email,
    role: u.role,
    campus: (Array.isArray(u.campuses) ? u.campuses[0]?.name : u.campuses?.name) ?? null,
  }));
  return apiOk({ roles, users });
}
