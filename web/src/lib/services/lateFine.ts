import { nextDueDate } from "./installments.ts";

type Voucher = { total: number; paid: number; fine: number; dueDate: string; installments?: { dueDate: string }[] | null };

/** The late fine still to be added to an overdue balance: once per voucher, from the day after the next unpaid part's date. */
export const lateFineDue = (c: Voucher, lateFine: number, today: string) =>
  !c.fine && c.total > c.paid && today > nextDueDate(c, c.total) ? lateFine : 0;
