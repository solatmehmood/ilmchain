import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { signOutScope } from "@/lib/support/host";
import { sessionIdOf } from "@/lib/support/server";

export async function POST(request: Request) {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const scope = signOutScope(request.headers.get("host"));
    if (scope) {
      const { data } = await supabase.auth.getSession();
      const sid = data.session ? sessionIdOf(data.session.access_token) : null;
      if (sid) await createSupabaseAdminClient().from("support_sessions").update({ ended_at: new Date().toISOString() }).eq("session_id", sid).is("ended_at", null);
    }
    await supabase.auth.signOut(scope);
  }
  const res = NextResponse.json({ ok: true });
  // Drop the middleware verification cache so the old session cannot open a portal page after sign-out.
  res.cookies.delete("ilm_mw_v");
  return res;
}
