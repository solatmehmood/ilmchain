import { apiError, apiOk, isUuid, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** Proofs parents sent for this campus that still wait for the accountant. */
export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["accountant", "admin"], feature: "fees", allowMockRead: false });
  if (!guard.ok) return guard.response;
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from("fee_payment_proofs")
    .select("id, path, created_at, fee_challans!inner(challan_no, billing_month, students(full_name, class_name))")
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .eq("status", "pending")
    .order("created_at")
    .limit(100);
  if (error) return apiError("Could not load the payment proofs.", 500);
  const proofs = await Promise.all(
    (data ?? []).map(async (r) => {
      const challan = [r.fee_challans].flat()[0] as unknown as { challan_no: string; billing_month: string; students: { full_name: string; class_name: string } | { full_name: string; class_name: string }[] };
      const student = [challan.students].flat()[0];
      const signed = await db.storage.from("receipts").createSignedUrl(r.path as string, 300);
      return { id: r.id, challanNo: challan.challan_no, month: challan.billing_month, student: student?.full_name ?? "", className: student?.class_name ?? "", sentAt: r.created_at, url: signed.data?.signedUrl ?? null };
    })
  );
  return apiOk({ proofs });
}

/** Reject with a reason the parent can read. Accepting happens by recording the payment. */
export async function PATCH(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["accountant", "admin"], feature: "fees", allowMockRead: false, requireWritable: true });
  if (!guard.ok) return guard.response;
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  const body = await parseJsonBody<{ id?: string; reason?: string }>(request);
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 200) : "";
  if (!body || !isUuid(body.id)) return apiError("Proof not found.", 404);
  if (!reason) return apiError("Write why the proof is rejected.", 400);
  const { data, error } = await createSupabaseAdminClient()
    .from("fee_payment_proofs")
    .update({ status: "rejected", reason, decided_at: new Date().toISOString() })
    .eq("id", body.id!)
    .eq("school_id", schoolId)
    .eq("campus_id", campusId)
    .eq("status", "pending")
    .select("id");
  if (error) return apiError("Could not reject the proof. Please try again.", 500);
  if (!data?.length) return apiError("Proof not found.", 404);
  return apiOk({ id: body.id });
}
