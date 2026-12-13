import { apiError, apiOk, asTrimmedString, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const EXT: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm" };
const MAX_BYTES = 50 * 1024 * 1024; // bucket limit

/** Returns a one-time signed upload URL so the browser sends the video straight to Storage. */
export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;

  const body = await parseJsonBody<{ contentType?: unknown; size?: unknown }>(request);
  const ext = EXT[asTrimmedString(body?.contentType)];
  if (!ext) return apiError("Please upload an MP4 or WebM video.", 400);
  const size = Number(body?.size);
  if (!Number.isFinite(size) || size <= 0 || size > MAX_BYTES) return apiError("The video must be 50 MB or smaller.", 400);

  const path = `guides/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const { data, error } = await createSupabaseAdminClient().storage.from("video-guides").createSignedUploadUrl(path);
  if (error || !data) return apiError(error?.message ?? "Could not start the upload.", 500);
  return apiOk({ path: data.path, token: data.token }, 201);
}
