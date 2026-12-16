import { apiError, apiOk, requireApiAuth } from "@/lib/supabase/apiGuard";

const FOR_PARENTS = ["Parents & Staff", "Parents Only", "All", "Parents"];
const FOR_STAFF = ["Parents & Staff", "All Staff", "All", "Staff", "Teachers"];

/** School announcements addressed to the signed-in teacher, accountant or parent. RLS scopes school and campus. */
export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["teacher", "accountant", "parent"], allowMockRead: true });
  if (!guard.ok) return guard.response;
  if (guard.mode === "mock") return apiOk({ mode: "mock", notices: [] });

  const { data, error } = await guard.supabase
    .from("notices")
    .select("id, title, summary, event_date")
    .eq("school_id", guard.profile.school_id ?? "")
    .in("audience", guard.profile.role === "parent" ? FOR_PARENTS : FOR_STAFF)
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) return apiError("Could not load announcements.", 500);
  return apiOk({ mode: "supabase", notices: data ?? [] });
}
