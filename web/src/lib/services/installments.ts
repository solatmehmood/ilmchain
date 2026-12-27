/** Installment plans: parts follow the voucher total; money already paid settles the earliest parts first. */
type Planned = { installments?: { dueDate: string }[] | null; paid: number; dueDate: string };

export function planParts(c: Planned, total: number) {
  const plan = c.installments && c.installments.length > 1 ? c.installments : null;
  if (!plan) return null;
  let paidLeft = c.paid;
  const part = Math.floor(total / plan.length);
  return plan.map((ins, i) => {
    const amount = i === plan.length - 1 ? total - part * (plan.length - 1) : part;
    const settled = Math.min(amount, paidLeft);
    paidLeft -= settled;
    return { dueDate: ins.dueDate, amount, settled };
  });
}

/** The date money is next owed: the first unpaid part's, else the voucher's. */
export const nextDueDate = (c: Planned, total: number) => planParts(c, total)?.find((p) => p.settled < p.amount)?.dueDate ?? c.dueDate;
