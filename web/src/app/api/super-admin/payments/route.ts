import { apiError, apiOk, fetchAllRows, requireApiAuth } from "@/lib/supabase/apiGuard";
import type { SchoolPayment } from "@/lib/config/payments";

export async function GET() {
  const guard = await requireApiAuth({ allowedRoles: ["superadmin"], allowMockRead: false });
  if (!guard.ok) return guard.response;
  const db = guard.supabase;
  if (!db) return apiOk({ payments: [] });
  const { data, error } = await fetchAllRows<SchoolPayment>((from, to) =>
    db.from("school_payments")
      .select("id, school_id, school_name, amount_pkr, method, reference, paid_on, period_due, next_due, has_proof")
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, to)
  );
  if (error) return apiError(error.message, 500);
  return apiOk({ payments: data ?? [] });
}
