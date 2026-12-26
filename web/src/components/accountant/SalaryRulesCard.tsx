"use client";

/** Staff Payroll > Salary rules tab (app-only). */

import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { designToast } from "@/lib/design/toasts";
import { CUT_MAX, loadSalaryRules, storeSalaryRules, type SalaryRule, type SalaryRules } from "@/lib/services/salaryRules";
import { useAcUi } from "@/components/accountant/acUi";

export function SalaryRulesCard() {
  const { guard } = useAcUi();
  const [rules, setRules] = useState<SalaryRules | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => designToast(e instanceof Error ? e.message : "Salary rules could not be saved.", "warn");
  useEffect(() => {
    loadSalaryRules().then(setRules).catch(fail);
  }, []);
  if (!rules) return <div className="card"><div className="empty-row">Loading rules…</div></div>;
  const save = () => {
    if (busy || !guard()) return;
    if (rules.rules.some((r) => !r.every || !r.value)) return designToast("Fill both numbers in every rule, or remove it.", "warn");
    if (rules.rules.some((r) => r.value > CUT_MAX[r.cut])) return designToast("A percentage cannot be more than 100, and days cannot be more than 31.", "warn");
    setBusy(true);
    storeSalaryRules(rules)
      .then((saved) => {
        setRules(saved);
        designToast("Salary rules saved. They apply to the next payroll you generate.", "ok");
      })
      .catch(fail)
      .finally(() => setBusy(false));
  };
  const setRule = (i: number, patch: Partial<SalaryRule>) => setRules({ ...rules, rules: rules.rules.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
  const add = () => setRules({ ...rules, rules: [...rules.rules, { when: "late", every: 2, cut: "days", value: 1 }] });
  return (
    <form className="card pay-rules" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
      <div className="pr-row">
        <span className="pr-title">
          Free absent days
          <small>Absent days each month with no salary cut.</small>
        </span>
        <span className="pr-unit">
          <input type="number" name="freeAbsences" aria-label="Free absent days" min={0} max={31} step={1} value={rules.freeAbsences} onChange={(e) => setRules({ ...rules, freeAbsences: +e.target.value })} />
          days
        </span>
      </div>
      <div className="pr-row">
        <span className="pr-title">
          Extra rules
          <small>Cut more for repeated late, absent or leave days.</small>
        </span>
        <button type="button" className="btn btn-sm" disabled={rules.rules.length >= 20} onClick={add}>
          <Icon name="plus" size={14} />
          Add rule
        </button>
      </div>
      <div className="pr-list">
        {rules.rules.length ? (
          <div className="pr-grid pr-cols" aria-hidden="true">
            <span>Every</span>
            <span>Of these days</span>
            <span>Cut</span>
            <span>Cut as</span>
          </div>
        ) : (
          <p className="pr-none">No extra rules. Only absent days are cut.</p>
        )}
        {rules.rules.map((r, i) => (
          <div className="pr-grid" key={i}>
            <input type="number" aria-label="Every how many days" min={1} max={31} value={r.every || ""} onChange={(e) => setRule(i, { every: +e.target.value })} />
            <SearchSelect name={`when-${i}`} aria-label="Day type" value={r.when} onChange={(x) => setRule(i, { when: x as SalaryRule["when"] })} opts={[["late", "Late days"], ["absent", "Absent days"], ["leave", "Leave days"]]} />
            <input type="number" aria-label="How much to cut" min={1} max={CUT_MAX[r.cut]} value={r.value || ""} onChange={(e) => setRule(i, { value: +e.target.value })} />
            <SearchSelect name={`cut-${i}`} aria-label="Cut type" value={r.cut} onChange={(x) => setRule(i, { cut: x as SalaryRule["cut"] })} opts={[["days", "Days of pay"], ["dayPct", "% of one day's pay"], ["basicPct", "% of basic salary"], ["pkr", "Fixed PKR"]]} />
            <button type="button" className="icon-btn" aria-label="Remove rule" title="Remove rule" onClick={() => setRules({ ...rules, rules: rules.rules.filter((_, k) => k !== i) })}>
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
      <div className="pr-row pr-foot">
        <small>One day of pay = basic salary ÷ working days. Allowances are not cut. Applies to the next payroll you generate.</small>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          <Icon name="tick" size={15} />
          Save rules
        </button>
      </div>
    </form>
  );
}
