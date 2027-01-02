import { getAppToday } from "@/lib/config/demoDate";
import { NextResponse } from "next/server";
import { withBilling } from "@/lib/config/billing";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupportHost } from "@/lib/support/host";
import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";

/** A support session that was exited or has run out still holds a valid token for a while. */
async function supportEnded(request: Request, supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>) {
  return isSupportHost(request.headers.get("host")) && (await supabase.rpc("sg_session_alive")).data === false;
}

/** Self-service profile update. Only name/phone/avatar are accepted — role/school/campus stay locked by DB triggers. */
export async function PATCH(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true, mode: "mock" });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user || (await supportEnded(request, supabase))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | { name?: unknown; phone?: unknown; avatarUrl?: unknown }
    | null;
  if (!body) return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) patch.full_name = body.name.trim().slice(0, 120);
  if (typeof body.phone === "string") {
    const phone = body.phone.trim();
    if (phone && !isValidPhone(phone)) return NextResponse.json({ ok: false, error: PHONE_ERROR }, { status: 400 });
    patch.phone = phone.slice(0, 40);
  }
  if (body.avatarUrl !== undefined) {
    // The old 500-char slice cut data URLs in half; images are re-encoded client-side (400px), so allow up to 200k chars.
    const v = body.avatarUrl;
    // Uploaded images only: an outside link would let its host log who views the picture.
    const ok = v === null || (typeof v === "string" && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= 200_000);
    if (!ok) return NextResponse.json({ ok: false, error: "Invalid profile picture." }, { status: 400 });
    patch.avatar_url = v;
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: false, error: "Nothing to update." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(patch)
    .eq("id", user.id)
    .select("id, full_name, phone, avatar_url")
    .maybeSingle();

  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ ok: false, error: "Profile not found." }, { status: 404 });
  return NextResponse.json({ ok: true, profile: data });
}

export async function GET(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      mode: "mock",
      configured: false,
      user: null,
      profile: null,
      school: null,
    });
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  // The sign-in service not answering is not a sign-out: the page keeps the user and tries again.
  if (authError?.name === "AuthRetryableFetchError") return NextResponse.json({ ok: false, error: "Could not reach the server." }, { status: 503 });
  if (authError || !user || (await supportEnded(request, supabase))) {
    return NextResponse.json({
      mode: "supabase",
      configured: true,
      user: null,
      profile: null,
      school: null,
    });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();
  // PGRST116: no such profile. Anything else is a failed request.
  if (profileError && profileError.code !== "PGRST116") return NextResponse.json({ ok: false, error: "Could not load the profile." }, { status: 503 });

  let school = null;
  if (profile?.school_id) {
    const { data: sch } = await supabase
      .from("schools")
      .select(
        "id, slug, name, city, country, principal_email, plan, monthly_fee_pkr, student_limit, status, lockout_mode, accent_color, logo_url, assistant_name, enabled_roles, features, next_invoice_date, trial_ends_at, deleted_at, created_at, campuses(*)"
      )
      .eq("id", profile.school_id)
      .single();
    school = sch ? withBilling(sch, getAppToday()) : sch;
  }

  return NextResponse.json({
    mode: "supabase",
    configured: true,
    user: { id: user.id, email: user.email },
    profile,
    school,
  });
}
