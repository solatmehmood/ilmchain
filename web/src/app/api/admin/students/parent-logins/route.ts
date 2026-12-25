import { apiError, apiOk, fetchAllRows, isUuid, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { parentPortalOn, provisionGuardian } from "@/lib/supabase/guardianLogin";

/** Students of this campus who have a guardian e-mail but no parent login yet. */
const BATCH = 25;

async function pending(schoolId: string, campusId: string) {
  const admin = createSupabaseAdminClient();
  const [students, links] = await Promise.all([
    fetchAllRows<{ id: string; guardian_name: string | null; guardian_email: string | null; guardian_phone: string | null }>((from, to) =>
      admin.from("students").select("id, guardian_name, guardian_email, guardian_phone")
        .eq("school_id", schoolId).eq("campus_id", campusId).eq("is_active", true)
        .not("guardian_email", "is", null).order("id").range(from, to)
    ),
    fetchAllRows<{ student_id: string }>((from, to) =>
      admin.from("parent_students").select("student_id").eq("school_id", schoolId).order("student_id").range(from, to)
    ),
  ]);
  const error = students.error || links.error;
  if (error) throw new Error(error.message);
  const linked = new Set((links.data ?? []).map((l) => l.student_id));
  return (students.data ?? []).filter((s) => s.guardian_email && !linked.has(s.id));
}

async function scope(write: boolean) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], allowMockRead: false, requireWritable: write });
  if (!guard.ok) return { response: guard.response };
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return { response: apiError("Campus scope missing.", 403) };
  return { schoolId, campusId };
}

export async function GET() {
  const s = await scope(false);
  if (s.response) return s.response;
  if (!(await parentPortalOn(s.schoolId))) return apiOk({ enabled: false, studentIds: [] });
  try {
    return apiOk({ enabled: true, studentIds: (await pending(s.schoolId, s.campusId)).map((x) => x.id) });
  } catch (e) {
    return apiError(e instanceof Error ? e.message : "Could not load parent logins.", 500);
  }
}

/** Body `{ studentId }` for one student, `{}` for the next batch of everyone still waiting. */
export async function POST(request: Request) {
  const s = await scope(true);
  if (s.response) return s.response;
  if (!(await parentPortalOn(s.schoolId))) return apiError("The Parent portal is not enabled for your school.", 403);
  const body = await parseJsonBody<{ studentId?: unknown }>(request);
  const one = body?.studentId;
  if (one !== undefined && !(typeof one === "string" && isUuid(one))) return apiError("Invalid studentId.", 400);
  try {
    const all = await pending(s.schoolId, s.campusId);
    const list = one ? all.filter((x) => x.id === one) : all.slice(0, BATCH);
    if (one && !list.length) return apiError("This student already has a parent login, or has no guardian email.", 409);
    let sent = 0;
    let linked = 0;
    const failed: string[] = [];
    // One at a time: siblings must find the login the previous row created.
    for (const x of list) {
      const email = x.guardian_email!.trim().toLowerCase();
      const res = await provisionGuardian({
        schoolId: s.schoolId, campusId: s.campusId, studentId: x.id,
        name: x.guardian_name || "Parent", email, phone: x.guardian_phone || "",
      });
      if ("error" in res) failed.push(`${email}: ${res.error}`);
      else if (res.login.reusedExisting) linked++;
      else if (res.login.emailStatus && res.login.emailStatus.status !== "failed") sent++;
      else failed.push(`${email}: login created, but the e-mail was not sent. They can use Forgot Password.`);
    }
    return apiOk({ sent, linked, failed, remaining: one ? 0 : all.length - list.length });
  } catch (e) {
    return apiError(e instanceof Error ? e.message : "Could not send parent logins.", 500);
  }
}
