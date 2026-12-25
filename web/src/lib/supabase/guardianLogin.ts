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
