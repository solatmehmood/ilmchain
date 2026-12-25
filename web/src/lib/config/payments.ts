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
