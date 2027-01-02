import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** A recorded payment answers the parent's waiting proof; the file becomes that payment's proof. Never throws. */
export async function acceptWaitingProof(schoolId: string, challanId: string, receiptNo: string) {
  try {
    const db = createSupabaseAdminClient();
    const { data } = await db
      .from("fee_payment_proofs")
      .update({ status: "accepted", decided_at: new Date().toISOString() })
      .eq("school_id", schoolId)
      .eq("challan_id", challanId)
      .eq("status", "pending")
      .select("path");
    if (data?.[0]) await db.from("fee_payments").update({ proof_path: data[0].path }).eq("school_id", schoolId).eq("receipt_no", receiptNo).is("proof_path", null);
  } catch (e) {
    console.error("Could not close the payment proof", (e as Error).message);
  }
}
