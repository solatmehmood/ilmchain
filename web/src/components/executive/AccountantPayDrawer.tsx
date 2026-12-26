"use client";

/**
 * App-only, database mode only: the School Owner sets any staff member's salary and approves / pays their
 * payslips. Opened from a row in Staff Directory.
 */

import { Select } from "@/components/design/Select";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { DesignDrawer } from "@/components/design/kit";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { Icon } from "@/components/design/Icon";
import { GpBadge } from "@/components/executive/gpKit";
import { designToast } from "@/lib/design/toasts";
import { monthLabel } from "@/lib/design/charts";
import { toDbId } from "@/lib/supabase/idMap";

type Slip = { id: string; slip_no: string; payroll_month: string; net_payable_pkr: number; status: "Draft" | "Approved" | "Paid" };
type Salary = { base_salary_pkr: number; allowances_pkr: number; default_deduction_pkr: number; working_days_per_month: number };
const METHODS = ["Bank Transfer", "Cash", "Cheque"];
const EMPTY = { base: "", allowances: "0", deduction: "0", working_days: "26" };
const pkr = (n: number) => `PKR ${n.toLocaleString("en-US")}`;

async function call(method: string, query: string, body?: unknown) {
  const res = await fetch(`/api/executive/accountant-pay${query}`, {
    method,
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; salary?: Salary | null; slips?: Slip[] } | null;
  if (!res.ok || !j?.ok) throw new Error(j?.error ?? "The request failed. Please try again.");
  return j;
}

export function AccountantPayDrawer({ staff, onClose }: { staff: { id: string; name: string; role: string } | null; onClose: () => void }) {
  const id = staff ? toDbId(staff.id) ?? "" : "";
  const own = staff?.role === "Accountant";
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [form, setForm] = useState(EMPTY);
  const [slips, setSlips] = useState<Slip[]>([]);
  const [method, setMethod] = useState(METHODS[0]);
  const [paying, setPaying] = useState<Slip | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const current = useRef("");

  const load = useCallback(async (staffId: string) => {
    const j = await call("GET", `?staff_id=${encodeURIComponent(staffId)}`);
    if (current.current !== staffId) return;
    const s = j.salary;
    setForm(s ? { base: String(s.base_salary_pkr), allowances: String(s.allowances_pkr), deduction: String(s.default_deduction_pkr), working_days: String(s.working_days_per_month) } : EMPTY);
    setSlips(j.slips ?? []);
    setState("ready");
  }, []);

  useEffect(() => {
    current.current = id;
    if (!id) return;
    setState("loading");
    setPaying(null);
    load(id).catch((e: unknown) => {
      if (current.current !== id) return;
      setState("error");
      designToast(e instanceof Error ? e.message : "Could not load salary and payslips.", "error");
    });
  }, [id, load]);

  const run = async (task: () => Promise<unknown>, done: string) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await task();
      designToast(done, "ok");
    } catch (e) {
      designToast(e instanceof Error ? e.message : "The request failed. Please try again.", "error");
    }
    await load(id).catch(() => undefined);
    running.current = false;
    setBusy(false);
  };

  const saveSalary = () => {
    const n = { base: Number(form.base), allowances: Number(form.allowances), deduction: Number(form.deduction), working_days: Number(form.working_days) };
    if (!form.base.trim() || !Object.values(n).every((x) => Number.isInteger(x) && x >= 0) || n.working_days < 1 || n.working_days > 31) {
      designToast("Enter whole numbers. Working days must be between 1 and 31.", "error");
      return;
    }
    void run(() => call("PATCH", "", { staff_id: id, ...n }), "Salary saved");
  };

  const field = (key: keyof typeof EMPTY, label: string) => (
    <div className="sg-field" style={{ margin: 0 }}>
      <label htmlFor={`sg-ap-${key}`}>{label}</label>
      <input className="sg-input" id={`sg-ap-${key}`} type="number" min={0} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </div>
  );

  return (
    <>
      <DesignDrawer
        open={staff !== null}
        onClose={onClose}
        title={`Salary And Payslips · ${staff?.name ?? ""}`}
        icon="wallet"
        sub={own ? "An accountant cannot set, approve or pay their own salary. You do it here." : "Set the salary and approve or pay the monthly payslips."}
        foot={
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Close
          </button>
        }
      >
        {state !== "ready" ? (
          <p className="sm muted">{state === "loading" ? "Loading…" : "Could not load. Close and try again."}</p>
        ) : (
          <>
            <h3 style={{ marginBottom: 12 }}>Salary</h3>
            <div className="sg-grid-2" style={{ marginBottom: 12 }}>
              {field("base", "Base Salary (PKR)")}
              {field("allowances", "Allowances (PKR)")}
              {field("deduction", "Default Deduction (PKR)")}
              {field("working_days", "Working Days Per Month")}
            </div>
            <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={saveSalary}>
              Save Salary
            </button>
            <h3 style={{ margin: "24px 0 12px" }}>Payslips</h3>
            {slips.length === 0 ? (
              <p className="sm muted">No payslips yet. Once a salary is saved, the next Generate Payroll on the campus accountant&apos;s Staff Payroll page creates one.</p>
            ) : (
              <>
                {slips.some((s) => s.status === "Approved") ? (
                  <div className="sg-field" style={{ margin: "0 0 12px" }}>
                    <label htmlFor="sg-ap-method">Payment Method</label>
                    <Select className="sg-input" id="sg-ap-method" value={method} onChange={(e) => setMethod(e.target.value)}>
                      {METHODS.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </Select>
                  </div>
                ) : null}
                {slips.map((s) => (
                  <div key={s.id} data-slip={s.status} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderTop: "1px solid var(--border)" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b>{monthLabel(s.payroll_month)}</b>
                      <div className="sm muted">
                        {s.slip_no} · {pkr(s.net_payable_pkr)}
                      </div>
                    </div>
                    <GpBadge t={s.status} kind={s.status === "Paid" ? "green" : "amber"} />
                    {s.status === "Draft" ? (
                      <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void run(() => call("POST", "", { id: s.id, action: "approve" }), "Payslip approved")}>
                        Approve
                      </button>
                    ) : s.status === "Approved" ? (
                      <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={() => setPaying(s)}>
                        Mark Paid
                      </button>
                    ) : null}
                  </div>
                ))}
              </>
            )}
          </>
        )}
      </DesignDrawer>
      {paying ? (
        <ConfirmPopup
          open
          onClose={() => setPaying(null)}
          onConfirm={() => {
            const slip = paying;
            setPaying(null);
            void run(() => call("POST", "", { id: slip.id, action: "pay", method }), "Payslip marked Paid");
          }}
          title="Mark payslip as paid"
          heading={`Mark ${monthLabel(paying.payroll_month)} (${pkr(paying.net_payable_pkr)}) as paid by ${method}?`}
          description="A paid payslip cannot be changed afterwards."
          confirmLabel="Yes, Mark Paid"
        />
      ) : null}
    </>
  );
}
