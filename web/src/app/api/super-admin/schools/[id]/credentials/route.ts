import { apiError, apiOk, generateTempPassword, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/supabase/schoolExtras";
import { sendEmailAndLog } from "@/lib/services/notifyEmail";

/**
 * POST /api/super-admin/schools/[id]/credentials: re-sends the principal's credentials email after a bounce.
 * Only allowed while the latest credentials email of the school bounced. Issues a new temporary password
 * (the bounced mail never reached the principal) and uses the same email path as school creation.
 */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return apiError("A valid school ID is required.", 400);

  const { data: school } = await guard.supabase
    .from("schools")
    .select("id, name, slug, principal_email")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!school) return apiError("School not found.", 404);

  const { data: last } = await guard.supabase
    .from("notification_logs")
    .select("status, error_message")
    .eq("school_id", id)
    .eq("event_type", "credentials")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!last || last.status !== "failed" || !String(last.error_message ?? "").startsWith("Bounced:")) {
    return apiError("There is no bounced credentials email to resend.", 409);
  }

  const admin = createSupabaseAdminClient();
  const { data: prof } = await admin
    .from("profiles")
    .select("id, full_name")
    .eq("school_id", id)
    .eq("role", "group")
    .eq("email", String(school.principal_email).toLowerCase())
    .maybeSingle();
  if (!prof) return apiError("The principal account was not found.", 404);

  const tempPassword = generateTempPassword();
  const { error: pwErr } = await admin.auth.admin.updateUserById(prof.id, { password: tempPassword });
  if (pwErr) return apiError("Could not reset the temporary password.", 500);
  await admin.from("profiles").update({ must_change_password: true }).eq("id", prof.id);

  const emailStatus = await sendEmailAndLog({
    to: school.principal_email,
    eventType: "credentials",
    schoolId: id,
    schoolName: school.name,
    payload: {
      recipientName: prof.full_name,
      roleLabel: "Principal / School Admin",
      loginUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://ilmchain.com"}/${school.slug}/login`,
      email: school.principal_email,
      tempPassword,
    },
  });
  return apiOk({ emailStatus });
}
