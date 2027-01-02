import { currentSessionId } from "@/lib/supabase/currentSession";
import { appDate } from "@/lib/config/demoDate";
import {
  apiError,
  apiOk,
  isValidIsoDate,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { isUuid } from "@/lib/supabase/apiGuard";
import { classExists, teacherClassError } from "@/lib/supabase/teacherScope";

const ENTRY_TYPES = new Set(["Homework", "Diary", "Notice"]);

const MOCK_DIARY = [
  {
    id: "dy-1",
    class_name: "Class One-A",
    subject: "Mathematics",
    entry_date: "2026-12-08",
    title: "Addition Practice Sheet",
    instructions: "Complete page 42 exercises 1–10 in neat notebook.",
  },
];

export async function GET(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;
  if (guard.profile?.offModules.includes("diary")) return apiOk({ mode: "supabase", diary: [] });

  const url = new URL(request.url);
  const className = url.searchParams.get("className");
  const entryDate = url.searchParams.get("date");
  const campusFilter = url.searchParams.get("campusId");

  if (guard.mode === "mock") {
    let rows = MOCK_DIARY;
    if (className && className !== "All") rows = rows.filter((d) => d.class_name === className);
    if (entryDate) rows = rows.filter((d) => d.entry_date === entryDate);
    return apiOk({ mode: "mock", diary: rows });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 400);

  let query = guard.supabase
    .from("diary_entries")
    .select("*")
    .eq("school_id", schoolId)
    .order("entry_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (guard.profile.role === "group") {
    if (campusFilter) query = query.eq("campus_id", campusFilter);
  } else {
    if (!guard.profile.campus_id) return apiError("Campus scope missing.", 403);
    query = query.eq("campus_id", guard.profile.campus_id);
  }

  if (guard.profile.role === "teacher") query = query.eq("posted_by", guard.profile.id);
  if (className && className !== "All") query = query.eq("class_name", className);
  if (entryDate) {
    if (!isValidIsoDate(entryDate)) return apiError("date must be YYYY-MM-DD.", 400);
    query = query.eq("entry_date", entryDate);
  }

  const sessionId = await currentSessionId(guard.supabase, schoolId);
  if (sessionId) query = query.eq("session_id", sessionId);

  const { data, error } = await query.limit(1000);
  if (error) return apiError(error.message, 500);
  return apiOk({ mode: "supabase", diary: data ?? [] });
}

interface CreateDiaryPayload {
  class_name?: string;
  subject?: string;
  entry_date?: string;
  title?: string;
  instructions?: string;
  entry_type?: string;
  due_date?: string | null;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin"],
    allowMockRead: false,
    requireWritable: true,
    feature: "diary",
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<CreateDiaryPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const className = body.class_name?.trim() ?? "";
  const subject = body.subject?.trim() ?? "";
  const title = body.title?.trim() ?? "";
  const instructions = body.instructions?.trim() ?? "";
  const entryDate = body.entry_date?.trim() || appDate();

  // subject is empty for Notice posts.
  if (!className || !title || !instructions) {
    return apiError("class_name, title, and instructions are required.", 400);
  }
  if (!isValidIsoDate(entryDate)) {
    return apiError("entry_date must be YYYY-MM-DD.", 400);
  }

  if (title.length > 160) return apiError("Title must be 160 characters or fewer.", 400);
  if (instructions.length > 2000) return apiError("Details must be 2000 characters or fewer.", 400);

  const entryType = body.entry_type ?? "Homework";
  if (!ENTRY_TYPES.has(entryType)) return apiError("entry_type must be Homework, Diary or Notice.", 400);
  const dueDate = entryType === "Homework" && body.due_date ? body.due_date : null;
  if (dueDate && !isValidIsoDate(dueDate)) return apiError("due_date must be YYYY-MM-DD.", 400);

  const { data: session, error: sessErr } = await guard.supabase
    .from("academic_sessions")
    .select("id")
    .eq("school_id", schoolId)
    .eq("is_default", true)
    .limit(1)
    .single();

  if (sessErr || !session) return apiError("Active academic session not found.", 400);
  if (!(await classExists(guard.supabase, campusId, session.id, className))) return apiError("class_name is not a class of your campus.", 400);
  const notMine = await teacherClassError(guard.supabase, guard.profile, session.id, className);
  if (notMine) return apiError(notMine, 403);

  const { data, error } = await guard.supabase
    .from("diary_entries")
    .insert({
      school_id: schoolId,
      campus_id: campusId,
      session_id: session.id,
      class_name: className.slice(0, 60),
      subject: subject.slice(0, 80),
      entry_date: entryDate,
      title: title.slice(0, 160),
      instructions: instructions.slice(0, 2000),
      posted_by: guard.profile.id,
      entry_type: entryType,
      due_date: dueDate,
    })
    .select()
    .single();

  if (error) return apiError(error.message, 500);
  return apiOk({ entry: data }, 201);
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["teacher", "admin"],
    allowMockRead: false,
    requireWritable: true,
    feature: "diary",
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!isUuid(id)) return apiError("id must be a valid id.", 400);

  let query = guard.supabase
    .from("diary_entries")
    .delete()
    .eq("id", id!)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId);

  if (guard.profile.role === "teacher") {
    query = query.eq("posted_by", guard.profile.id);
  }

  const { data: deleted, error } = await query.select("id");
  if (error) return apiError(error.message, 500);
  if (!deleted || deleted.length === 0) {
    return apiError("Diary entry not found or you do not have permission to delete it.", 404);
  }
  return apiOk({ deleted: true, id });
}
