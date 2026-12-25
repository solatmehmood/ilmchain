import { fromDbId } from "@/lib/supabase/idMap";
import type { School, SchoolInvoice } from "@/lib/types/domain";
export const PAYMENT_METHODS_RECEIVED = ["Bank Transfer", "Mobile Wallet", "Cash", "Cheque", "Card"] as const;

export interface SchoolPayment {
  id: string;
  school_id: string | null;
  school_name: string;
  amount_pkr: number;
  method: string;
  reference: string | null;
  paid_on: string;
  period_due: string;
  next_due: string;
  has_proof: boolean;
}
export type NewPayment = Pick<SchoolPayment, "amount_pkr" | "method" | "reference" | "paid_on"> & { proof: string | null };

/** Largest screenshot stored (characters of the data URL, about 1 MB of image). */
export const MAX_PROOF_CHARS = 1_400_000;

/** Live rows are real money: each recorded payment, plus the amount an overdue or locked school still owes. */
export function liveInvoices(school: School, payments: SchoolPayment[]): SchoolInvoice[] {
  const rows: SchoolInvoice[] = payments
    .filter((p) => p.school_id && fromDbId(p.school_id) === school.id)
    .map((p) => ({ id: p.id, period: p.paid_on.slice(0, 7), issued: p.period_due, amount: p.amount_pkr, paidOn: p.paid_on }));
  if ((school.status === "Grace" || school.status === "Locked") && school.nextInvoiceDate) {
    const period = school.nextInvoiceDate.slice(0, 7);
    rows.push({ id: `${school.id}-due`, period, issued: school.nextInvoiceDate, amount: school.monthlyFeePKR });
  }
  return rows;
}
