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

async function writeGuides(guides: Guide[]): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("platform_settings")
    .upsert({ key: KEY, value: guides, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) {
    if (isMissingTable(error)) {
      return { ok: false, status: 503, message: "Platform settings table is missing. Apply supabase/migrations/202612120002_platform_settings.sql." };
    }
    return { ok: false, status: 500, message: error.message };
  }
  return { ok: true };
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
    const current = await readGuides();
    if (current.guides.length > 0) return apiError("Guides already exist; bulk bootstrap is only for an empty platform.", 409);
    const res = await writeGuides(bulk);
    if (!res.ok) return apiError(res.message, res.status);
    return apiOk({ guides: bulk }, 201);
  }

  const guide = sanitize(body?.guide);
  if (!guide) return apiError("A guide with role, title, summary and duration is required.", 400);

  const { guides } = await readGuides();
  const next = [guide, ...guides.filter((g) => g.id !== guide.id)];
  const res = await writeGuides(next);
  if (!res.ok) return apiError(res.message, res.status);
  return apiOk({ guide }, 201);
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;

  const body = await parseJsonBody<{ id?: unknown; guide?: unknown }>(request);
  const id = asTrimmedString(body?.id);
  if (!id) return apiError("Guide id is required.", 400);

  const { guides } = await readGuides();
  const existing = guides.find((g) => g.id === id);
  if (!existing) return apiError("Guide not found.", 404);

  const merged = sanitize({ ...existing, ...(typeof body?.guide === "object" && body.guide ? body.guide : {}), id });
  if (!merged) return apiError("Invalid guide payload.", 400);

  const res = await writeGuides(guides.map((g) => (g.id === id ? merged : g)));
  if (!res.ok) return apiError(res.message, res.status);
  return apiOk({ guide: merged });
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return apiError("Guide id is required.", 400);

  const { guides } = await readGuides();
  const next = guides.filter((g) => g.id !== id);
  if (next.length === guides.length) return apiError("Guide not found.", 404);

  const res = await writeGuides(next);
  if (!res.ok) return apiError(res.message, res.status);
  return apiOk({ deleted: true });
}
