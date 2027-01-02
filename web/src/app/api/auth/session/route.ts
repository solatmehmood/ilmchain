import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupportHost } from "@/lib/support/host";

/** Turns a just-checked sign-in into the hidden cookie. Only this site's own pages may call it. */
export async function POST(request: Request) {
  const host = request.headers.get("host");
  let origin = "";
  try {
    origin = new URL(request.headers.get("origin") ?? "").host;
  } catch {
    /* no Origin header: refused below */
  }
  // The support address gets its session from /api/support/enter only.
  if (!isSupabaseConfigured() || !host || origin !== host || isSupportHost(host)) return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { access_token?: unknown; refresh_token?: unknown } | null;
  if (typeof body?.access_token !== "string" || typeof body.refresh_token !== "string") return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token });
  if (error) return NextResponse.json({ ok: false, error: "Could not sign in." }, { status: 401 });
  return NextResponse.json({ ok: true });
}
