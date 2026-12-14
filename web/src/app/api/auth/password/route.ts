import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv, isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { asTrimmedString, parseJsonBody } from "@/lib/supabase/apiGuard";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured in .env.local yet." },
      { status: 503 }
    );
  }

  const body = await parseJsonBody<{ currentPassword?: unknown; newPassword?: unknown }>(request);
  const currentPassword = asTrimmedString(body?.currentPassword);
  const newPassword = asTrimmedString(body?.newPassword);
  if (newPassword.length < 8 || newPassword.length > 128) {
    return NextResponse.json(
      { ok: false, error: "Password must be between 8 and 128 characters." },
      { status: 400 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401 }
    );
  }

  // Check the current password on a throwaway client so the caller's session cookies are untouched.
  const { url, anonKey } = getSupabasePublicEnv();
  const verifier = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: verifyErr } = currentPassword
    ? await verifier.auth.signInWithPassword({ email: user.email ?? "", password: currentPassword })
    : { error: new Error("missing") };
  if (verifyErr) {
    return NextResponse.json({ ok: false, error: "Your current password is not correct." }, { status: 400 });
  }
  if (currentPassword === newPassword) {
    return NextResponse.json({ ok: false, error: "Choose a password different from the current one." }, { status: 400 });
  }

  const { error: updateErr } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (updateErr) {
    return NextResponse.json(
      { ok: false, error: updateErr.message },
      { status: 400 }
    );
  }

  // Clear must_change_password via server-only admin client (self-update is blocked by enforce_profile_guards)
  const adminClient = createSupabaseAdminClient();
  const { error: profileErr } = await adminClient
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", user.id);

  if (profileErr) {
    return NextResponse.json(
      { ok: false, error: profileErr.message },
      { status: 500 }
    );
  }

  const done = NextResponse.json({ ok: true });
  // The middleware caches must_change_password for 45s; drop it so the portal opens straight away.
  done.cookies.delete("ilm_mw_v");
  return done;
}
