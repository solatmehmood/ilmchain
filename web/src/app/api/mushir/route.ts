import { currentSessionId } from "@/lib/supabase/currentSession";
import {
  apiError,
  apiOk,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import type { Role } from "@/lib/types/domain";

interface MushirRequestPayload {
  message?: string;
  activeChildId?: string | null;
  role?: Role;
}

const ROLE_SCOPE_DESCRIPTIONS: Record<Role, string> = {
  superadmin:
    "Platform Super Admin: you may ONLY discuss platform-wide schools, subscriptions, billing rules, and MRR metrics provided in the context.",
  group:
    "School Owner: you may ONLY discuss campuses, staff, multi-campus finance summaries, notices, and complaints inside this single school.",
  admin:
    "School Admin: you may ONLY discuss this campus's students, admissions, classes, discount rules, attendance, expenses, assets, and complaints.",
  accountant:
    "Campus Accountant: you may ONLY discuss this campus's fee structures, monthly activities, fee challans, custom discounts, installments, collections, and defaulters.",
  teacher:
    "Teacher: you may ONLY discuss this campus's classes, attendance, daily diary, online classes, tests, and exam marks.",
  parent:
    "Parent / Guardian: you may ONLY discuss the linked children provided in the context (attendance, diary, online classes, grades, and fee challans). NEVER discuss other students, other families, or school-wide financials.",
};

async function callGeminiFlash(params: {
  assistantName: string;
  role: Role;
  userMessage: string;
  scopedContext: Record<string, unknown>;
}): Promise<{ reply: string; provider: "gemini" } | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const systemInstruction = [
    `You are ${params.assistantName}, the built-in AI assistant for Ilmchain.`,
    ROLE_SCOPE_DESCRIPTIONS[params.role],
    "Strict Rules:",
    "1. Answer ONLY using the verified JSON data in SCOPED_CONTEXT below. Never invent numbers, grades, or student names.",
    "2. Never cross role, campus, school, or family boundaries. If asked for out-of-scope data, politely refuse.",
    "3. Keep answers concise (2–5 sentences or short bullets), clear, and professional.",
    "4. All currency values are in PKR.",
  ].join("\n");

  const prompt = `SCOPED_CONTEXT:\n${JSON.stringify(params.scopedContext)}\n\nUSER_QUESTION:\n${params.userMessage}`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 400,
          },
        }),
      }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return null;
    return { reply: text, provider: "gemini" };
  } catch {
    return null;
  }
}

function buildDeterministicFallback(
  assistantName: string,
  role: Role,
  context: Record<string, unknown>
): string {
  switch (role) {
    case "superadmin":
      return `${assistantName} (Super Admin): Tracking ${context.totalSchools ?? 0} schools (${context.activeSchools ?? 0} Active, ${context.trialSchools ?? 0} Trial, ${context.lockedSchools ?? 0} Locked).`;
    case "group":
      return `${assistantName} (School Owner): ${context.schoolName ?? "Your school"} has ${context.campusesCount ?? 0} campuses, ${context.studentsCount ?? 0} active students, and ${context.openIssues ?? 0} open issues.`;
    case "admin":
      return `${assistantName} (School Admin): Campus currently has ${context.studentsCount ?? 0} active students, ${context.classesCount ?? 0} classes, and ${context.openIssues ?? 0} open complaints.`;
    case "accountant":
      return `${assistantName} (Accountant): Total collected is PKR ${Number(context.collectedPKR ?? 0).toLocaleString("en-PK")} with ${context.unpaidOrOverdueCount ?? 0} unpaid/overdue challans.`;
    case "teacher":
      return `${assistantName} (Teacher): Campus has ${context.upcomingTestsCount ?? 0} scheduled tests and ${context.recentDiaryCount ?? 0} recent diary entries.`;
    case "parent":
      return `${assistantName} (Parent Portal): Viewing ${context.linkedChildrenCount ?? 0} linked child record(s) with ${context.unpaidChallansCount ?? 0} pending fee challan(s).`;
  }
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: [
      "superadmin",
      "group",
      "admin",
      "accountant",
      "teacher",
      "parent",
    ],
    allowMockRead: true,
    feature: "assistant",
  });
  if (!guard.ok) return guard.response;

  const body = await parseJsonBody<MushirRequestPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 800) {
    return apiError("message must be a non-empty string (max 800 characters).", 400);
  }

  // Mock preview mode when Supabase keys are not yet configured in .env.local
  if (guard.mode === "mock") {
    const previewRole: Role =
      body.role &&
      ["superadmin", "group", "admin", "accountant", "teacher", "parent"].includes(
        body.role
      )
        ? body.role
        : "admin";
    return apiOk({
      mode: "mock",
      assistantName: "Mushir",
      role: previewRole,
      provider: "mock_preview",
      reply: `Mushir is running in local preview mode for the ${previewRole} portal. Connect Supabase + GEMINI_API_KEY in .env.local to enable live RLS-scoped answers.`,
    });
  }

  const role = guard.profile.role;
  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;

  // Fetch custom per-school assistant_name (defaults to "Mushir")
  let assistantName = "Mushir";
  let schoolName = "Ilmchain";
  if (schoolId) {
    const { data: sch } = await guard.supabase
      .from("schools")
      .select("name, assistant_name")
      .eq("id", schoolId)
      .single();
    if (sch) {
      schoolName = sch.name;
      if (sch.assistant_name?.trim()) assistantName = sch.assistant_name.trim();
    }
  }

  // Build strictly role-scoped live context using caller's RLS-enforced Supabase client
  const scopedContext: Record<string, unknown> = {
    role,
    schoolName,
    userName: guard.profile.full_name,
  };

  if (role === "superadmin") {
    const { data: schools, error } = await guard.supabase
      .from("schools")
      .select("id, name, status, monthly_fee_pkr, billing_cycle")
      .is("deleted_at", null);
    if (error) return apiError(error.message, 500);
    const list = schools ?? [];
    scopedContext.totalSchools = list.length;
    scopedContext.activeSchools = list.filter((s) => s.status === "Active").length;
    scopedContext.trialSchools = list.filter((s) => s.status === "Trial").length;
    scopedContext.lockedSchools = list.filter((s) => s.status === "Locked").length;
    scopedContext.monthlyMrrPKR = list
      .filter((s) => s.status === "Active")
      .reduce((sum, s) => sum + Number(s.monthly_fee_pkr ?? 0) / (s.billing_cycle === "yearly" ? 12 : 1), 0);
  } else if (role === "group") {
    if (!schoolId) return apiError("No school scope assigned.", 403);
    const [campusesRes, studentsRes, issuesRes] = await Promise.all([
      guard.supabase.from("campuses").select("id, name").eq("school_id", schoolId),
      guard.supabase
        .from("students")
        .select("id")
        .eq("school_id", schoolId)
        .eq("is_active", true),
      guard.supabase
        .from("issues")
        .select("id, status")
        .eq("school_id", schoolId),
    ]);
    const err = campusesRes.error || studentsRes.error || issuesRes.error;
    if (err) return apiError(err.message, 500);
    scopedContext.campusesCount = (campusesRes.data ?? []).length;
    scopedContext.studentsCount = (studentsRes.data ?? []).length;
    scopedContext.openIssues = (issuesRes.data ?? []).filter(
      (i) => i.status !== "Resolved"
    ).length;
  } else if (role === "admin") {
    if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
    const [studentsRes, classesRes, issuesRes] = await Promise.all([
      guard.supabase
        .from("students")
        .select("id")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId)
        .eq("is_active", true),
      guard.supabase
        .from("classes_sections")
        .select("id")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId)
        .eq("session_id", (await currentSessionId(guard.supabase, schoolId)) ?? "00000000-0000-0000-0000-000000000000"),
      guard.supabase
        .from("issues")
        .select("id, status")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId),
    ]);
    const err = studentsRes.error || classesRes.error || issuesRes.error;
    if (err) return apiError(err.message, 500);
    scopedContext.studentsCount = (studentsRes.data ?? []).length;
    scopedContext.classesCount = (classesRes.data ?? []).length;
    scopedContext.openIssues = (issuesRes.data ?? []).filter(
      (i) => i.status !== "Resolved"
    ).length;
  } else if (role === "accountant") {
    if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
    const { data: challans, error } = await guard.supabase
      .from("fee_challans")
      .select("paid_pkr, status")
      .eq("school_id", schoolId)
      .eq("campus_id", campusId);
    if (error) return apiError(error.message, 500);
    const list = challans ?? [];
    scopedContext.totalChallans = list.length;
    scopedContext.collectedPKR = list.reduce((s, c) => s + Number(c.paid_pkr ?? 0), 0);
    scopedContext.unpaidOrOverdueCount = list.filter(
      (c) => c.status === "Unpaid" || c.status === "Overdue" || c.status === "Partial"
    ).length;
  } else if (role === "teacher") {
    if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
    const sessionId = (await currentSessionId(guard.supabase, schoolId)) ?? "00000000-0000-0000-0000-000000000000";
    const [testsRes, diaryRes] = await Promise.all([
      guard.supabase
        .from("tests")
        .select("id, title, subject, test_date, status")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId)
        .eq("session_id", sessionId)
        .eq("status", "Scheduled")
        .limit(10),
      guard.supabase
        .from("diary_entries")
        .select("id, class_name, subject, title, entry_date")
        .eq("school_id", schoolId)
        .eq("campus_id", campusId)
        .eq("session_id", sessionId)
        .order("entry_date", { ascending: false })
        .limit(10),
    ]);
    const err = testsRes.error || diaryRes.error;
    if (err) return apiError(err.message, 500);
    scopedContext.upcomingTestsCount = (testsRes.data ?? []).length;
    scopedContext.recentDiaryCount = (diaryRes.data ?? []).length;
    scopedContext.upcomingTests = testsRes.data ?? [];
  } else if (role === "parent") {
    if (!schoolId) return apiError("No school scope assigned.", 403);
    const { data: links, error: linkErr } = await guard.supabase
      .from("parent_students")
      .select("student_id")
      .eq("parent_id", guard.profile.id)
      .eq("school_id", schoolId);
    if (linkErr) return apiError(linkErr.message, 500);

    const linkedIds = (links ?? []).map((l) => l.student_id);
    const activeChildId =
      typeof body.activeChildId === "string" ? body.activeChildId.trim() : null;

    if (activeChildId && !linkedIds.includes(activeChildId)) {
      return apiError(
        "Forbidden: requested child is not linked to your parent account.",
        403
      );
    }

    const targetIds = activeChildId ? [activeChildId] : linkedIds;
    scopedContext.linkedChildrenCount = linkedIds.length;

    if (targetIds.length > 0) {
      const [stuRes, challanRes, marksRes] = await Promise.all([
        guard.supabase
          .from("students")
          .select("id, full_name, class_name")
          .eq("school_id", schoolId)
          .in("id", targetIds),
        guard.supabase
          .from("fee_challans")
          .select("student_id, billing_month, status, paid_pkr, tuition_pkr, activity_pkr, computer_pkr, fine_pkr, discount_amount_pkr")
          .eq("school_id", schoolId)
          .in("student_id", targetIds),
        guard.supabase
          .from("exam_marks")
          .select("student_id, term, subject, obtained_marks, total_marks, grade")
          .eq("school_id", schoolId)
          .in("student_id", targetIds)
          .limit(20),
      ]);
      const err = stuRes.error || challanRes.error || marksRes.error;
      if (err) return apiError(err.message, 500);

      const challans = challanRes.data ?? [];
      scopedContext.children = stuRes.data ?? [];
      scopedContext.unpaidChallansCount = challans.filter(
        (c) => c.status !== "Paid"
      ).length;
      scopedContext.recentMarks = marksRes.data ?? [];
    } else {
      scopedContext.unpaidChallansCount = 0;
    }
  }

  const aiRes = await callGeminiFlash({
    assistantName,
    role,
    userMessage: message,
    scopedContext,
  });

  if (aiRes) {
    return apiOk({
      mode: "supabase",
      assistantName,
      role,
      provider: aiRes.provider,
      reply: aiRes.reply,
    });
  }

  return apiOk({
    mode: "supabase",
    assistantName,
    role,
    provider: "deterministic_fallback",
    reply: buildDeterministicFallback(assistantName, role, scopedContext),
  });
}
