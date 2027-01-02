import { apiError, apiOk, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { matchesMagicBytes } from "@/lib/services/fileType";

const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf" };
const MAX_BYTES = 500 * 1024;

/** The parent's own children. Every read and write below is limited to them. */
async function childIds(parentId: string, schoolId: string) {
  const { data } = await createSupabaseAdminClient().from("parent_students").select("student_id").eq("parent_id", parentId).eq("school_id", schoolId);
  return (data ?? []).map((r) => r.student_id as string);
}

/** Latest proof per challan number, for the parent's children. */
export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["parent"], feature: "fees", allowMockRead: false });
  if (!guard.ok) return guard.response;
  const { id, school_id: schoolId } = guard.profile;
  if (!schoolId) return apiError("No school scope assigned.", 400);
  const kids = await childIds(id, schoolId);
  if (!kids.length) return apiOk({ proofs: [] });
  const { data, error } = await createSupabaseAdminClient()
    .from("fee_payment_proofs")
    .select("status, reason, created_at, fee_challans!inner(challan_no, student_id)")
    .eq("school_id", schoolId)
    .in("fee_challans.student_id", kids)
    .order("created_at");
  if (error) return apiError("Could not load the payment proofs.", 500);
  const latest = new Map<string, { challanNo: string; status: string; reason: string | null }>();
  for (const r of data ?? []) {
    const challanNo = ([r.fee_challans].flat()[0] as { challan_no: string }).challan_no;
    latest.set(challanNo, { challanNo, status: r.status, reason: r.reason });
  }
  return apiOk({ proofs: [...latest.values()] });
}

/** Send (or replace) the proof for one unpaid challan of the parent's child. */
export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["parent"], feature: "fees", allowMockRead: false, requireWritable: true });
  if (!guard.ok) return guard.response;
  const { id, school_id: schoolId } = guard.profile;
  if (!schoolId) return apiError("No school scope assigned.", 400);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const challanNo = String(form?.get("challanNo") ?? "").trim();
  if (!(file instanceof File) || !challanNo) return apiError("Choose a picture or PDF of your payment.", 400);
  if (!EXT[file.type] || file.size <= 0 || file.size > MAX_BYTES) return apiError("Use a picture or PDF of up to 500 KB.", 400);
  const bytes = await file.arrayBuffer();
  if (!matchesMagicBytes(new Uint8Array(bytes.slice(0, 16)), file.type)) return apiError("That file is not a picture or PDF.", 400);

  const db = createSupabaseAdminClient();
  const kids = await childIds(id, schoolId);
  const { data: challan } = kids.length
    ? await db.from("fee_challans").select("id, campus_id, status").eq("school_id", schoolId).eq("challan_no", challanNo).in("student_id", kids).maybeSingle()
    : { data: null };
  if (!challan) return apiError("Fee challan not found.", 404);
  if (challan.status === "Paid") return apiError("This challan is already paid.", 409);

  const path = `${schoolId}/${challan.campus_id}/parent-${crypto.randomUUID()}.${EXT[file.type]}`;
  const up = await db.storage.from("receipts").upload(path, bytes, { contentType: file.type, upsert: false });
  if (up.error) return apiError("Could not upload the file. Please try again.", 500);
  // One waiting proof per challan: a new one replaces it.
  const { data: old } = await db.from("fee_payment_proofs").delete().eq("challan_id", challan.id).eq("status", "pending").select("path");
  const { error } = await db.from("fee_payment_proofs").insert({ school_id: schoolId, campus_id: challan.campus_id, challan_id: challan.id, parent_id: id, path });
  if (error) {
    await db.storage.from("receipts").remove([path]);
    return apiError("Could not save the proof. Please try again.", 500);
  }
  if (old?.length) await db.storage.from("receipts").remove(old.map((o) => o.path as string));
  return apiOk({ challanNo, status: "pending" }, 201);
}
