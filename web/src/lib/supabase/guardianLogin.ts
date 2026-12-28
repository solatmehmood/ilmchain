import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateTempPassword } from "@/lib/supabase/apiGuard";
import { sendEmailAndLog } from "@/lib/services/notifyEmail";

export interface GuardianLogin {
  guardianId: string;
  reusedExisting: boolean;
  email: string;
  tempPassword?: string;
  emailStatus?: Awaited<ReturnType<typeof sendEmailAndLog>> | null;
}

/** False when the Super Admin has turned the Parent portal off: then no login is made and nothing is sent. */
export async function parentPortalOn(schoolId: string): Promise<boolean> {
  const { data } = await createSupabaseAdminClient().from("schools").select("enabled_roles").eq("id", schoolId).single();
  return (data?.enabled_roles as Record<string, unknown> | null)?.parent !== false;
}

/** Link a student to the guardian's parent login, creating it (and e-mailing the password) if there is none. */
export async function provisionGuardian(a: {
  schoolId: string;
  campusId: string;
  studentId: string;
  name: string;
  email: string;
  phone: string;
}): Promise<{ login: GuardianLogin } | { error: string }> {
  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("profiles")
    .select("id")
    .eq("school_id", a.schoolId)
    .eq("email", a.email)
    .eq("role", "parent")
    .maybeSingle();

  let parentId: string | null = existing?.id ?? null;
  let tempPassword: string | undefined;
  const undo = async () => {
    if (!tempPassword || !parentId) return;
    await admin.from("profiles").delete().eq("id", parentId);
    await admin.auth.admin.deleteUser(parentId);
  };

  if (!parentId) {
    const password = generateTempPassword();
    const { data: authUser, error } = await admin.auth.admin.createUser({
      email: a.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: a.name, role: "parent" },
    });
    if (error || !authUser.user) return { error: `Guardian login could not be created: ${error?.message ?? "unknown error"}` };
    parentId = authUser.user.id;
    tempPassword = password;
    const { error: profErr } = await admin.from("profiles").insert({
      id: parentId,
      school_id: a.schoolId,
      campus_id: a.campusId,
      role: "parent",
      full_name: a.name.slice(0, 120),
      email: a.email,
      phone: a.phone.slice(0, 40),
      title: "Parent / Guardian",
      must_change_password: false,
      is_active: true,
    });
    if (profErr) {
      await admin.auth.admin.deleteUser(parentId);
      return { error: `Guardian profile creation failed: ${profErr.message}` };
    }
  }

  const { error: linkErr } = await admin
    .from("parent_students")
    .insert({ parent_id: parentId, student_id: a.studentId, school_id: a.schoolId });
  if (linkErr) {
    await undo();
    return { error: `Failed to link guardian to student: ${linkErr.message}` };
  }

  let emailStatus: GuardianLogin["emailStatus"] = null;
  if (tempPassword) {
    const { data: school } = await admin.from("schools").select("name, slug").eq("id", a.schoolId).single();
    emailStatus = await sendEmailAndLog({
      to: a.email,
      eventType: "credentials",
      schoolId: a.schoolId,
      campusId: a.campusId,
      schoolName: school?.name ?? "Ilmchain School",
      payload: {
        recipientName: a.name,
        roleLabel: "Parent / Guardian",
        loginUrl: `${process.env.NEXT_PUBLIC_APP_URL || "https://ilmchain.com"}/${school?.slug ?? ""}/login`,
        email: a.email,
        tempPassword,
      },
    });
  }
  return { login: { guardianId: parentId!, reusedExisting: !tempPassword, email: a.email, ...(tempPassword ? { tempPassword, emailStatus } : {}) } };
}

const EMAIL_TAKEN = "That email is already used by another account.";
const CHANGE_FAILED = "Could not change the parent's login email.";

export interface GuardianEmailChange {
  /** The student has no parent login yet: the caller creates one after saving. */
  needsLogin: boolean;
  /** Puts the login and the siblings back when the student's own save fails. */
  undo: () => Promise<void>;
}

/**
 * School Admin changes a student's guardian e-mail. A parent login follows it, and so do the siblings
 * on that login who carry the old address. The student's own row is saved by the caller.
 */
export async function changeGuardianEmail(a: {
  schoolId: string;
  studentId: string;
  oldEmail: string;
  newEmail: string;
}): Promise<GuardianEmailChange | { error: string; status: number }> {
  const admin = createSupabaseAdminClient();
  const nothing = async () => {};
  const failed = { error: CHANGE_FAILED, status: 500 };

  const { data: links, error: linkErr } = await admin.from("parent_students").select("parent_id").eq("school_id", a.schoolId).eq("student_id", a.studentId);
  if (linkErr) return failed;
  let parents: Array<{ id: string; email: string }> = [];
  if (links?.length) {
    const { data, error } = await admin.from("profiles").select("id, email").eq("role", "parent").in("id", links.map((l) => l.parent_id));
    if (error) return failed;
    parents = data ?? [];
  }

  const { data: owner, error: ownerErr } = a.newEmail
    ? await admin.from("profiles").select("id, role, school_id, is_active").eq("email", a.newEmail).maybeSingle()
    : { data: null, error: null };
  if (ownerErr) return failed;

  if (!parents.length) {
    // A parent of this school with that address is linked, as on admission. Anyone else's address is refused.
    if (owner && (owner.role !== "parent" || owner.school_id !== a.schoolId || !owner.is_active)) return { error: EMAIL_TAKEN, status: 409 };
    return { needsLogin: Boolean(a.newEmail), undo: nothing };
  }

  const parent = parents.length === 1 ? parents[0] : parents.find((p) => p.email.toLowerCase() === a.oldEmail);
  if (!parent) return { error: "This student has more than one parent login, so the email cannot be changed here.", status: 409 };
  if (!a.newEmail) return { error: "This email is the parent's login, so it cannot be removed. Enter a different email.", status: 409 };
  const loginEmail = parent.email.toLowerCase();
  if (loginEmail === a.newEmail) return { needsLogin: false, undo: nothing };
  if (owner && owner.id !== parent.id) return { error: EMAIL_TAKEN, status: 409 };

  // Siblings may be on another campus; another guardian's address is left alone.
  const { data: kids, error: kidsErr } = await admin.from("parent_students").select("student_id, students(guardian_email)").eq("school_id", a.schoolId).eq("parent_id", parent.id);
  if (kidsErr) return failed;
  const siblings = (kids ?? []).filter((k) => {
    const s = (Array.isArray(k.students) ? k.students[0] : k.students) as { guardian_email: string | null } | null;
    return k.student_id !== a.studentId && s?.guardian_email?.toLowerCase() === loginEmail;
  }).map((k) => k.student_id as string);

  const { error: authErr } = await admin.auth.admin.updateUserById(parent.id, { email: a.newEmail, email_confirm: true });
  if (authErr) return authErr.code === "email_exists" ? { error: EMAIL_TAKEN, status: 409 } : failed;

  const write = async (email: string) => {
    const profile = await admin.from("profiles").update({ email }).eq("id", parent.id);
    const rows = siblings.length ? await admin.from("students").update({ guardian_email: email }).eq("school_id", a.schoolId).in("id", siblings) : null;
    return !profile.error && !rows?.error;
  };
  const undo = async () => {
    await admin.auth.admin.updateUserById(parent.id, { email: loginEmail, email_confirm: true });
    await write(loginEmail);
  };
  if (!(await write(a.newEmail))) {
    await undo();
    return failed;
  }
  return { needsLogin: false, undo };
}
