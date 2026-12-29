import type { VideoGuide } from "./shellStore";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

/** Thin client for /api/super-admin/guides (platform-wide video guides). */

async function call<T extends { ok?: boolean; error?: string }>(method: string, url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch {
    throw new Error(method === "GET" ? "Could not reach the server." : "Could not reach the server. Nothing was saved.");
  }
  const json = (await res.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
  if (!res.ok || !json || json.ok !== true) throw new Error(json?.error ?? `Request failed (${res.status}).`);
  return json;
}

export async function apiFetchGuides(): Promise<{ guides: VideoGuide[]; migrationRequired: boolean }> {
  const j = await call<{ ok: boolean; guides?: VideoGuide[]; migrationRequired?: boolean }>(
    "GET",
    "/api/super-admin/guides"
  );
  return { guides: j.guides ?? [], migrationRequired: Boolean(j.migrationRequired) };
}

export async function apiCreateGuide(guide: VideoGuide): Promise<VideoGuide> {
  const j = await call<{ ok: boolean; guide: VideoGuide }>("POST", "/api/super-admin/guides", { guide });
  return j.guide;
}

/** First-run bootstrap: writes the built-in guide set when the platform has none yet. */
export async function apiSeedGuides(guides: VideoGuide[]): Promise<VideoGuide[]> {
  const j = await call<{ ok: boolean; guides: VideoGuide[] }>("POST", "/api/super-admin/guides", { guides });
  return j.guides ?? [];
}

export async function apiUpdateGuide(id: string, patch: Partial<VideoGuide>): Promise<VideoGuide> {
  const j = await call<{ ok: boolean; guide: VideoGuide }>("PATCH", "/api/super-admin/guides", { id, guide: patch });
  return j.guide;
}

export async function apiDeleteGuide(id: string): Promise<void> {
  await call("DELETE", `/api/super-admin/guides?id=${encodeURIComponent(id)}`);
}

/** Uploads a video file to Storage and returns its object path. */
export async function apiUploadGuideVideo(file: File): Promise<string> {
  const j = await call<{ ok: boolean; path: string; token: string }>("POST", "/api/super-admin/guides/upload", {
    contentType: file.type,
    size: file.size,
  });
  const { error } = await createSupabaseBrowserClient().storage.from("video-guides").uploadToSignedUrl(j.path, j.token, file);
  if (error) throw new Error(error.message);
  return j.path;
}
