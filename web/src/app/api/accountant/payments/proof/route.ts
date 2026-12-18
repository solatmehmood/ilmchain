import { apiError, apiOk, parseJsonBody, requireApiAuth } from "@/lib/supabase/apiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateProofPath } from "@/lib/services/paymentProof";

const BUCKET = "receipts";
const RECEIPT_RE = /^RC[P]?-[0-9A-Za-z-]{1,40}$/;

/** Finds the payment by receipt number inside the caller's school (and campus, except for group). */
async function findPayment(
  db: ReturnType<typeof createSupabaseAdminClient>,
  schoolId: string,
  campusId: string | null,
  receiptNo: string
) {
  let q = db.from("fee_payments").select("id, campus_id, proof_path").eq("school_id", schoolId).eq("receipt_no", receiptNo);
  if (campusId) q = q.eq("campus_id", campusId);
  const { data } = await q.maybeSingle();
  return data as { id: string; campus_id: string; proof_path: string | null } | null;
}

/** Attach (or replace) the proof of a payment: the file was already uploaded through /api/storage/upload (bucket receipts). */
export async function POST(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["accountant", "admin"], feature: "fees", allowMockRead: false, requireWritable: true });
  if (!guard.ok) return guard.response;
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);

  const body = await parseJsonBody<{ receipt_no?: string; path?: string }>(request);
  if (!body) return apiError("Invalid JSON payload.", 400);
  const receiptNo = typeof body.receipt_no === "string" ? body.receipt_no.trim() : "";
  if (!RECEIPT_RE.test(receiptNo)) return apiError("Invalid receipt number.", 400);
  const path = typeof body.path === "string" ? body.path : "";
  if (!validateProofPath(path, schoolId, campusId)) return apiError("That file does not belong to your campus.", 400);

  const db = createSupabaseAdminClient();
  const pay = await findPayment(db, schoolId, campusId, receiptNo);
  if (!pay) return apiError("Payment not found on your campus.", 404);

  const slash = path.lastIndexOf("/");
  const { data: found } = await db.storage.from(BUCKET).list(path.slice(0, slash), { search: path.slice(slash + 1), limit: 5 });
  if (!found?.some((f) => f.name === path.slice(slash + 1))) return apiError("Uploaded file not found. Upload it again.", 400);

  // A file belongs to one payment only: sharing it would let removing one proof delete the other's file.
  const { data: owner } = await db.from("fee_payments").select("id").eq("school_id", schoolId).eq("proof_path", path).neq("id", pay.id).limit(1).maybeSingle();
  if (owner) return apiError("That file is already attached to another payment. Upload it again.", 409);

  const { error } = await db.from("fee_payments").update({ proof_path: path }).eq("id", pay.id).eq("school_id", schoolId).eq("campus_id", campusId);
  if (error?.code === "23505") return apiError("That file is already attached to another payment. Upload it again.", 409);
  if (error) return apiError("Could not attach the proof. Please try again.", 500);
  if (pay.proof_path && pay.proof_path !== path) await db.storage.from(BUCKET).remove([pay.proof_path]);
  return apiOk({ receipt_no: receiptNo, attached: true });
}

/** A 5-minute signed link to the proof, or url:null when the payment has none. */
export async function GET(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["accountant", "admin", "group"], feature: "fees", allowMockRead: true });
  if (!guard.ok) return guard.response;
  if (guard.mode === "mock") return apiOk({ mode: "mock", url: null });
  const { school_id: schoolId, campus_id: campusId, role } = guard.profile;
  if (!schoolId || (role !== "group" && !campusId)) return apiError("Campus scope missing.", 403);

  const receiptNo = (new URL(request.url).searchParams.get("receiptNo") ?? "").trim();
  if (!RECEIPT_RE.test(receiptNo)) return apiError("Invalid receipt number.", 400);

  const db = createSupabaseAdminClient();
  const pay = await findPayment(db, schoolId, role === "group" ? null : campusId, receiptNo);
  if (!pay) return apiError("Payment not found.", 404);
  if (!pay.proof_path) return apiOk({ url: null });
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(pay.proof_path, 300);
  if (error || !data?.signedUrl) return apiError("Could not open the proof. Please try again.", 500);
  return apiOk({ url: data.signedUrl, expiresInSec: 300 });
}

export async function DELETE(request: Request) {
  const guard = await requireApiAuth({ allowedRoles: ["accountant", "admin"], feature: "fees", allowMockRead: false, requireWritable: true });
  if (!guard.ok) return guard.response;
  const { school_id: schoolId, campus_id: campusId } = guard.profile;
  if (!schoolId || !campusId) return apiError("Campus scope missing.", 403);
  const receiptNo = (new URL(request.url).searchParams.get("receiptNo") ?? "").trim();
  if (!RECEIPT_RE.test(receiptNo)) return apiError("Invalid receipt number.", 400);

  const db = createSupabaseAdminClient();
  const pay = await findPayment(db, schoolId, campusId, receiptNo);
  if (!pay) return apiError("Payment not found on your campus.", 404);
  if (!pay.proof_path) return apiOk({ removed: false });
  const { error } = await db.from("fee_payments").update({ proof_path: null }).eq("id", pay.id).eq("school_id", schoolId).eq("campus_id", campusId);
  if (error) return apiError("Could not remove the proof. Please try again.", 500);
  await db.storage.from(BUCKET).remove([pay.proof_path]);
  return apiOk({ removed: true });
}
