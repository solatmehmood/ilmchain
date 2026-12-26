import {
  apiError,
  apiOk,
  asTrimmedString,
  generateTempPassword,
  isValidEmail,
  parseJsonBody,
  requireApiAuth,
} from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendEmailAndLog } from "@/lib/services/notifyEmail";
import { parentPortalOn } from "@/lib/supabase/guardianLogin";
import { schoolModuleOn } from "@/lib/supabase/schoolFeatures";
import { gradeRank } from "@/lib/utils/gradeRank";
import { UUID_RE } from "@/lib/supabase/schoolExtras";
import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";

/**
 * Sibling links for the caller's campus.
 * `{ student_ids, family_id?, portal?, parent? }` links students into one family (and, with `portal`,
 * gives one parent login access to all of them). `{ assign: { studentId: familyId | null } }` sets
 * family ids directly: `null` unlinks and removes the access that family granted to the child (except ids in
 * `keep`), returning it as `revoked`; Undo sends those pairs back as `restore`. A child's own guardian link
 * (`parent_students.family_id` null) is never removed.
 */

const FAMILY_RE = /^FAM-[A-Z0-9-]{1,24}$/i;

interface Payload {
  student_ids?: unknown;
  family_id?: unknown;
  portal?: unknown;
  sibling_discount?: unknown;
  parent?: { name?: unknown; phone?: unknown; email?: unknown };
  assign?: unknown;
  keep?: unknown;
  restore?: unknown;
}

interface Grant {
  parent_id: string;
  student_id: string;
  family_id: string;
}

export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["admin"], requireWritable: true });
  if (!guard.ok) return guard.response;

  const schoolId = guard.profile.school_id;
  const campusId = guard.profile.campus_id;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  if (!(await schoolModuleOn(guard.supabase, schoolId, "siblings"))) return apiError("Sibling Links is turned off for this school.", 403);

  const body = await parseJsonBody<Payload>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);
  const db = guard.supabase;

  const onCampus = async (ids: string[]) => {
    if (!ids.length || !ids.every((id) => typeof id === "string" && UUID_RE.test(id))) return false;
    const { data, error } = await db.from("students").select("id").eq("school_id", schoolId).eq("campus_id", campusId).in("id", ids);
    return !error && (data ?? []).length === ids.length;
  };
  /** Removes the access these students' current families granted. Runs before family_id is cleared; null on failure. */
  const revoke = async (ids: string[]): Promise<Grant[] | null> => {
    const admin = createSupabaseAdminClient();
    const { data: rows, error } = await db.from("students").select("id, family_id").eq("school_id", schoolId).eq("campus_id", campusId).in("id", ids).not("family_id", "is", null);
    if (error) return null;
    const out: Grant[] = [];
    for (const s of rows ?? []) {
      const { data, error: delErr } = await admin.from("parent_students").delete().eq("school_id", schoolId).eq("student_id", s.id).eq("family_id", s.family_id).select("parent_id, student_id, family_id");
      if (delErr) return null;
      out.push(...((data ?? []) as Grant[]));
    }
    return out;
  };
  const setFamily = async (ids: string[], familyId: string | null) => {
    if (!ids.length) return true;
    const { data, error } = await db.from("students").update({ family_id: familyId }).eq("school_id", schoolId).eq("campus_id", campusId).in("id", ids).select("id");
    return !error && (data ?? []).length === ids.length;
  };

  if (body.assign !== undefined) {
    if (!body.assign || typeof body.assign !== "object" || Array.isArray(body.assign)) return apiError("assign must be an object.", 400);
    const map = body.assign as Record<string, unknown>;
    const ids = Object.keys(map);
    if (!(await onCampus(ids))) return apiError("Student not found on your campus.", 404);
    const groups = new Map<string | null, string[]>();
    for (const id of ids) {
      const f = map[id];
      if (f !== null && (typeof f !== "string" || !FAMILY_RE.test(f))) return apiError("family_id is not valid.", 400);
      groups.set(f, [...(groups.get(f) ?? []), id]);
    }

    const admin = createSupabaseAdminClient();
    const restore = (body.restore === undefined ? [] : body.restore) as Grant[];
    if (!Array.isArray(restore) || restore.length > 200) return apiError("restore must be a list.", 400);
    if (restore.length) {
      const valid = restore.every((g) => g && typeof g.parent_id === "string" && UUID_RE.test(g.parent_id) && typeof g.family_id === "string" && map[g.student_id] === g.family_id);
      if (!valid) return apiError("restore is not valid.", 400);
      const parentIds = [...new Set(restore.map((g) => g.parent_id))];
      const { data: parents, error } = await admin.from("profiles").select("id").eq("school_id", schoolId).eq("role", "parent").eq("is_active", true).in("id", parentIds);
      if (error || (parents ?? []).length !== parentIds.length) return apiError("Parent login not found in your school.", 404);
    }

    const keep = new Set(Array.isArray(body.keep) ? (body.keep as unknown[]) : []);
    const leaving = (groups.get(null) ?? []).filter((id) => !keep.has(id));
    let revoked: Grant[] = [];
    if (leaving.length) {
      const got = await revoke(leaving);
      if (!got) return apiError("Could not remove the parent's access.", 500);
      revoked = got;
    }
    for (const [f, list] of groups) if (!(await setFamily(list, f))) return apiError("Could not save the family links.", 500);
    if (restore.length) {
      const { error } = await admin
        .from("parent_students")
        .upsert(restore.map((g) => ({ parent_id: g.parent_id, student_id: g.student_id, family_id: g.family_id, school_id: schoolId })), { onConflict: "parent_id,student_id", ignoreDuplicates: true });
      if (error) return apiError("Could not restore the parent's access.", 500);
    }
    return apiOk({ updated: ids.length, revoked });
  }

  const ids = Array.isArray(body.student_ids) ? [...new Set(body.student_ids as string[])] : [];
  if (ids.length < 2) return apiError("Pick at least two students to link as siblings.", 400);
  if (!(await onCampus(ids))) return apiError("Student not found on your campus.", 404);

  let familyId = asTrimmedString(body.family_id);
  if (familyId && !FAMILY_RE.test(familyId)) return apiError("family_id is not valid.", 400);
  const editing = Boolean(familyId);
  if (!familyId) familyId = `FAM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  /** Younger children get the campus sibling discount from their next voucher; an existing concession is kept. */
  const discountYounger = async () => {
    if (body.sibling_discount !== true) return true;
    const [{ data: rule, error: ruleErr }, { data: kids, error: kidsErr }] = await Promise.all([
      db.from("discount_rules").select("sibling_second_child_pct").eq("campus_id", campusId).maybeSingle(),
      db.from("students").select("id, full_name, class_name, concession_type").in("id", ids),
    ]);
    if (ruleErr || kidsErr) return false;
    const pct = Number(rule?.sibling_second_child_pct ?? 0);
    const younger = (kids ?? [])
      .sort((a, b) => gradeRank(b.class_name) - gradeRank(a.class_name) || a.full_name.localeCompare(b.full_name))
      .slice(1)
      .filter((k) => (k.concession_type ?? "None") === "None")
      .map((k) => k.id);
    if (!pct || !younger.length) return true;
    const { error } = await db
      .from("students")
      .update({ concession_type: "Sibling", concession_value: pct, concession_unit: "pct" })
      .eq("school_id", schoolId)
      .eq("campus_id", campusId)
      .in("id", younger);
    return !error;
  };

  let login: { email: string; created: boolean; tempPassword?: string; emailStatus?: unknown } | null = null;
  // Parent portal off: the children are linked as siblings, but no login is made or sent.
  if (body.portal === true && (await parentPortalOn(schoolId))) {
    const name = asTrimmedString(body.parent?.name).slice(0, 120);
    const phone = asTrimmedString(body.parent?.phone);
    const email = asTrimmedString(body.parent?.email).toLowerCase();
    if (!name || !isValidEmail(email)) return apiError("Add the parent's name and a valid email for the shared login.", 400);
    if (!phone || !isValidPhone(phone)) return apiError(PHONE_ERROR, 400);

    const admin = createSupabaseAdminClient();
    const { data: existing, error: findErr } = await admin.from("profiles").select("id, role, school_id, is_active").eq("email", email).maybeSingle();
    if (findErr) return apiError("Could not check the login email.", 500);
    if (existing && (existing.role !== "parent" || existing.school_id !== schoolId || !existing.is_active)) {
      return apiError("That email already belongs to another Ilmchain account. Use a different login email.", 409);
    }

    let parentId = existing?.id as string | undefined;
    let tempPassword: string | undefined;
    if (!parentId) {
      tempPassword = generateTempPassword();
      const { data: authUser, error: authErr } = await admin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { full_name: name, role: "parent" },
      });
      if (authErr || !authUser.user) return apiError("Could not create the parent login. The email may already be in use.", 409);
      parentId = authUser.user.id;
      const { error: profErr } = await admin.from("profiles").insert({
        id: parentId,
        school_id: schoolId,
        campus_id: campusId,
        role: "parent",
        full_name: name,
        email,
        phone: phone.slice(0, 40),
        title: "Parent / Guardian",
        must_change_password: false,
        is_active: true,
      });
      if (profErr) {
        await admin.auth.admin.deleteUser(parentId);
        return apiError("Could not create the parent login.", 500);
      }
    }

    const { error: linkErr } = await admin
      .from("parent_students")
      .upsert(ids.map((id) => ({ parent_id: parentId, student_id: id, school_id: schoolId, family_id: familyId })), { onConflict: "parent_id,student_id", ignoreDuplicates: true });
    if (linkErr) {
      if (tempPassword) {
        await admin.from("profiles").delete().eq("id", parentId);
        await admin.auth.admin.deleteUser(parentId);
      }
      return apiError("Could not link the children to the parent login.", 500);
    }

    // Access granted by an earlier family of these children moves to this one; own-guardian rows stay untagged.
    const { error: tagErr } = await admin.from("parent_students").update({ family_id: familyId }).eq("school_id", schoolId).eq("parent_id", parentId).in("student_id", ids).not("family_id", "is", null);
    if (tagErr) return apiError("Could not link the children to the parent login.", 500);
    if (editing) {
      // The family login changed: the previous one loses what this family gave it.
      const { error: oldErr } = await admin.from("parent_students").delete().eq("school_id", schoolId).eq("family_id", familyId).neq("parent_id", parentId);
      if (oldErr) return apiError("Could not remove the previous parent login's access.", 500);
    }

    login = { email, created: Boolean(tempPassword) };
    if (tempPassword) {
      const { data: school } = await admin.from("schools").select("name, slug").eq("id", schoolId).single();
      login.tempPassword = tempPassword;
      login.emailStatus = await sendEmailAndLog({
        to: email,
        eventType: "credentials",
        schoolId,
        campusId,
        schoolName: school?.name ?? "Ilmchain School",
        payload: {
          recipientName: name,
          roleLabel: "Parent / Guardian",
          loginUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://ilmchain.com"}/${school?.slug ?? ""}/login`,
          email,
          tempPassword,
        },
      });
    }
  }

  if (editing) {
    const { data: members } = await db.from("students").select("id").eq("school_id", schoolId).eq("campus_id", campusId).eq("family_id", familyId);
    const dropped = (members ?? []).map((m) => m.id as string).filter((id) => !ids.includes(id));
    if (dropped.length && !(await revoke(dropped))) return apiError("Could not remove the parent's access.", 500);
    if (!(await setFamily(dropped, null))) return apiError("Could not save the family links.", 500);
  }
  if (!(await setFamily(ids, familyId))) return apiError("Could not save the family links.", 500);
  if (!(await discountYounger())) return apiError("Siblings linked, but the sibling discount could not be applied.", 500);

  return apiOk({ family_id: familyId, login }, 201);
}
