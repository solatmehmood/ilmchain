import { NextResponse } from "next/server";
import { apiError, apiOk, asTrimmedString, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const KEY = "video_guides";
const ROLES = new Set(["superadmin", "group", "admin", "accountant", "teacher", "parent"]);

type Guide = {
  id: string;
  role: string;
  title: string;
  summary: string;
  duration: string;
  category: string;
  module?: string;
  steps?: string[];
  featured?: boolean;
  videoUrl?: string;
  videoPath?: string;
  fileName?: string;
  updatedAt?: string;
};

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = error.message ?? "";
  return /platform_settings/i.test(msg) && /not find|does not exist|schema cache/i.test(msg);
}

async function readGuides(): Promise<{ guides: Guide[]; migrationRequired: boolean; error?: string }> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("platform_settings").select("value").eq("key", KEY).maybeSingle();
  if (error) {
    if (isMissingTable(error)) return { guides: [], migrationRequired: true };
    return { guides: [], migrationRequired: false, error: error.message };
  }
  const value = data?.value;
  return { guides: Array.isArray(value) ? (value as Guide[]) : [], migrationRequired: false };
}

/**
 * Read-modify-write with optimistic concurrency (no migration): the update only applies when `updated_at` is still
 * the value that was read; otherwise the row is re-read and `fn` runs again (up to 5 times).
 */
async function mutateGuides(
  fn: (guides: Guide[]) => Guide[] | NextResponse
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const admin = createSupabaseAdminClient();
  const fail = (error: { code?: string; message?: string }) => {
    if (isMissingTable(error)) {
      return { ok: false as const, response: apiError("Platform settings table is missing. Apply supabase/migrations/202612120002_platform_settings.sql.", 503) };
    }
    console.error("guides write failed", error.message);
    return { ok: false as const, response: apiError("Could not save.", 500) };
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await admin.from("platform_settings").select("value, updated_at").eq("key", KEY).maybeSingle();
    if (error) return fail(error);
    const next = fn(Array.isArray(data?.value) ? (data.value as Guide[]) : []);
    if (next instanceof NextResponse) return { ok: false, response: next };
    const row = { value: next, updated_at: new Date().toISOString() };
    const { data: written, error: wErr } = data
      ? await admin.from("platform_settings").update(row).eq("key", KEY).eq("updated_at", data.updated_at).select("key")
      : await admin.from("platform_settings").insert({ key: KEY, ...row }).select("key");
    if (wErr && wErr.code !== "23505") return fail(wErr);
    if (!wErr && written?.length) return { ok: true };
  }
  return { ok: false, response: apiError("Guides changed at the same time. Try again.", 409) };
}

function sanitize(input: unknown): Guide | null {
  if (!input || typeof input !== "object") return null;
  const g = input as Partial<Guide>;
  const role = asTrimmedString(g.role);
  const title = asTrimmedString(g.title);
  const summary = asTrimmedString(g.summary);
  const duration = asTrimmedString(g.duration);
  if (!ROLES.has(role) || !title || !summary || !duration) return null;
  const videoPath = /^guides\/[\w.-]+$/.test(asTrimmedString(g.videoPath)) ? asTrimmedString(g.videoPath) : "";
  const link = asTrimmedString(g.videoUrl);
  return {
    id: asTrimmedString(g.id) || `vg-${Date.now()}`,
    role,
    title: title.slice(0, 160),
    summary: summary.slice(0, 500),
    duration: duration.slice(0, 16),
    category: asTrimmedString(g.category) || "Walkthrough",
    module: asTrimmedString(g.module) || undefined,
    steps: Array.isArray(g.steps) ? g.steps.map((s) => String(s).slice(0, 240)).filter(Boolean).slice(0, 20) : [],
    featured: Boolean(g.featured),
    // An uploaded file wins over a link; only http(s) links are stored (never blob:, javascript: or data:).
    videoUrl: !videoPath && /^https?:\/\//i.test(link) ? link : undefined,
    videoPath: videoPath || undefined,
    fileName: asTrimmedString(g.fileName) || undefined,
    updatedAt: new Date().toISOString(),
  };
}

/** Typed input is saved as typed or rejected: too long, malformed or zero-length values are a 400, never silently cut or dropped. */
function guideInputError(input: unknown): string | null {
  if (!input || typeof input !== "object") return null;
  const g = input as Partial<Guide>;
  if (typeof g.title === "string" && g.title.trim().length > 160) return "The guide title can be at most 160 characters.";
  if (typeof g.summary === "string" && g.summary.trim().length > 500) return "The guide summary can be at most 500 characters.";
  if (g.duration !== undefined) {
    const d = asTrimmedString(g.duration);
    if (!/^\d{1,2}:[0-5]\d$/.test(d)) return "Write the duration as minutes:seconds, for example 2:30.";
    if (d.split(":").every((n) => Number(n) === 0)) return "The duration must be longer than 0:00.";
  }
  if (g.steps !== undefined) {
    if (!Array.isArray(g.steps)) return "Key steps must be a list.";
    if (g.steps.length > 20) return "A guide can have at most 20 key steps.";
    if (g.steps.some((x) => String(x).length > 240)) return "Each key step can be at most 240 characters.";
  }
  const link = asTrimmedString(g.videoUrl);
  if (link && !/^https:\/\/\S+$/i.test(link)) return "The video link must start with https://";
  if (link.length > 500) return "The video link can be at most 500 characters.";
  return null;
}

/** Read is open to every signed-in role (each one only sees guides for its own role in the UI). */
export async function GET() {
  const guard = await requireApiAuth({
    allowedRoles: ["superadmin", "group", "admin", "accountant", "teacher", "parent"],
    allowMockRead: false,
  });
  if (!guard.ok) return guard.response;

  const { guides, migrationRequired, error } = await readGuides();
  if (error) return apiError(error, 500);
  const paths = guides.map((g) => g.videoPath).filter((p): p is string => Boolean(p));
  if (paths.length) {
    const { data } = await createSupabaseAdminClient().storage.from("video-guides").createSignedUrls(paths, 60 * 60 * 12);
    const urls = new Map((data ?? []).map((u) => [u.path, u.signedUrl]));
    return apiOk({ guides: guides.map((g) => (g.videoPath ? { ...g, videoUrl: urls.get(g.videoPath) } : g)), migrationRequired });
  }
  return apiOk({ guides, migrationRequired });
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;

  const body = await parseJsonBody<{ guide?: unknown; guides?: unknown }>(request);

  // Bulk replace — used once to bootstrap the built-in guide set into an empty platform.
  if (Array.isArray(body?.guides)) {
    const bulk = body.guides.map(sanitize).filter((g): g is Guide => Boolean(g));
    if (bulk.length === 0) return apiError("No valid guides in the payload.", 400);
    const res = await mutateGuides((cur) =>
      cur.length > 0 ? apiError("Guides already exist; bulk bootstrap is only for an empty platform.", 409) : bulk
    );
    if (!res.ok) return res.response;
    return apiOk({ guides: bulk }, 201);
  }

  const inputErr = guideInputError(body?.guide);
  if (inputErr) return apiError(inputErr, 400);
  const guide = sanitize(body?.guide);
  if (!guide) return apiError("A guide with role, title, summary and duration is required.", 400);

  const res = await mutateGuides((cur) => [guide, ...cur.filter((g) => g.id !== guide.id)]);
  if (!res.ok) return res.response;
  return apiOk({ guide }, 201);
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;

  const body = await parseJsonBody<{ id?: unknown; guide?: unknown }>(request);
  const id = asTrimmedString(body?.id);
  if (!id) return apiError("Guide id is required.", 400);
  const inputErr = guideInputError(body?.guide);
  if (inputErr) return apiError(inputErr, 400);

  let merged: Guide | null = null;
  const res = await mutateGuides((cur) => {
    const existing = cur.find((g) => g.id === id);
    if (!existing) return apiError("Guide not found.", 404);
    merged = sanitize({ ...existing, ...(typeof body?.guide === "object" && body.guide ? body.guide : {}), id });
    if (!merged) return apiError("Invalid guide payload.", 400);
    const m: Guide = merged;
    return cur.map((g) => (g.id === id ? m : g));
  });
  if (!res.ok) return res.response;
  return apiOk({ guide: merged });
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return apiError("Guide id is required.", 400);

  const res = await mutateGuides((cur) => {
    const next = cur.filter((g) => g.id !== id);
    return next.length === cur.length ? apiError("Guide not found.", 404) : next;
  });
  if (!res.ok) return res.response;
  return apiOk({ deleted: true });
}
