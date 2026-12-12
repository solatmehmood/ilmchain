"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  DiscountRuleConfig,
  ExtraChargeItem,
  FeeChallan,
  FeeDiscountType,
  FeePayment,
  InstallmentPlanItem,
  Student,
} from "@/lib/types/domain";
import { MOCK_CHALLANS, MOCK_STUDENTS } from "@/lib/services/mockData";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";
import { apiSaveRules } from "./adminApi";
import {
  apiAddActivity,
  apiCustomizeChallan,
  apiFetchAccountant,
  apiGenerateChallans,
  apiRecordPayment,
  apiRemoveActivity,
  apiSaveFeeStructure,
} from "./accountantApi";

export interface ClassFeeRule {
  grade: string;
  tuition: number;
  activity: number;
  computer: number;
}

export interface MonthlyActivityRule {
  id: string;
  month: string; // "2026-12"
  className: string; // "All" or e.g. "Class One-A"
  label: string;
  amount: number;
}

const INITIAL_CLASS_FEES: ClassFeeRule[] = [
  { grade: "Nursery", tuition: 11000, activity: 1500, computer: 0 },
  { grade: "Prep", tuition: 12000, activity: 1500, computer: 0 },
  { grade: "Class One", tuition: 14000, activity: 1500, computer: 1000 },
  { grade: "Class Two", tuition: 14500, activity: 1500, computer: 1000 },
];

const INITIAL_DISCOUNT_RULES: DiscountRuleConfig = {
  school_id: "sch-1",
  campus_id: "cmp-1",
  siblingSecondChildPct: 10,
  siblingThirdPlusPct: 15,
  teacherChildPct: 50,
  meritDefaultPct: 15,
  referenceDefaultPct: 10,
  referenceMaxPct: 25,
  customMaxPct: 30,
  requireReasonForCustomAndRef: true,
};

const INITIAL_CHALLANS: FeeChallan[] = [
  {
    ...MOCK_CHALLANS[0],
    discountType: "Sibling",
    discountReason: "Family ID FAM-101",
    extraCharges: [],
  },
  {
    ...MOCK_CHALLANS[1],
    discountType: "Sibling",
    discountReason: "Family ID FAM-101",
    extraCharges: [],
  },
  {
    ...MOCK_CHALLANS[2],
    discountType: "None",
    extraCharges: [],
  },
  {
    id: "CH-2612-03",
    school_id: "sch-1",
    campus_id: "cmp-1",
    session_id: "ses-2026-27",
    student_id: "ST-2603",
    month: "2026-12",
    dueDate: "2026-12-10",
    tuition: 14000,
    activity: 1500,
    computer: 1000,
    extraCharges: [],
    discountType: "Merit",
    discountReason: "Top Term 1 Score",
    discountAmount: 2100,
    fine: 0,
    paid: 14400,
    status: "Paid",
  },
  {
    id: "CH-2612-04",
    school_id: "sch-1",
    campus_id: "cmp-1",
    session_id: "ses-2026-27",
    student_id: "ST-2604",
    month: "2026-12",
    dueDate: "2026-12-10",
    tuition: 11000,
    activity: 1500,
    computer: 0,
    extraCharges: [],
    discountType: "Sibling",
    discountReason: "Family ID FAM-101",
    discountAmount: 1100,
    fine: 0,
    paid: 0,
    status: "Unpaid",
  },
];

export const INITIAL_PAYMENTS: FeePayment[] = [
  {
    id: "RC-10041",
    school_id: "sch-1",
    campus_id: "cmp-1",
    session_id: "ses-2026-27",
    challan_id: "CH-2611-01",
    student_id: "ST-2601",
    date: "2026-11-08",
    amount: 15100,
    method: "Bank Transfer",
  },
  {
    id: "RC-10042",
    school_id: "sch-1",
    campus_id: "cmp-1",
    session_id: "ses-2026-27",
    challan_id: "CH-2612-02",
    student_id: "ST-2602",
    date: "2026-12-04",
    amount: 8000,
    method: "Cash",
  },
  {
    id: "RC-10043",
    school_id: "sch-1",
    campus_id: "cmp-1",
    session_id: "ses-2026-27",
    challan_id: "CH-2612-03",
    student_id: "ST-2603",
    date: "2026-12-06",
    amount: 14400,
    method: "Online (1Link)",
  },
];

export function challanExtraTotal(c: FeeChallan): number {
  return (c.extraCharges ?? []).reduce((a, x) => a + x.amount, 0);
}

export function challanTotal(c: FeeChallan): number {
  return Math.max(
    0,
    c.tuition +
      c.activity +
      c.computer +
      challanExtraTotal(c) -
      c.discountAmount +
      c.fine
  );
}

export function challanBalance(c: FeeChallan): number {
  return Math.max(0, challanTotal(c) - c.paid);
}

function deriveStatus(c: FeeChallan): FeeChallan["status"] {
  const tot = challanTotal(c);
  if (c.paid >= tot) return "Paid";
  if (c.paid > 0) return "Partial";
  if (c.dueDate < "2026-12-08") return "Overdue";
  return "Unpaid";
}

function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

interface AccountantContextValue {
  students: Student[];
  classFees: ClassFeeRule[];
  discountRules: DiscountRuleConfig;
  lateFinePKR: number;
  monthlyActivities: MonthlyActivityRule[];
  challans: FeeChallan[];
  payments: FeePayment[];
  remindedIds: Record<string, string>;
  updateClassFee: (grade: string, patch: Omit<ClassFeeRule, "grade">) => void;
  updateDiscountRules: (
    patch: Partial<DiscountRuleConfig>,
    nextLateFine?: number
  ) => void;
  addMonthlyActivity: (input: Omit<MonthlyActivityRule, "id">) => number;
  removeMonthlyActivity: (id: string) => void;
  generateBulkChallans: (input: {
    month: string;
    dueDate: string;
    grades: string[];
    applyDiscounts: boolean;
    extraLabel?: string;
    extraAmount?: number;
  }) => number;
  customizeChallan: (
    challanId: string,
    patch: {
      discountType: FeeDiscountType;
      discountAmount: number;
      discountReason: string;
      extraCharges: ExtraChargeItem[];
      installmentCount: 1 | 2 | 3;
    }
  ) => void;
  recordPayment: (input: {
    challan_id: string;
    amount: number;
    method: FeePayment["method"];
    date: string;
  }) => FeePayment | null;
  markReminded: (studentId: string) => void;
  getStudent: (studentId: string) => Student | undefined;
}

const AD_RULES_KEY = "ilmchain_ad_discount_rules_v1";

const AccountantContext = createContext<AccountantContextValue | null>(null);

export function AccountantProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [classFees, setClassFees] = useState<ClassFeeRule[]>(INITIAL_CLASS_FEES);
  const [discountRules, setDiscountRules] = useState<DiscountRuleConfig>(
    INITIAL_DISCOUNT_RULES
  );
  const [lateFinePKR, setLateFinePKR] = useState<number>(500);
  const [monthlyActivities, setMonthlyActivities] = useState<
    MonthlyActivityRule[]
  >([]);
  const [challans, setChallans] = useState<FeeChallan[]>(INITIAL_CHALLANS);
  const [payments, setPayments] = useState<FeePayment[]>(INITIAL_PAYMENTS);
  const [remindedIds, setRemindedIds] = useState<Record<string, string>>({});

  const [students, setStudents] = useState<Student[]>(MOCK_STUDENTS);
  const { session } = useAuth();
  const backend = isSupabaseConfigured();
  const dbIdsRef = useRef<Record<string, string>>({});
  const classIdsRef = useRef<Record<string, string>>({});
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const pendingRef = useRef(0);

  // Supabase mode: the database is the source of truth.
  const syncFromDb = useCallback(async () => {
    try {
      const snap = await apiFetchAccountant();
      dbIdsRef.current = snap.dbIds;
      classIdsRef.current = snap.classIds;
      if (snap.rules) setDiscountRules(snap.rules);
      setLateFinePKR(snap.lateFinePKR);
      setStudents(snap.students);
      setClassFees(snap.classFees);
      setMonthlyActivities(snap.activities);
      setChallans(snap.challans);
      setPayments(snap.payments);
    } catch (err) {
      designToast(err instanceof Error ? err.message : "Could not load data from the server.", "error");
    }
  }, []);

  // Write-through after the optimistic update. Writes run in order; reload once the queue is empty (swaps temporary ids, rolls back failures).
  const writeThrough = useCallback(
    (task: () => Promise<unknown>) => {
      if (!backend) return;
      pendingRef.current += 1;
      queueRef.current = queueRef.current
        .then(task)
        .catch((err) => designToast(err instanceof Error ? err.message : "Could not save to the server.", "error"))
        .then(() => {
          pendingRef.current -= 1;
          return pendingRef.current === 0 ? syncFromDb() : undefined;
        });
    },
    [backend, syncFromDb]
  );

  const dbIdOf = (challanId: string) => {
    const id = dbIdsRef.current[challanId];
    if (!id) throw new Error("This challan is still saving. Try again in a moment.");
    return id;
  };

  // Supabase mode loads from the API; mock mode syncs shared Discount Rules with School Admin via localStorage.
  useEffect(() => {
    if (backend) {
      if (session?.user.role === "accountant") void syncFromDb();
      return;
    }
    try {
      const rRaw = window.localStorage.getItem(AD_RULES_KEY);
      if (rRaw) setDiscountRules(JSON.parse(rRaw) as DiscountRuleConfig);
    } catch {
      // Ignore storage errors
    }
  }, [backend, session?.user.role, syncFromDb]);

  const getStudent = useCallback(
    (studentId: string) => students.find((s) => s.id === studentId),
    [students]
  );

  const updateClassFee = useCallback(
    (grade: string, patch: Omit<ClassFeeRule, "grade">) => {
      setClassFees((prev) =>
        prev.map((f) => (f.grade === grade ? { ...f, ...patch } : f))
      );
      writeThrough(async () => {
        const classId = classIdsRef.current[grade];
        if (!classId) throw new Error(`No class found for ${grade}.`);
        await apiSaveFeeStructure(classId, patch);
      });
    },
    [writeThrough]
  );

  const updateDiscountRules = useCallback(
    (patch: Partial<DiscountRuleConfig>, nextLateFine?: number) => {
      setDiscountRules((prev) => {
        const next = { ...prev, ...patch };
        try {
          if (!backend) window.localStorage.setItem(AD_RULES_KEY, JSON.stringify(next));
        } catch {
          // Ignore quota errors
        }
        return next;
      });
      if (typeof nextLateFine === "number" && nextLateFine >= 0) {
        setLateFinePKR(nextLateFine);
      }
      writeThrough(() => apiSaveRules(patch, typeof nextLateFine === "number" && nextLateFine >= 0 ? nextLateFine : undefined));
    },
    [backend, writeThrough]
  );

  const addMonthlyActivity = useCallback(
    (input: Omit<MonthlyActivityRule, "id">): number => {
      const newRule: MonthlyActivityRule = {
        ...input,
        id: `ACT-${Date.now()}`,
      };
      const updatedCount = challans.filter((c) => {
        const st = students.find((s) => s.id === c.student_id);
        const matchCls =
          input.className === "All" || st?.className === input.className;
        return c.month === input.month && matchCls && !(backend && c.status === "Paid");
      }).length;
      setMonthlyActivities((prev) => [newRule, ...prev]);
      setChallans((prev) =>
        prev.map((c) => {
          const st = students.find((s) => s.id === c.student_id);
          const matchCls =
            input.className === "All" || st?.className === input.className;
          if (c.month === input.month && matchCls && !(backend && c.status === "Paid")) {
            const nextCh: FeeChallan = {
              ...c,
              extraCharges: [
                ...(c.extraCharges ?? []),
                {
                  id: `${newRule.id}-${c.id}`,
                  label: input.label,
                  amount: input.amount,
                },
              ],
            };
            return { ...nextCh, status: deriveStatus(nextCh) };
          }
          return c;
        })
      );
      writeThrough(() => apiAddActivity(input));
      return updatedCount;
    },
    [backend, challans, students, writeThrough]
  );

  const removeMonthlyActivity = useCallback(
    (id: string) => {
      const target = monthlyActivities.find((a) => a.id === id);
      setMonthlyActivities((prev) => prev.filter((a) => a.id !== id));
      if (!target) return;
      setChallans((prev) =>
        prev.map((c) => {
          const st = students.find((s) => s.id === c.student_id);
          const matchCls =
            target.className === "All" || st?.className === target.className;
          if (c.month === target.month && matchCls && c.extraCharges && !(backend && c.status === "Paid")) {
            const nextCh: FeeChallan = {
              ...c,
              extraCharges: c.extraCharges.filter(
                (x) => !(x.label === target.label && x.amount === target.amount)
              ),
            };
            return { ...nextCh, status: deriveStatus(nextCh) };
          }
          return c;
        })
      );
      writeThrough(() => apiRemoveActivity(id));
    },
    [backend, monthlyActivities, students, writeThrough]
  );

  const generateBulkChallans = useCallback(
    (input: {
      month: string;
      dueDate: string;
      grades: string[];
      applyDiscounts: boolean;
      extraLabel?: string;
      extraAmount?: number;
    }): number => {
      const created: FeeChallan[] = [];
      students.forEach((s, idx) => {
        const grade = s.className.split("-")[0];
        if (!input.grades.includes(grade)) return;
        const exists = challans.some(
          (c) => c.student_id === s.id && c.month === input.month
        );
        if (exists) return;
        const fee = classFees.find((f) => f.grade === grade) ?? classFees[0];
        const autoExtras: ExtraChargeItem[] = monthlyActivities
          .filter(
            (a) =>
              a.month === input.month &&
              (a.className === "All" || a.className === s.className)
          )
          .map((a) => ({ id: `${a.id}-${s.id}`, label: a.label, amount: a.amount }));
        if (input.extraLabel?.trim() && (input.extraAmount ?? 0) > 0) {
          autoExtras.push({
            id: `ext-${Date.now()}-${idx}`,
            label: input.extraLabel.trim(),
            amount: input.extraAmount ?? 0,
          });
        }
        let discType: FeeDiscountType = "None";
        let discPct = 0;
        if (input.applyDiscounts) {
          if (s.discount.includes("Sibling")) {
            discType = "Sibling";
            discPct = discountRules.siblingSecondChildPct;
          } else if (s.discount.includes("Merit")) {
            discType = "Merit";
            discPct = discountRules.meritDefaultPct;
          } else if (s.discount.includes("Teacher")) {
            discType = "Teacher Child";
            discPct = discountRules.teacherChildPct;
          }
        }
        const ch: FeeChallan = {
          id: `CH-${input.month.slice(2, 4)}${input.month.slice(5, 7)}-${String(
            challans.length + created.length + 1
          ).padStart(2, "0")}`,
          school_id: "sch-1",
          campus_id: "cmp-1",
          session_id: "ses-2026-27",
          student_id: s.id,
          month: input.month,
          dueDate: input.dueDate,
          tuition: fee.tuition,
          activity: fee.activity,
          computer: fee.computer,
          extraCharges: autoExtras,
          discountType: discType,
          discountAmount: Math.round((fee.tuition * discPct) / 100),
          fine: 0,
          paid: 0,
          status: "Unpaid",
        };
        created.push({ ...ch, status: deriveStatus(ch) });
      });
      if (created.length > 0) {
        setChallans((prev) => [...created, ...prev]);
        writeThrough(() => apiGenerateChallans(input));
      }
      return created.length;
    },
    [challans, classFees, discountRules, monthlyActivities, students, writeThrough]
  );

  const customizeChallan = useCallback(
    (
      challanId: string,
      patch: {
        discountType: FeeDiscountType;
        discountAmount: number;
        discountReason: string;
        extraCharges: ExtraChargeItem[];
        installmentCount: 1 | 2 | 3;
      }
    ) => {
      const build = (c: FeeChallan): FeeChallan => {
          const draft: FeeChallan = {
            ...c,
            discountType: patch.discountType,
            discountAmount: Math.max(0, Math.round(patch.discountAmount)),
            discountReason: patch.discountReason.trim() || undefined,
            extraCharges: patch.extraCharges,
          };
          const tot = challanTotal(draft);
          let installments: InstallmentPlanItem[] | undefined = undefined;
          if (patch.installmentCount > 1) {
            const part = Math.floor(tot / patch.installmentCount);
            installments = Array.from(
              { length: patch.installmentCount },
              (_, i) => ({
                id: `inst-${i + 1}`,
                label: `Installment ${i + 1} of ${patch.installmentCount}`,
                dueDate: addDaysISO(c.dueDate, i * 15),
                amount:
                  i === patch.installmentCount - 1
                    ? tot - part * (patch.installmentCount - 1)
                    : part,
                paid: 0,
                status: "Unpaid",
              })
            );
          }
          const finalCh: FeeChallan = { ...draft, installments };
          return { ...finalCh, status: deriveStatus(finalCh) };
      };
      const target = challans.find((c) => c.id === challanId);
      if (!target) return;
      const next = build(target);
      setChallans((prev) => prev.map((c) => (c.id === challanId ? next : c)));
      writeThrough(() => apiCustomizeChallan(dbIdOf(challanId), next));
    },
    [challans, writeThrough]
  );

  const recordPayment = useCallback(
    (input: {
      challan_id: string;
      amount: number;
      method: FeePayment["method"];
      date: string;
    }): FeePayment | null => {
      const target = challans.find((c) => c.id === input.challan_id);
      if (!target || input.amount <= 0) return null;
      const receipt: FeePayment = {
        // Supabase: receipt numbers are unique per school and this campus cannot see the others, so use a time-based number.
        id: backend ? `RC-${String(Date.now()).slice(-8)}` : `RC-${10044 + payments.length}`,
        school_id: "sch-1",
        campus_id: "cmp-1",
        session_id: "ses-2026-27",
        challan_id: target.id,
        student_id: target.student_id,
        date: input.date,
        amount: Math.round(input.amount),
        method: input.method,
      };
      setPayments((prev) => [receipt, ...prev]);
      setChallans((prev) =>
        prev.map((c) => {
          if (c.id !== target.id) return c;
          const nextCh: FeeChallan = {
            ...c,
            paid: c.paid + receipt.amount,
          };
          return { ...nextCh, status: deriveStatus(nextCh) };
        })
      );
      writeThrough(() => apiRecordPayment(dbIdOf(target.id), receipt));
      return receipt;
    },
    [backend, challans, payments.length, writeThrough]
  );

  const markReminded = useCallback((studentId: string) => {
    setRemindedIds((prev) => ({ ...prev, [studentId]: "08 Dec 2026" }));
  }, []);

  const value = useMemo<AccountantContextValue>(
    () => ({
      students,
      classFees,
      discountRules,
      lateFinePKR,
      monthlyActivities,
      challans,
      payments,
      remindedIds,
      updateClassFee,
      updateDiscountRules,
      addMonthlyActivity,
      removeMonthlyActivity,
      generateBulkChallans,
      customizeChallan,
      recordPayment,
      markReminded,
      getStudent,
    }),
    [
      addMonthlyActivity,
      students,
      challans,
      classFees,
      customizeChallan,
      discountRules,
      generateBulkChallans,
      getStudent,
      lateFinePKR,
      markReminded,
      monthlyActivities,
      payments,
      recordPayment,
      remindedIds,
      removeMonthlyActivity,
      updateClassFee,
      updateDiscountRules,
    ]
  );

  return (
    <AccountantContext.Provider value={value}>
      {children}
    </AccountantContext.Provider>
  );
}

export function useAccountant() {
  const ctx = useContext(AccountantContext);
  if (!ctx) {
    throw new Error("useAccountant must be used inside <AccountantProvider>");
  }
  return ctx;
}
