import {
  apiError,
  apiOk,
  asTrimmedString,
  isValidEmail,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";

interface CampusProfileMeta {
  motto?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
}

interface UpdateBrandingPayload {
  name?: unknown;
  logo_url?: unknown;
  accent_color?: unknown;
  profile?: unknown;
}

const profileKeyFor = (schoolId: string, campusId?: string | null) =>
  campusId ? `campus_profile:${schoolId}:${campusId}` : `campus_profile:${schoolId}`;

export async function GET() {
  const guard = await requireApiAuth({
    allowedRoles: ["admin", "group"],
    allowMockRead: true,
  });
  if (!guard.ok) return guard.response;

  if (guard.mode === "mock") {
    return apiOk({ mode: "mock", profile: {} });
  }

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 403);

  const adminClient = createSupabaseAdminClient();
  const [{ data: school }, { data: setting, error: setErr }] = await Promise.all([
    adminClient.from("schools").select("id, name, logo_url, accent_color").eq("id", schoolId).maybeSingle(),
    adminClient
      .from("platform_settings")
      .select("value")
      .eq("key", profileKeyFor(schoolId, guard.profile.campus_id))
      .maybeSingle(),
  ]);

  const profile =
    !setErr && setting?.value && typeof setting.value === "object" && !Array.isArray(setting.value)
      ? (setting.value as CampusProfileMeta)
      : {};

  return apiOk({
    mode: "supabase",
    school: school ?? null,
    profile,
  });
}

export async function PATCH(request: Request) {
  const guard = await requireApiAuth({
    allowedRoles: ["admin", "group"],
    allowMockRead: false,
    requireWritable: true,
  });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  if (!schoolId) return apiError("No school scope assigned.", 403);

  const body = await parseJsonBody<UpdateBrandingPayload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);

  const schoolPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (body.name !== undefined) {
    if (guard.profile.role === "admin") return apiError("Only the School Owner can change the school name.", 403);
    const name = asTrimmedString(body.name);
    if (!name) return apiError("School name cannot be empty.", 400);
    schoolPatch.name = name.slice(0, 120);
  }

  if (body.logo_url !== undefined) {
    if (body.logo_url === null || body.logo_url === "") {
      schoolPatch.logo_url = null;
    } else {
      const rawLogo = asTrimmedString(body.logo_url);
      if (
        (rawLogo.startsWith("https://") ||
          rawLogo.startsWith("http://") ||
          rawLogo.startsWith("data:image/")) &&
        rawLogo.length <= 450_000
      ) {
        schoolPatch.logo_url = rawLogo;
      } else {
        return apiError("Invalid logo image.", 400);
      }
    }
  }

  if (body.accent_color !== undefined) {
    const color = asTrimmedString(body.accent_color);
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
      return apiError("accent_color must be a 6-digit hex color.", 400);
    }
    schoolPatch.accent_color = color;
  }

  let profileClean: CampusProfileMeta | null = null;
  if (body.profile && typeof body.profile === "object" && !Array.isArray(body.profile)) {
    const raw = body.profile as Record<string, unknown>;
    const next: CampusProfileMeta = {};
    if (raw.motto !== undefined) next.motto = asTrimmedString(raw.motto).slice(0, 200);
    if (raw.address !== undefined) next.address = asTrimmedString(raw.address).slice(0, 240);
    if (raw.phone !== undefined) {
      const phone = asTrimmedString(raw.phone);
      if (!isValidPhone(phone)) return apiError(PHONE_ERROR, 400);
      next.phone = phone;
    }
    if (raw.email !== undefined) {
      const email = asTrimmedString(raw.email);
      if (email && !isValidEmail(email)) return apiError("Enter a valid school email address.", 400);
      next.email = email.slice(0, 120);
    }
    if (raw.website !== undefined) next.website = asTrimmedString(raw.website).slice(0, 160);
    if (Object.keys(next).length > 0) profileClean = next;
  }

  const hasSchoolUpdate = Object.keys(schoolPatch).length > 1;
  if (!hasSchoolUpdate && !profileClean) {
    return apiError("No valid branding or profile fields provided.", 400);
  }

  const adminClient = createSupabaseAdminClient();
  let updatedSchool: Record<string, unknown> | null = null;

  if (hasSchoolUpdate) {
    const { data, error } = await adminClient
      .from("schools")
      .update(schoolPatch)
      .eq("id", schoolId)
      .select("id, name, logo_url, accent_color")
      .single();
    if (error) return apiError(error.message, 500);
    updatedSchool = data;
  }

  if (profileClean) {
    const key = profileKeyFor(schoolId, guard.profile.campus_id);
    const { data: existing } = await adminClient
      .from("platform_settings")
      .select("value")
      .eq("key", key)
      .maybeSingle();
    const merged = {
      ...(existing?.value && typeof existing.value === "object" && !Array.isArray(existing.value)
        ? (existing.value as Record<string, unknown>)
        : {}),
      ...profileClean,
    };
    const { error: setErr } = await adminClient
      .from("platform_settings")
      .upsert(
        { key, value: merged, updated_at: new Date().toISOString() },
        { onConflict: "key" }
      );
    if (setErr && setErr.code !== "42P01" && setErr.code !== "PGRST205") {
      return apiError(setErr.message, 500);
    }
    profileClean = merged as CampusProfileMeta;
  }

  return apiOk({ school: updatedSchool, profile: profileClean });
}
