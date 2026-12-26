"use client";

/**
 * Accountant overlays — DOM ports of accountant-locked.html paymentForm / openReceipt (receiptHTML) /
 * openVoucher (voucherHTML) / sgOpenCustomizeVoucher / bulkForm (bulkPreview) / A['edit-fee'] /
 * A['edit-policy'] / sgOpenActivityChargeModal / A['ac-gen-class'] / A['ac-print-class'].
 * Every overlay renders as the right-side drawer (DesignModal → DesignDrawer, user rule 2026-12-11).
 * Writes go through the accountant store (lib/services/accountantStore.tsx).
 */

import { monthWindow } from "@/lib/config/months";
import { useAuth } from "@/components/auth/AuthProvider";
import React, { useEffect, useState } from "react";
import { DesignDrawer, DesignModal, Field, FormError } from "@/components/design/kit";
import { SearchSelect } from "@/components/design/SearchSelect";
import { loadMonthTallies } from "@/lib/services/monthTallies";
import { cutNote, loadSalaryRules, salaryCut, type SalaryRules, type Tally } from "@/lib/services/salaryRules";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { fdate, minTodayIso, monthLabel } from "@/lib/design/charts";
import { schoolLogoHTML } from "@/lib/design/markup";
import { SCHOOL_BANK, VC_INST_BOX, VC_INST_HEAD } from "@/lib/design/acMarkup";
import { CAMPUS_SEEDS } from "@/lib/services/executiveCampus";
import { CancelBtn, FI, FSeg, Sel } from "@/components/admin/AdminOverlays";
import { money, pf } from "@/components/accountant/acKit";
import { ProofPanel, ProofPicker } from "@/components/accountant/PaymentProof";
import { cBal, cTotal, feeSt, gradeNum, gradeOf, issuedOf, pad2, useAcUi, useAcView, useSubmit, type AcOverlay, type AcView } from "@/components/accountant/acUi";
import { payslipNet } from "@/lib/services/accountantStore";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { CampusBank, ExtraChargeItem, FeeChallan, FeeDiscountType, FeePayment, PayrollPaymentMethod, PayrollSlip, Student } from "@/lib/types/domain";

type OP = { open: boolean; onClose: () => void };
/** What the printable receipt / voucher documents need (AcView satisfies it; the parent portal passes its own). */
export interface FeeDocCtx {
  school: string;
  campusName: string;
  person: string;
  policy: { lateFine: number };
  /** Campus fee-collection account (database mode). */
  bank?: CampusBank | null;
  stu: (id: string) => Student | undefined;
  challan: (id: string) => FeeChallan | undefined;
  paymentsFor: (cid: string) => FeePayment[];
}
/** Design shows the concession type only ("Merit"); app student.discount carries the % ("Merit 15%"). */
const discName = (c: FeeChallan, d?: string) => (c.discountType && c.discountType !== "None" ? c.discountType : (d ?? "").replace(/\s*\d+%$/, ""));
const esc = (x: string) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const METHODS: FeePayment["method"][] = ["Cash", "Online (1Link)"];

/** Design printEl(): print only the given element (.print-target). */
function printEl(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("print-target");
  const done = () => {
    el.classList.remove("print-target");
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  window.print();
  setTimeout(done, 1000);
}

export function AccountantOverlayHost() {
  const { overlay, close } = useAcUi();
  const [last, setLast] = useState<AcOverlay>(null);
  useEffect(() => {
    if (overlay) setLast(overlay);
  }, [overlay]);
  const o = overlay ?? last;
  if (!o) return null;
  const p = { open: !!overlay, onClose: close };
  const k = JSON.stringify(o) + (overlay ? "" : "-x");
  switch (o.kind) {
    case "pay":
      return <PayForm key={k} id={o.id} all={o.all} {...p} />;
    case "receipt":
      return <ReceiptModal key={k} id={o.id} {...p} />;
    case "voucher":
      return <VoucherModal key={k} id={o.id} {...p} />;
    case "customize":
      return <CustomizeForm key={k} id={o.id} {...p} />;
    case "bulk":
      return <BulkForm key={k} {...p} />;
    case "edit-fee":
      return <FeeForm key={k} grade={o.id} {...p} />;
    case "policy":
      return <PolicyForm key={k} {...p} />;
    case "activity":
      return <ActivityForm key={k} {...p} />;
    case "gen-class":
      return <GenClassForm key={k} {...p} />;
    case "print-class":
      return <PrintClass key={k} {...p} />;
    case "payslip":
      return <PayslipModal key={k} id={o.id} {...p} />;
    case "edit-payslip":
      return <EditPayslipForm key={k} id={o.id} {...p} />;
    case "pay-slip":
      return <PaySlipForm key={k} ids={o.ids} {...p} />;
    case "gen-payroll":
      return <GenPayrollForm key={k} {...p} />;
    case "edit-salary":
      return <EditSalaryForm key={k} staffId={o.staffId} {...p} />;
    default:
      return null;
  }
}

/* ---------- record payment (paymentForm / paySummary) ---------- */
function PaySummary({ v, items }: { v: AcView; items: { c: FeeChallan; fine: number }[] }) {
  const first = items[0]!.c;
  const s = v.stu(first.student_id);
  const many = items.length > 1;
  const rows: [string, string][] = many ? items.map(({ c, fine }) => [monthLabel(c.month), money(cBal(c) + fine)]) : [[`Fee for ${monthLabel(first.month)}`, money(first.tuition + first.activity + first.computer)]];
  if (!many) {
    const lateFine = items[0]!.fine;
    (first.extraCharges ?? []).forEach((x) => rows.push([x.label, `+ ${money(x.amount)}`]));
    if (first.discountAmount) rows.push([`Discount (${discName(first, s?.discount)})`, `− ${money(first.discountAmount)}`]);
    if (first.fine || lateFine) rows.push(["Late fine", `+ ${money(first.fine || lateFine)}`]);
    if (first.paid) rows.push(["Already paid", `− ${money(first.paid)}`]);
  }
  return (
    <div className="pay-sum span2" id="pay-summary">
      <div className="pay-due">
        <div>
          <strong>{s?.name}</strong>
          <small>
            {s?.className} · {many ? `${items.length} months` : <span className="mono">{first.id}</span>}
          </small>
        </div>
        <div>
          <b>{money(items.reduce((a, x) => a + cBal(x.c) + x.fine, 0))}</b>
          <small>Balance due</small>
        </div>
      </div>
      {rows.length > 1 ? (
        <div className="pay-rows">
          {rows.map(([label, value], i) => (
            <div className="sum-line" key={i}>
              <span>{label}</span>
              <span>{value}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Installment parts of a voucher total; money already paid settles the earliest parts first. */
function planParts(c: FeeChallan, total: number) {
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

function PayForm({ id, all, open, onClose }: OP & { id?: string; all?: boolean }) {
  const v = useAcView();
  const { guard, open: openO } = useAcUi();
  const list = v.challans.filter((c) => cBal(c) > 0).sort((a, b) => a.month.localeCompare(b.month) || v.sortStudents(v.stu(a.student_id), v.stu(b.student_id)));
  // Opened from a row: that challan. Otherwise empty until a student is searched.
  const [cid, setCid] = useState(id && list.some((c) => c.id === id) ? id : "");
  const [fromRow] = useState(() => !!id && list.some((x) => x.id === id));
  // How many of the oldest unpaid months to pay; 0 = only the month in `cid`. 99 = all.
  const [months, setMonths] = useState(all ? 99 : 0);
  const c = v.challan(cid);
  const [method, setMethod] = useState<string>("Cash");
  const [ref, setRef] = useState("");
  const [waive, setWaive] = useState(false);
  const [whole, setWhole] = useState(false);
  const [proof, setProof] = useState<File | null>(null);
  const [err, setErr] = useState("");
  const [busy, run] = useSubmit(setErr);
  useEffect(() => {
    if (open && !list.length) {
      designToast("All challans are fully paid.", "info");
      onClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The campus late fine joins the balance once the due date has passed, unless waived.
  // On an installment plan the date that counts is the next unpaid part's.
  const dueDateOf = (x: FeeChallan) => planParts(x, cTotal(x))?.find((p) => p.settled < p.amount)?.dueDate ?? x.dueDate;
  const fineFor = (x: FeeChallan) => (!x.fine && cBal(x) > 0 && v.today > dueDateOf(x) ? v.policy.lateFine : 0);
  const theirs = c ? list.filter((x) => x.student_id === c.student_id) : [];
  const count = theirs.length > 1 ? Math.min(months, theirs.length) : 0;
  const targets = c ? (count ? theirs.slice(0, count) : [c]) : [];
  const dueOf = (xs: FeeChallan[]) => money(xs.reduce((a, x) => a + cBal(x) + (waive ? 0 : fineFor(x)), 0));
  const fineDue = targets.reduce((a, x) => a + fineFor(x), 0);
  const items = targets.map((x) => ({ c: x, fine: waive ? 0 : fineFor(x) }));
  const bal = items.reduce((a, x) => a + cBal(x.c) + x.fine, 0);
  // One month on an installment plan: the next part can be paid on its own.
  const parts = items.length === 1 ? planParts(items[0]!.c, cTotal(items[0]!.c) + items[0]!.fine) : null;
  const partNo = parts ? parts.findIndex((p) => p.settled < p.amount) : -1;
  const partDue = parts && partNo >= 0 ? parts[partNo]!.amount - parts[partNo]!.settled : 0;
  const canSplit = partDue > 0 && partDue < bal;
  const byPart = canSplit && !whole;
  const partLabel = canSplit ? `Installment ${partNo + 1} of ${parts!.length} · ${money(partDue)}` : "";
  const fullLabel = `Full balance · ${money(bal)}`;
  // Class narrows the names; one entry per student with a balance, roll added when two share a name.
  const [cls, setCls] = useState(() => v.stu(v.challan(cid)?.student_id ?? "")?.className ?? "all");
  const owing = [...new Set(list.map((x) => x.student_id))].flatMap((sid) => v.stu(sid) ?? []).filter((s) => cls === "all" || s.className === cls);
  const students = owing
    .map((s) => [s.id, owing.filter((o) => o.name === s.name).length > 1 ? `${s.name} (${s.className}, Roll ${pad2(s.roll)})` : s.name] as [string, string])
    .sort((a, b) => a[1].localeCompare(b[1]));
  const pickChallan = (next: string, oldest = 0) => {
    setCid(next);
    setMonths(oldest);
    setWaive(false);
    setWhole(false);
    setErr("");
  };
  const online = method !== "Cash";
  const save = () => {
    if (!guard()) return;
    if (!c) return setErr("Choose a student first.");
    // The ticked months are paid in full (or one installment), dated today.
    const amt = byPart ? partDue : bal;
    if (!(amt > 0)) return setErr("Nothing is due for this selection.");
    void run(async () => {
      // Oldest month first; each month gets its own receipt.
      let paid = 0;
      const made: FeePayment[] = [];
      try {
        for (const x of items) {
          const part = byPart ? partDue : cBal(x.c) + x.fine;
          made.push(await v.recordPayment({ challan_id: x.c.id, amount: part, method: method as FeePayment["method"], date: v.today, reference: online ? ref : "", applyLateFine: x.fine > 0 }));
          paid += part;
        }
      } catch (e) {
        if (!made.length) throw e;
        openO({ kind: "receipt", id: made[made.length - 1]!.id });
        designToast(`Only ${made.map((m) => m.id).join(", ")} saved (${money(paid)}). Record the rest again.`, "warn");
        return;
      }
      const first = made[0]!;
      // The payment is already saved; a failed proof upload must never undo or hide it.
      let proofFailed = false;
      if (online && proof) {
        try {
          await v.attachProof(first.id, proof);
        } catch {
          proofFailed = true;
        }
      }
      openO({ kind: "receipt", id: first.id });
      designToast(`${made.map((m) => m.id).join(", ")} issued · ${money(amt)} received. ${byPart ? `Installment ${partNo + 1} of ${parts!.length} paid.` : targets.length > 1 ? `${targets.length} months paid.` : "Challan fully paid."}`, "ok");
      if (proofFailed) designToast("Payment saved, but the proof could not be uploaded. Add it from the receipt.", "warn");
    });
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title="Record payment"
      sub="Fee received from a student."
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="pay-form" disabled={busy}>
            <Icon name="wallet" size={15} />
            Save And issue receipt
          </button>
        </>
      }
    >
      <form id="pay-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          {/* Opened from a student's row: that student is already chosen. */}
          {fromRow ? null : (
            <>
              <Field label="Class" div>
                <SearchSelect
                  name="cls"
                  opts={[["all", "All classes"], ...v.classLabels]}
                  value={cls}
                  onChange={(next) => {
                    setCls(next);
                    pickChallan("");
                  }}
                  aria-label="Class"
                />
              </Field>
              <Field label="Student" req div>
                <SearchSelect name="student" opts={students} value={c?.student_id ?? ""} placeholder="Search student name" onChange={(sid) => pickChallan(list.find((x) => x.student_id === sid)?.id ?? "", 99)} aria-label="Student" />
              </Field>
            </>
          )}
          {theirs.length > 1 ? (
            // Fees clear oldest first: ticking a month ticks every unpaid month before it.
            <Field label={`Months to pay (${targets.length} of ${theirs.length})`} cls="span2" div>
              <div className="pay-months">
                {theirs.map((x, i) => {
                  const on = targets.includes(x);
                  return (
                    <label key={x.id} className={on ? "on" : ""}>
                      <input type="checkbox" checked={on} onChange={() => pickChallan(theirs[0]!.id, on && targets.length === i + 1 ? Math.max(1, i) : i + 1)} />
                      <span>
                        {monthLabel(x.month)}
                        <small>{dueOf([x])}</small>
                      </span>
                    </label>
                  );
                })}
              </div>
            </Field>
          ) : null}
          {c ? (
            <>
              <PaySummary v={v} items={items} />
              {fineDue ? (
                <label className="check span2">
                  <input type="checkbox" name="waive" checked={waive} onChange={(e) => setWaive(e.target.checked)} /> Waive the late fine of {money(fineDue)}
                </label>
              ) : null}
              {canSplit ? (
                <Field label="Amount" cls="span2" div>
                  <div className="seg-pills pay-method">
                    <FSeg name="amount" opts={[partLabel, fullLabel]} cur={byPart ? partLabel : fullLabel} onPick={(k) => setWhole(k === fullLabel)} />
                  </div>
                </Field>
              ) : null}
              <Field label="Method" cls="span2" div>
                <div className="seg-pills pay-method">
                  <FSeg name="method" opts={METHODS} cur={method} onPick={setMethod} />
                </div>
              </Field>
              {online ? (
                <>
                  <FI label="1Link reference" cls="span2" type="text" name="ref" placeholder="Transaction ref. (optional)" value={ref} onChange={(e) => setRef(e.target.value)} />
                  <Field label="Payment screenshot" cls="span2" div>
                    <ProofPicker file={proof} onPick={setProof} onError={setErr} />
                  </Field>
                </>
              ) : null}
            </>
          ) : (
            <div className="pay-empty span2">
              <Icon name="search" size={20} />
              Search a student to see their balance.
            </div>
          )}
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignDrawer>
  );
}

/* ---------- receipt (openReceipt / receiptHTML) ---------- */
function ReceiptModal({ id, open, onClose }: OP & { id: string }) {
  const v = useAcView();
  const p = v.payments.find((x) => x.id === id);
  const c = p ? v.challan(p.challan_id) : undefined, s = p ? v.stu(p.student_id) : undefined;
  if (!p || !c || !s) return null;
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Receipt preview"
      sub="Printable fee receipt"
      width={640}
      foot={
        <>
          <CancelBtn onClick={onClose} label="Close" />
          <button className="btn btn-primary" onClick={() => printEl("receipt-doc")}>
            <Icon name="printer" size={15} />
            Print receipt
          </button>
        </>
      }
    >
      <ReceiptDoc v={v} p={p} />
      <ProofPanel receiptId={p.id} />
    </DesignModal>
  );
}


/** Printable fee receipt (receiptHTML): shared by the accountant and parent portals. */
export function ReceiptDoc({ v, p }: { v: FeeDocCtx; p: FeePayment }) {
  const { activeSchool } = useAuth();
  const c = v.challan(p.challan_id), s = v.stu(p.student_id);
  if (!c || !s) return null;
  const ps = v.paymentsFor(c.id), idx = ps.findIndex((x) => x.id === p.id);
  const toDate = ps.slice(0, idx + 1).reduce((a, x) => a + x.amount, 0), bal = Math.max(0, cTotal(c) - toDate);
  const seed = CAMPUS_SEEDS[s.campus_id];
  // Database receipts name the user who recorded them; only mock data falls back to the viewer.
  const receivedBy = p.by || (isSupabaseConfigured() ? "" : v.person);
  return (
    <div className="receipt" id="receipt-doc">
        <div className="rc-head">
          <div>
            <div
              className="row"
              style={{ gap: 10 }}
              dangerouslySetInnerHTML={{ __html: `${schoolLogoHTML(42, activeSchool?.logoUrl)}<div><h4>${esc(v.school)}</h4><div class="sm muted">${esc([seed?.area ?? v.campusName, seed?.phone].filter(Boolean).join(" · "))}</div></div>` }}
            />
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="rc-title">Fee receipt</div>
            <div className="mono strong" style={{ fontSize: 14, marginTop: 4 }}>
              {p.id}
            </div>
            <div className="sm muted">{fdate(p.date)}</div>
          </div>
        </div>
        <div className="rc-grid">
          <div>
            <span>Student</span>
            <br />
            <strong>{s.name}</strong>
          </div>
          <div>
            <span>Admission no.</span>
            <br />
            <span className="mono">{s.id}</span>
          </div>
          <div>
            <span>Class</span>
            <br />
            {s.className} · Roll {pad2(s.roll)}
          </div>
          <div>
            <span>Guardian</span>
            <br />
            {s.guardianName}
          </div>
          <div>
            <span>Challan</span>
            <br />
            <span className="mono">{c.id}</span> · {monthLabel(c.month)}
          </div>
          <div>
            <span>Payment method</span>
            <br />
            {p.method}
          </div>
          {p.reference ? (
            <div>
              <span>Reference</span>
              <br />
              {p.reference}
            </div>
          ) : null}
        </div>
        <div style={{ padding: "10px 0" }}>
          <div className="sum-line">
            <span>Tuition fee</span>
            <span>{money(c.tuition)}</span>
          </div>
          <div className="sum-line">
            <span>Activity fee</span>
            <span>{money(c.activity)}</span>
          </div>
          {c.computer ? (
            <div className="sum-line">
              <span>Computer lab fee</span>
              <span>{money(c.computer)}</span>
            </div>
          ) : null}
          {(c.extraCharges ?? []).map((x, i) => (
            <div className="sum-line" key={i}>
              <span>{x.label}</span>
              <span>{money(x.amount)}</span>
            </div>
          ))}
          {c.discountAmount ? (
            <div className="sum-line">
              <span>Discount ({discName(c, s.discount)})</span>
              <span>− {money(c.discountAmount)}</span>
            </div>
          ) : null}
          {c.fine ? (
            <div className="sum-line">
              <span>Late fine</span>
              <span>+ {money(c.fine)}</span>
            </div>
          ) : null}
          <div className="sum-line total">
            <span>Challan total</span>
            <span>{money(cTotal(c))}</span>
          </div>
          <div className="sum-line">
            <span>Received in this receipt</span>
            <strong>{money(p.amount)}</strong>
          </div>
          <div className="sum-line">
            <span>Total paid to date</span>
            <span>{money(toDate)}</span>
          </div>
          <div className="sum-line total">
            <span>Balance remaining</span>
            <span>{money(bal)}</span>
          </div>
        </div>
        <div className="rc-foot">
          <span>{receivedBy ? `Received by ${receivedBy} · Accounts office` : "Received by the Accounts office"}</span>
          <span className={`paid-stamp ${bal > 0 ? "partial" : ""}`}>{bal > 0 ? "PARTIALLY PAID" : "PAID IN FULL"}</span>
        </div>
        <p className="sm muted" style={{ marginTop: 12 }}>
          Computer-generated receipt issued via Ilmchain. No signature required.
        </p>
      </div>
  );
}

/* ---------- fee voucher, 3 copies (voucherHTML) ---------- */
export function VoucherDoc({ v, c }: { v: FeeDocCtx; c: FeeChallan }) {
  const { activeSchool } = useAuth();
  const s = v.stu(c.student_id);
  if (!s) return null;
  const st = feeSt(c);
  const rows = ([["Tuition fee", c.tuition], ["Activity fee", c.activity], ["Computer lab", c.computer], ...(c.extraCharges ?? []).map((x) => [x.label, x.amount])] as Array<[string, number]>).filter((r) => r[1]);
  const discLabel = c.discountType && c.discountType !== "None" ? `${c.discountType}${c.discountReason ? " · " + c.discountReason : ""}` : discName(c, s.discount);
  const inst = planParts(c, cTotal(c));
  const bank: { bank: string; account: string } = !isSupabaseConfigured()
    ? { bank: SCHOOL_BANK.bank, account: `A/C ${SCHOOL_BANK.acct} · ${SCHOOL_BANK.title}` }
    : v.bank?.accountNo
      ? { bank: v.bank.name, account: `A/C ${v.bank.accountNo}${v.bank.title ? ` · ${v.bank.title}` : ""}` }
      : { bank: "", account: "Pay at the school office" };
  const copy = (lbl: string) => (
    <div className="vc" key={lbl}>
      <div className="vc-h">
        <span className="vc-logo" dangerouslySetInnerHTML={{ __html: schoolLogoHTML(30, activeSchool?.logoUrl) }} />
        <div>
          <b>{v.school}</b>
          {bank.bank ? <span>{bank.bank}</span> : null}
        </div>
        <span className="vc-copy">{lbl}</span>
      </div>
      <div className="vc-title">FEE VOUCHER · {monthLabel(c.month).toUpperCase()}</div>
      <dl className="vc-kv">
        <dt>Voucher no.</dt>
        <dd className="mono">{c.id}</dd>
        <dt>Student</dt>
        <dd>{s.name}</dd>
        <dt>Adm. no.</dt>
        <dd className="mono">{s.id}</dd>
        <dt>Class</dt>
        <dd>
          {s.className} · Roll {pad2(s.roll)}
        </dd>
        <dt>Guardian</dt>
        <dd>{s.guardianName}</dd>
        <dt>Issued</dt>
        <dd>{fdate(issuedOf(c))}</dd>
        <dt>Due date</dt>
        <dd>
          <b>{fdate(c.dueDate)}</b>
        </dd>
      </dl>
      <table className="vc-t">
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>{r[0]}</td>
              <td className="r num">{money(r[1])}</td>
            </tr>
          ))}
          {c.discountAmount ? (
            <tr>
              <td>Discount ({discLabel})</td>
              <td className="r num">− {money(c.discountAmount)}</td>
            </tr>
          ) : null}
          {c.fine ? (
            <tr>
              <td>Late payment fine</td>
              <td className="r num">{money(c.fine)}</td>
            </tr>
          ) : null}
          <tr className="vc-tot">
            <td>{c.fine ? "Total payable (includes late fine)" : "Payable by due date"}</td>
            <td className="r num">{money(cTotal(c))}</td>
          </tr>
          {!c.fine && (!isSupabaseConfigured() || (v.policy.lateFine > 0 && cBal(c) > 0)) ? (
            <tr className="vc-after">
              <td>After due date</td>
              <td className="r num">{money(cTotal(c) + v.policy.lateFine)}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
      {inst ? (
        <div style={VC_INST_BOX}>
          <div style={VC_INST_HEAD}>Installment Plan ({inst.length} parts)</div>
          {inst.map((ins, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between" }}>
              <span>
                Part {i + 1} {ins.settled >= ins.amount ? "(Paid)" : `(Due ${fdate(ins.dueDate)})`}
              </span>
              <span className="num" style={{ fontWeight: 600 }}>
                {money(ins.settled > 0 && ins.settled < ins.amount ? ins.amount - ins.settled : ins.amount)}
              </span>
            </div>
          ))}
        </div>
      ) : null}
      <div className="vc-bank">
        {bank.account}
      </div>
      {st === "Paid" ? <span className="vc-stamp">PAID</span> : c.paid ? <span className="vc-stamp part">PAID {money(c.paid)}</span> : null}
      <div className="vc-sign">
        <span>Depositor</span>
        <span>Bank officer</span>
      </div>
    </div>
  );
  return <div className="voucher">{["Bank copy", "School copy", "Parent copy"].map(copy)}</div>;
}

function VoucherModal({ id, open, onClose }: OP & { id: string }) {
  const v = useAcView();
  const { open: openO } = useAcUi();
  const c = v.challan(id);
  const s = c ? v.stu(c.student_id) : undefined;
  if (!c || !s) return null;
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={`Fee voucher · ${s.name}`}
      sub={`${c.id} · ${s.className} · ${monthLabel(c.month)} · ${feeSt(c)}`}
      width={1040}
      foot={
        <>
          <CancelBtn onClick={onClose} label="Close" />
          {cBal(c) > 0 ? (
            <button className="btn" onClick={() => openO({ kind: "customize", id: c.id })}>
              <Icon name="sliders" size={15} />
              Customize Voucher
            </button>
          ) : null}
          {cBal(c) > 0 ? (
            <button className="btn" onClick={() => openO({ kind: "pay", id: c.id })}>
              <Icon name="wallet" size={15} />
              Record payment
            </button>
          ) : null}
          <button className="btn btn-primary" onClick={() => printEl("voucher-doc")}>
            <Icon name="printer" size={15} />
            Print voucher
          </button>
        </>
      }
    >
      <div id="voucher-doc">
        <VoucherDoc v={v} c={c} />
      </div>
    </DesignModal>
  );
}

/* ---------- customize voucher (sgOpenCustomizeVoucher / sgSaveCustomizeVoucher) ---------- */
function CustomizeForm({ id, open, onClose }: OP & { id: string }) {
  const v = useAcView();
  const { guard, open: openO } = useAcUi();
  const c = v.challan(id);
  const s = c ? v.stu(c.student_id) : undefined;
  const sDisc = (s?.discount ?? "None").split(" ")[0]!;
  const cur = c?.discountType || (sDisc !== "None" ? sDisc : "None");
  const [f, setF] = useState({
    discType: cur === "Staff" ? "Teacher Child" : cur,
    discAmt: String(c?.discountAmount || 0),
    discNote: c?.discountReason || "",
    instCount: String(c?.installments?.length || 1),
  });
  // Every charge already on the voucher is kept unless its row is removed or emptied here.
  const [extras, setExtras] = useState<Array<{ id: string; label: string; amount: string }>>(() =>
    c?.extraCharges?.length ? c.extraCharges.map((x) => ({ id: x.id, label: x.label, amount: String(x.amount) })) : [{ id: `ext-${id}`, label: "", amount: "0" }]
  );
  const [err, setErr] = useState("");
  const [busy, run] = useSubmit(setErr);
  if (!c || !s) return null;
  const up = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const upExtra = (i: number, p: Partial<(typeof extras)[number]>) => setExtras((xs) => xs.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const pol = v.policy;
  const pct: Record<string, number> = { None: 0, Sibling: pol.sibling, "Teacher Child": pol.staff, Merit: pol.merit, Reference: pol.reference };
  const pickType = (t: string) => up(t in pct ? { discType: t, discAmt: String(Math.round((c.tuition * pct[t]!) / 100)) } : { discType: t });
  const save = () => {
    if (!guard()) return;
    const amt = Math.max(0, Math.round(+f.discAmt || 0)), note = f.discNote.trim();
    if ((f.discType === "Custom" || f.discType === "Reference") && amt > 0 && !note) return setErr("Please enter a Reason or Reference Name for Custom/Reference discounts.");
    const extraCharges: ExtraChargeItem[] = [];
    for (const x of extras) {
      const label = x.label.trim(), a = Math.max(0, Math.round(+x.amount || 0));
      if (!label && !a) continue;
      if (!label || !a) return setErr("Each activity charge needs a name and an amount.");
      extraCharges.push({ id: x.id, label, amount: a });
    }
    void run(async () => {
      await v.customizeChallan(c.id, {
        discountType: f.discType as FeeDiscountType,
        discountAmount: amt,
        discountReason: note,
        extraCharges,
        installmentCount: (+f.instCount || 1) as 1 | 2 | 3,
      });
      openO({ kind: "voucher", id: c.id });
      designToast("Voucher updated with discounts, activity charges & installment plan.", "ok");
    });
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={`Customize Voucher · ${s.name}`}
      sub={`${c.id} · ${s.className} · ${monthLabel(c.month)}`}
      foot={
        <>
          <button type="button" className="btn" onClick={() => openO({ kind: "voucher", id: c.id })}>
            Back To Voucher
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => (document.getElementById("sg-cust-v-form") as HTMLFormElement | null)?.requestSubmit()}>
            Save And Preview Voucher
          </button>
        </>
      }
    >
      <form id="sg-cust-v-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          <div className="form-section">Discount &amp; Concession</div>
          <Field label="Concession Type">
            <Sel
              name="discType"
              value={f.discType}
              onChange={pickType}
              opts={[
                ["None", "None"],
                ["Sibling", `Sibling (${pol.sibling}%)`],
                ["Teacher Child", `Teacher / Staff Child (${pol.staff}%)`],
                ["Merit", `Merit (${pol.merit}%)`],
                ["Reference", `Reference-Based (${pol.reference}%)`],
                ["Custom", "Custom Discount"],
              ]}
            />
          </Field>
          <FI label="Discount Amount (PKR)" type="number" name="discAmt" min={0} value={f.discAmt} onChange={(e) => up({ discAmt: e.target.value })} />
          <FI label="Reason / Reference Name" cls="span2" type="text" name="discNote" value={f.discNote} placeholder="Required for Custom or Reference discounts" onChange={(e) => up({ discNote: e.target.value })} />
          <div className="form-section">Monthly Activity Charge</div>
          {extras.map((x, i) => (
            <React.Fragment key={x.id}>
              <FI label="Activity / Event Name" type="text" name={i ? `extraLabel${i}` : "extraLabel"} value={x.label} placeholder="e.g. Sports Week, Field Trip" onChange={(e) => upExtra(i, { label: e.target.value })} />
              <FI label="Amount (PKR)" type="number" name={i ? `extraAmt${i}` : "extraAmt"} min={0} step={100} value={x.amount} onChange={(e) => upExtra(i, { amount: e.target.value })} />
            </React.Fragment>
          ))}
          {isSupabaseConfigured() ? (
            <div className="span2">
              <button type="button" className="btn btn-sm" onClick={() => setExtras((xs) => [...xs, { id: `ext-${c.id}-${Date.now()}`, label: "", amount: "0" }])}>
                <Icon name="plus" size={13} />
                Add another charge
              </button>
            </div>
          ) : null}
          <div className="form-section">Installment Plan</div>
          <Field label="Payment Schedule" cls="span2" hint="Automatically splits due dates 15 days apart on all 3 voucher copies.">
            <Sel
              name="instCount"
              value={f.instCount}
              onChange={(x) => up({ instCount: x })}
              opts={[
                ["1", "Single Payment (Full Amount)"],
                ["2", "2 Installments (50% / 50%)"],
                ["3", "3 Installments (Equal Split)"],
              ]}
            />
          </Field>
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- generate bulk challans (bulkForm / bulkPreview) ---------- */
function BulkForm({ open, onClose }: OP) {
  const v = useAcView();
  const { guard, setUi } = useAcUi();
  const grades = v.classFees.map((f) => f.grade).sort((a, b) => gradeNum(a) - gradeNum(b));
  const minDate = minTodayIso(v.today);
  const months = monthWindow(0, 3);
  const [month, setMonth] = useState(months[1]);
  const [due, setDue] = useState(`${months[1]}-10`);
  const [extraLabel, setExtraLabel] = useState("");
  const [extraAmt, setExtraAmt] = useState("");
  const [picked, setPicked] = useState<string[]>(grades);
  const [disc, setDisc] = useState(true);
  const [err, setErr] = useState("");
  const [busy, run] = useSubmit(setErr);
  const hasFees = (g: string) => v.classFees.some((f) => f.grade === g && f.tuition + f.activity + f.computer > 0);
  const targets = v.students.filter((s) => picked.includes(gradeOf(s.className)));
  const unbilled = targets.filter((s) => !v.challans.some((c) => c.student_id === s.id && c.month === month));
  const fresh = unbilled.filter((s) => hasFees(gradeOf(s.className)));
  const noFees = [...new Set(unbilled.filter((s) => !hasFees(gradeOf(s.className))).map((s) => gradeOf(s.className)))];
  const xl = extraLabel.trim(), xa = Math.max(0, +extraAmt || 0);
  const pctOf = (d: string) => (/Sibling/.test(d) ? v.policy.sibling : /Merit/.test(d) ? v.policy.merit : /Teacher|Staff/.test(d) ? v.policy.staff : /Reference/.test(d) ? v.policy.reference : 0);
  const total = fresh.reduce((a, s) => {
    const fs = v.classFees.find((f) => f.grade === gradeOf(s.className)) ?? { tuition: 0, activity: 0, computer: 0 };
    const acts = v.monthlyActivities.filter((x) => x.month === month && (x.className === "All" || x.className === s.className)).reduce((t, x) => t + x.amount, 0);
    return a + fs.tuition + fs.activity + fs.computer + acts - (disc ? Math.round((fs.tuition * pctOf(s.discount)) / 100) : 0) + (xl && xa ? xa : 0);
  }, 0);
  const toggle = (g: string) => setPicked((p) => (p.includes(g) ? p.filter((x) => x !== g) : [...p, g]));
  const save = () => {
    if (!guard()) return;
    if (!picked.length) return setErr("Select at least one class.");
    if (due && due < minDate) return setErr("Due date must be today or later.");
    if (!fresh.length) return setErr(noFees.length ? `Set the fee structure for ${noFees.join(", ")} first (Fee Structure And Rules).` : `Challans for ${monthLabel(month)} already exist for the selected classes.`);
    void run(async () => {
      const n = await v.generateBulkChallans({ month, dueDate: due, grades: picked, applyDiscounts: disc, extraLabel: xl, extraAmount: xa });
      setUi({ chMonth: month, chStatus: "all", chQ: "" });
      onClose();
      designToast(`${n} challans generated for ${monthLabel(month)}${xl && xa ? ` (incl. ${xl})` : ""}, due ${fdate(due)}.`, "ok");
    });
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Generate bulk challans"
      sub="Create monthly fee challans for every student in the selected classes."
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="bulk-form" disabled={busy}>
            <Icon name="file" size={15} />
            Generate challans
          </button>
        </>
      }
    >
      <form id="bulk-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          <Field label="Billing month">
            <Sel
              name="month"
              value={month}
              onChange={(m) => {
                setMonth(m);
                setDue(`${m}-10`);
              }}
              opts={months.map((m) => [m, monthLabel(m)] as [string, string])}
            />
          </Field>
          <FI label="Due date" type="date" name="due" value={due} min={minDate} onChange={(e) => setDue(e.target.value)} />
          <FI label="Activity / Event (Optional)" type="text" name="extraLabel" placeholder="e.g. Sports Week, Field Trip" value={extraLabel} onChange={(e) => setExtraLabel(e.target.value)} />
          <FI label="Activity Amount (PKR)" type="number" name="extraAmt" min={0} step={100} placeholder="0" value={extraAmt} onChange={(e) => setExtraAmt(e.target.value)} />
          <div className="field span2">
            <span className="lbl row-between">
              Classes{" "}
              <button type="button" className="btn-link sm" onClick={() => setPicked(picked.length === grades.length ? [] : grades)}>
                Select / clear all
              </button>
            </span>
            <div className="checks">
              {grades.map((g) => (
                <label className="check" key={g}>
                  <input type="checkbox" name="grade" value={g} checked={picked.includes(g)} onChange={() => toggle(g)} /> {g}{" "}
                  <span className="muted">({v.students.filter((s) => gradeOf(s.className) === g).length})</span>
                </label>
              ))}
            </div>
          </div>
          <label className="check span2">
            <input type="checkbox" name="disc" checked={disc} onChange={(e) => setDisc(e.target.checked)} /> Apply student discounts (Sibling, Teacher Child, Merit, Reference)
          </label>
          <div className="box span2" id="bulk-preview">
            <div className="sum-line">
              <span>Students selected</span>
              <span>{targets.length}</span>
            </div>
            <div className="sum-line">
              <span>Already issued for {monthLabel(month)}</span>
              <span>{targets.length - fresh.length}</span>
            </div>
            {noFees.length ? (
              <div className="sum-line">
                <span>Skipped, no fee structure set</span>
                <span>{noFees.join(", ")}</span>
              </div>
            ) : null}
            {xl && xa ? (
              <div className="sum-line">
                <span>Extra activity ({xl})</span>
                <span>+{money(xa)} / student</span>
              </div>
            ) : null}
            <div className="sum-line total">
              <span>New challans to generate</span>
              <span>
                {fresh.length} · {money(total)}
              </span>
            </div>
          </div>
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- edit fee structure (A['edit-fee']) ---------- */
function FeeForm({ grade, open, onClose }: OP & { grade: string }) {
  const v = useAcView();
  const { guard, acLog } = useAcUi();
  const [err, setErr] = useState("");
  const [busy, run] = useSubmit(setErr);
  const fs = v.classFees.find((x) => x.grade === grade);
  const [f, setF] = useState({ tuition: String(fs?.tuition ?? 0), activity: String(fs?.activity ?? 0), computer: String(fs?.computer ?? 0) });
  if (!fs) return null;
  const save = () => {
    if (!guard()) return;
    const n = [f.tuition, f.activity, f.computer].map((x) => +x);
    if (n.some((x) => !(x >= 0)) || [f.tuition, f.activity, f.computer].some((x) => x === "")) return setErr("Enter valid amounts (0 or more).");
    if (!(n[0]! > 0)) return setErr("Tuition must be more than 0. A zero tuition would bill every student nothing.");
    const changed = n[0] !== fs.tuition || n[1] !== fs.activity || n[2] !== fs.computer;
    void run(async () => {
      await v.updateClassFee(grade, { tuition: n[0]!, activity: n[1]!, computer: n[2]! });
      const tot = n[0]! + n[1]! + n[2]!;
      if (changed) acLog("setup", `${grade} fee structure updated`, `Now ${money(tot)} per month · applies to new vouchers`);
      onClose();
      designToast(`${grade} fee structure updated to ${money(tot)} per month.`, "ok");
    });
  };
  const num = (label: string, name: keyof typeof f) => <FI label={label} type="number" name={name} min={0} value={f[name]} onChange={(e) => setF((x) => ({ ...x, [name]: e.target.value }))} />;
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={`Edit fee structure · ${grade}`}
      sub="Changes apply to challans generated from now on."
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="fee-form" disabled={busy}>
            <Icon name="save" size={15} />
            Save
          </button>
        </>
      }
    >
      <form id="fee-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <input type="hidden" name="grade" value={grade} />
        <div className="form-grid">
          {num("Tuition (PKR)", "tuition")}
          {num("Activity (PKR)", "activity")}
          {num("Computer lab (PKR)", "computer")}
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- discount & concession rules (A['edit-policy']) ---------- */
function PolicyForm({ open, onClose }: OP) {
  const v = useAcView();
  const { guard } = useAcUi();
  const p = v.policy;
  const [f, setF] = useState({ sibling: String(p.sibling), staff: String(p.staff), merit: String(p.merit), reference: String(p.reference), customMax: String(p.customMax), lateFine: String(p.lateFine) });
  const [err, setErr] = useState("");
  const [busy, run] = useSubmit(setErr);
  const save = () => {
    if (!guard()) return;
    if (Object.values(f).some((x) => x.trim() === "")) return setErr("Fill every field. Enter 0 to switch a discount off.");
    const n = Object.fromEntries(Object.entries(f).map(([k, x]) => [k, +x])) as Record<keyof typeof f, number>;
    if ((["sibling", "merit", "staff", "reference", "customMax"] as const).some((k) => !(n[k] >= 0 && n[k] <= 100)) || !(n.lateFine >= 0)) return setErr("Percentages must be 0–100 and the fine 0 or more.");
    void run(async () => {
      await v.updateDiscountRules({ siblingSecondChildPct: n.sibling, teacherChildPct: n.staff, meritDefaultPct: n.merit, referenceDefaultPct: n.reference, customMaxPct: n.customMax }, n.lateFine);
      onClose();
      designToast("Discount & concession rules updated.", "ok");
    });
  };
  const num = (label: string, name: keyof typeof f, max: number | undefined = 100) => <FI label={label} type="number" name={name} min={0} max={max} value={f[name]} onChange={(e) => setF((x) => ({ ...x, [name]: e.target.value }))} />;
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Discount & Concession Rules"
      sub="Configure default % discounts and caps applied to fee vouchers."
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="policy-form" disabled={busy}>
            <Icon name="save" size={15} />
            Save rules
          </button>
        </>
      }
    >
      <form id="policy-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          {num("Sibling discount (%)", "sibling")}
          {num("Teacher / Staff child (%)", "staff")}
          {num("Merit scholarship (%)", "merit")}
          {num("Reference-based discount (%)", "reference")}
          {num("Custom discount max cap (%)", "customMax")}
          {num("Late fine (PKR, flat)", "lateFine", undefined)}
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- monthly activity / event charge (sgOpenActivityChargeModal / sgApplyActivityCharge) ---------- */
function ActivityForm({ open, onClose }: OP) {
  const v = useAcView();
  const { guard } = useAcUi();
  // This month and the next ones are always offered, so a charge can be added before any voucher exists.
  const months = [...new Set([...monthWindow(0, 3), ...v.challans.map((c) => c.month)])].sort().reverse();
  const [month, setMonth] = useState(v.curMonth);
  const [cls, setCls] = useState("all");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [err, setErr] = useState("");
  const [busy, run] = useSubmit(setErr);
  const save = () => {
    if (!guard()) return;
    const l = label.trim(), a = +amount || 0;
    if (!l || !(a > 0)) return setErr("Enter an activity name and valid PKR amount.");
    if (!Number.isInteger(a)) return setErr("Enter a whole number of PKR.");
    if (a > 100_000_000) return setErr("Amount cannot be more than PKR 100,000,000.");
    void run(async () => {
      const n = await v.addMonthlyActivity({ month, className: cls === "all" ? "All" : cls, label: l, amount: a });
      onClose();
      designToast(`${l} (${money(a)}) applied to ${cls === "all" ? "all classes" : cls} (${n} existing challans updated + auto-applied to future ${monthLabel(month)} vouchers).`, "ok");
    });
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Add Monthly Activity / Event Charge"
      sub="Append a one-off charge (e.g. Sports Week, Field Trip) to existing monthly challans."
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => (document.getElementById("sg-act-form") as HTMLFormElement | null)?.requestSubmit()}>
            Add To Challans
          </button>
        </>
      }
    >
      <form id="sg-act-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          <Field label="Billing Month">
            <Sel name="month" value={month} onChange={setMonth} opts={months.map((m) => [m, monthLabel(m)] as [string, string])} />
          </Field>
          <Field label="Apply To Class">
            <Sel name="cls" value={cls} onChange={setCls} opts={[["all", "All Classes"], ...v.classLabels.map((k) => [k, k] as [string, string])]} />
          </Field>
          <FI label="Activity / Event Name" req type="text" name="label" placeholder="e.g. Sports Week, Annual Day" value={label} onChange={(e) => setLabel(e.target.value)} />
          <FI label="Amount (PKR)" req type="number" name="amount" min={100} step={100} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- generate class vouchers (A['ac-gen-class'] / SUB['ac-gen-class']) ---------- */
function GenClassForm({ open, onClose }: OP) {
  const v = useAcView();
  const { guard, ui, setUi } = useAcUi();
  const cls = v.classLabels.includes(ui.acCls) ? ui.acCls : v.classLabels[0] ?? "";
  const m = ui.acMonth;
  const minDate = minTodayIso(v.today);
  const kids = v.studentsIn(cls).filter((s) => !v.challans.some((c) => c.student_id === s.id && c.month === m));
  const [due, setDue] = useState(() => {
    const d = `${m}-10`;
    return d < minDate ? minDate : d;
  });
  const [disc, setDisc] = useState(true);
  const [err, setErr] = useState("");
  const [busy, run] = useSubmit(setErr);
  const before = kids.reduce((a, s) => {
    const fs = v.classFees.find((f) => f.grade === gradeOf(s.className));
    return a + (fs ? fs.tuition + fs.activity + fs.computer : 0);
  }, 0);
  const save = () => {
    if (!guard()) return;
    if (!due) return setErr("Choose a due date.");
    if (due < minDate) return setErr("Due date must be today or later.");
    void run(async () => {
      const n = await v.generateBulkChallans({ month: m, dueDate: due, grades: [gradeOf(cls)], className: cls, applyDiscounts: disc });
      onClose();
      setUi({ acSt: "all" });
      designToast(`${n} voucher${n === 1 ? "" : "s"} generated`, "ok", `${cls} · ${monthLabel(m)} · due ${fdate(due)}. Print them with Print vouchers.`);
    });
  };
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={`Generate vouchers · ${cls}`}
      sub={`${kids.length} student${kids.length > 1 ? "s" : ""} without a ${monthLabel(m)} voucher`}
      width={520}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button className="btn btn-primary" type="submit" form="acgen-form" disabled={busy}>
            <Icon name="file" size={15} />
            Generate vouchers
          </button>
        </>
      }
    >
      <form id="acgen-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          <Field label="Voucher month">
            <input type="text" value={monthLabel(m)} readOnly />
          </Field>
          <FI label="Due date" req type="date" name="due" value={due} min={minDate} onChange={(e) => setDue(e.target.value)} />
          <label className="check span2">
            <input type="checkbox" name="disc" checked={disc} onChange={(e) => setDisc(e.target.checked)} /> Apply discounts (sibling, merit, staff child)
          </label>
          <div className="box span2">
            <b>
              {kids.length} voucher{kids.length > 1 ? "s" : ""}
            </b>{" "}
            · {money(before)} before discounts
            <div className="sm muted mt-s">{kids.map((s) => s.name).join(", ")}</div>
          </div>
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- print class vouchers (A['ac-print-class']) ---------- */
function PrintClass({ open, onClose }: OP) {
  const v = useAcView();
  const { ui } = useAcUi();
  const cls = v.classLabels.includes(ui.acCls) ? ui.acCls : v.classLabels[0] ?? "";
  const list = v.clsFee(cls, ui.acMonth).ch.filter(Boolean) as FeeChallan[];
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={`Vouchers · ${cls} · ${monthLabel(ui.acMonth)}`}
      sub={pf(`${list.length} vouchers · three copies each`)}
      width={1040}
      foot={
        <>
          <CancelBtn onClick={onClose} label="Close" />
          <button className="btn btn-primary" onClick={() => printEl("voucher-doc")}>
            <Icon name="printer" size={15} />
            {pf(`Print ${list.length} vouchers`)}
          </button>
        </>
      }
    >
      <div id="voucher-doc">
        {list.map((c, i) => (
          <React.Fragment key={c.id}>
            {i ? <div className="vc-break" /> : null}
            <VoucherDoc v={v} c={c} />
          </React.Fragment>
        ))}
      </div>
    </DesignModal>
  );
}

/* ---------- printable staff payslip ---------- */
const DEDUCTION_TYPES = ["EOBI", "Welfare fund", "Provident fund", "Income tax", "Advance recovery"];
const PAYROLL_METHODS: PayrollPaymentMethod[] = ["Bank Transfer", "Cash", "Cheque"];

function PayslipDoc({ v, p }: { v: AcView; p: PayrollSlip }) {
  const { activeSchool } = useAuth();
  const s = v.getStaff(p.staff_id);
  const cfg = v.getStaffSalary(p.staff_id);
  if (!s) return null;
  const seed = CAMPUS_SEEDS[s.campus_id];
  const gross = p.baseSalary + p.allowances + p.bonus;
  const totalDed = p.attendanceDeduction + p.otherDeduction;
  const payableDays = Math.max(0, p.workingDays - p.absentDays);
  return (
    <div className="receipt" id="payslip-doc">
      <div className="rc-head">
        <div>
          <div
            className="row"
            style={{ gap: 10 }}
            dangerouslySetInnerHTML={{
              __html: `${schoolLogoHTML(42, activeSchool?.logoUrl)}<div><h4>${esc(v.school)}</h4><div class="sm muted">${esc([seed?.area ?? v.campusName, seed?.phone].filter(Boolean).join(" · "))}</div></div>`,
            }}
          />
        </div>
        <div style={{ textAlign: "right" }}>
          <div className="rc-title">Salary payslip</div>
          <div className="mono strong" style={{ fontSize: 14, marginTop: 4 }}>
            {p.id}
          </div>
          <div className="sm muted">{monthLabel(p.month)}</div>
        </div>
      </div>
      <div className="rc-grid">
        <div>
          <span>Staff member</span>
          <br />
          <strong>{s.name}</strong>
        </div>
        <div>
          <span>Role</span>
          <br />
          {s.role}
        </div>
        <div>
          <span>Assignment</span>
          <br />
          {s.assignment}
        </div>
        <div>
          <span>Attendance</span>
          <br />
          {payableDays} / {p.workingDays} payable days ({p.absentDays} absent)
        </div>
        <div>
          <span>Bank / Account</span>
          <br />
          {cfg?.bankName ? `${cfg.bankName} · ${cfg.bankAccount || "—"}` : "Cash disbursement"}
        </div>
        <div>
          <span>Payment</span>
          <br />
          {p.status === "Paid"
            ? `${p.paymentMethod ?? "Paid"} · ${p.paidDate ? fdate(p.paidDate) : ""}`
            : p.status}
        </div>
      </div>
      <div style={{ padding: "10px 0" }}>
        <div className="sum-line">
          <span>Base salary</span>
          <span>{money(p.baseSalary)}</span>
        </div>
        {p.allowances ? (
          <div className="sum-line">
            <span>Allowances</span>
            <span>+ {money(p.allowances)}</span>
          </div>
        ) : null}
        {p.bonus ? (
          <div className="sum-line">
            <span>Bonus / incentive</span>
            <span>+ {money(p.bonus)}</span>
          </div>
        ) : null}
        <div className="sum-line">
          <span>Gross earnings</span>
          <strong>{money(gross)}</strong>
        </div>
        {p.attendanceDeduction ? (
          <div className="sum-line">
            <span>Attendance deduction ({p.absentDays} absent day{p.absentDays === 1 ? "" : "s"})</span>
            <span>− {money(p.attendanceDeduction)}</span>
          </div>
        ) : null}
        {p.otherDeduction ? (
          <div className="sum-line">
            <span>Other deductions{p.deductionNote ? ` (${p.deductionNote})` : ""}</span>
            <span>− {money(p.otherDeduction)}</span>
          </div>
        ) : null}
        {totalDed ? (
          <div className="sum-line">
            <span>Total deductions</span>
            <span>− {money(totalDed)}</span>
          </div>
        ) : null}
        <div className="sum-line total">
          <span>Net salary payable</span>
          <span>{money(p.netPayable)}</span>
        </div>
      </div>
      <div className="rc-foot">
        <span>
          Prepared by {v.person} · Accounts office{p.paymentRef ? ` · Ref ${p.paymentRef}` : ""}
        </span>
        <span className={`paid-stamp ${p.status !== "Paid" ? "partial" : ""}`}>
          {p.status === "Paid" ? "SALARY PAID" : p.status.toUpperCase()}
        </span>
      </div>
      <p className="sm muted" style={{ marginTop: 12 }}>
        Computer-generated payslip issued via Ilmchain. No signature required.
      </p>
    </div>
  );
}

function PayslipModal({ id, open, onClose }: OP & { id: string }) {
  const v = useAcView();
  const { open: openO } = useAcUi();
  const p = v.payslip(id);
  const s = p ? v.getStaff(p.staff_id) : undefined;
  if (!p || !s) return null;
  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={`Payslip · ${s.name}`}
      sub={`${p.id} · ${monthLabel(p.month)} · ${p.status}`}
      width={680}
      foot={
        <>
          <CancelBtn onClick={onClose} label="Close" />
          {p.status !== "Paid" && !v.isSelf(p.staff_id) ? (
            <>
              <button type="button" className="btn" onClick={() => openO({ kind: "edit-payslip", id: p.id })}>
                <Icon name="sliders" size={15} />
                Edit Payslip
              </button>
              {p.status === "Approved" ? (
                <button type="button" className="btn" onClick={() => openO({ kind: "pay-slip", ids: [p.id] })}>
                  <Icon name="wallet" size={15} />
                  Mark Paid
                </button>
              ) : null}
            </>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={() => printEl("payslip-doc")}>
            <Icon name="printer" size={15} />
            Print payslip
          </button>
        </>
      }
    >
      <PayslipDoc v={v} p={p} />
    </DesignModal>
  );
}

/* ---------- edit payslip (allowances, bonus, attendance override, status) ---------- */
function EditPayslipForm({ id, open, onClose }: OP & { id: string }) {
  const v = useAcView();
  const { guard, open: openO, acLog } = useAcUi();
  const p = v.payslip(id);
  const s = p ? v.getStaff(p.staff_id) : undefined;
  const [err, setErr] = useState("");
  // Locked figures: a draft follows the current Salary Structure, an approved payslip keeps its own.
  const cfg = p?.status === "Draft" ? v.getStaffSalary(p.staff_id) : undefined;
  const fixed = {
    base: cfg?.baseSalary ?? p?.baseSalary ?? 0,
    allowances: cfg?.allowances ?? p?.allowances ?? 0,
    days: cfg?.workingDaysPerMonth ?? p?.workingDays ?? 26,
    other: cfg?.defaultDeduction ?? p?.otherDeduction ?? 0,
  };
  const [f, setF] = useState(() => ({
    baseSalary: String(fixed.base),
    allowances: String(fixed.allowances),
    bonus: String(p?.bonus ?? 0),
    workingDays: String(fixed.days),
    absentDays: String(p?.absentDays ?? 0),
    attendanceDeduction: String(p?.attendanceDeduction ?? 0),
    otherDeduction: String(fixed.other),
    deductionNote: p?.deductionNote ?? "",
  }));
  // A draft picks up attendance marked after it was generated; without records it keeps its own figures.
  // A draft cannot be saved until its attendance and rules have loaded.
  const [live, setLive] = useState<{ tally?: Tally; rules: SalaryRules } | null>(null);
  const loading = p?.status === "Draft" && !live;
  useEffect(() => {
    if (!p || p.status === "Paid") return;
    let alive = true;
    Promise.all([loadMonthTallies(p.month), loadSalaryRules()])
      .then(([tallies, rules]) => {
        const tally = tallies[p.staff_id];
        if (!alive) return;
        setLive({ tally, rules });
        if (!tally || p.status !== "Draft") return;
        const cut = salaryCut(tally, rules, fixed.base, fixed.days);
        const type = fixed.other ? cfg?.deductionType : "";
        setF((x) => ({ ...x, absentDays: String(Math.min(tally.absent, fixed.days)), attendanceDeduction: String(cut.amount), deductionNote: [type, cutNote(cut.days, cut.amount)].filter(Boolean).join(" · ") }));
      })
      .catch(() => alive && setErr("Attendance could not be loaded. Check absent days before paying."));
    return () => {
      alive = false;
    };
    // Load once per payslip.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const [method, setMethod] = useState<string>("Bank Transfer");
  const [paidDate, setPaidDate] = useState(v.today);
  const [busy, run] = useSubmit(setErr);
  if (!p || !s) return null;

  const up = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const previewNet = payslipNet({
    baseSalary: Math.max(0, +f.baseSalary || 0),
    allowances: Math.max(0, +f.allowances || 0),
    bonus: Math.max(0, +f.bonus || 0),
    attendanceDeduction: Math.max(0, +f.attendanceDeduction || 0),
    otherDeduction: Math.max(0, +f.otherDeduction || 0),
  });

  const save = (payNow: boolean) => {
    if (!guard()) return;
    const nums = [f.baseSalary, f.allowances, f.bonus, f.absentDays, f.attendanceDeduction, f.otherDeduction].map((x) => +x);
    const wd = +f.workingDays;
    if (nums.some((x) => !Number.isFinite(x) || x < 0)) return setErr("All salary, bonus, and deduction amounts must be 0 or more.");
    if (!Number.isFinite(wd) || wd < 1 || wd > 31) return setErr("Working days must be between 1 and 31.");
    if (nums[3]! > wd) return setErr(`Absent days (${nums[3]}) cannot be more than the working days (${wd}).`);
    const gross = nums[0]! + nums[1]! + nums[2]!;
    const deductions = nums[4]! + nums[5]!;
    if (deductions > gross) return setErr(`Total deductions (${money(deductions)}) cannot be more than the gross pay (${money(gross)}).`);
    if (payNow && (!paidDate || paidDate > v.today)) return setErr("Payment date cannot be empty or in the future.");
    void run(async () => {
      await v.customizePayslip(p.id, {
      baseSalary: nums[0]!,
      allowances: nums[1]!,
      bonus: nums[2]!,
      workingDays: wd,
      absentDays: nums[3]!,
      attendanceDeduction: nums[4]!,
      otherDeduction: nums[5]!,
      deductionNote: f.deductionNote,
      status: "Approved",
      });
      // Saved first, so a failed payment leaves an approved payslip to pay again.
      if (payNow) await v.markPayslipsPaid([p.id], { method: method as PayrollPaymentMethod, paidDate });
      const done = payNow ? `paid ${money(previewNet)} by ${method}` : `approved, ${money(previewNet)} to pay`;
      acLog("setup", `Payslip ${p.id} ${payNow ? "paid" : "approved"} · ${s.name}`, done);
      openO({ kind: "payslip", id: p.id });
      designToast(`${s.name}: ${done}.`, "ok");
    });
  };

  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={`Pay Salary · ${s.name}`}
      sub={`${p.id} · ${s.role} · ${monthLabel(p.month)}`}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          {p.status === "Draft" ? (
            <button type="button" className="btn" disabled={busy || loading} onClick={() => save(false)}>
              Approve, pay later
            </button>
          ) : null}
          <button type="submit" form="edit-payslip-form" className="btn btn-primary" disabled={busy || loading}>
            <Icon name="wallet" size={15} />
            Pay {money(previewNet)}
          </button>
        </>
      }
    >
      <form id="edit-payslip-form" noValidate onSubmit={(e) => (e.preventDefault(), loading || save(true))}>
        <div className="form-grid">
          <div className="form-section">Earnings</div>
          <FI label="Base Salary (PKR)" type="number" min={0} name="baseSalary" value={f.baseSalary} disabled hint="Change it in Salary Structure." />
          <FI label="Allowances (PKR)" type="number" min={0} name="allowances" value={f.allowances} disabled hint="Change it in Salary Structure." />
          <FI label="Bonus / Incentive (PKR)" type="number" min={0} name="bonus" value={f.bonus} onChange={(e) => up({ bonus: e.target.value })} />
          <div className="form-section">Attendance &amp; Deductions</div>
          <FI label="Working Days / Month" type="number" name="workingDays" value={f.workingDays} disabled hint="Change it in Salary Structure." />
          <FI
            label="Absent Days"
            type="number"
            min={0}
            max={31}
            name="absentDays"
            value={f.absentDays}
            onChange={(e) => {
              // Same rules as payroll, with the typed absent days in place of the recorded ones.
              const tally = { late: 0, leave: 0, ...live?.tally, absent: Math.max(0, +e.target.value || 0) };
              const cut = salaryCut(tally, live?.rules ?? { freeAbsences: 0, rules: [] }, fixed.base, fixed.days);
              up({ absentDays: e.target.value, attendanceDeduction: String(cut.amount) });
            }}
          />
          <FI
            label="Attendance Deduction (PKR)"
            hint="Auto-calculated from absent days; you can override manually."
            type="number"
            min={0}
            name="attendanceDeduction"
            value={f.attendanceDeduction}
            onChange={(e) => up({ attendanceDeduction: e.target.value })}
          />
          <FI label="Other Deductions (PKR)" hint={v.getStaffSalary(p.staff_id)?.deductionType || p.deductionNote || "Change it in Salary Structure."} type="number" name="otherDeduction" value={f.otherDeduction} disabled />
          <div className="form-section">Payment</div>
          <Field label="Payment method">
            <Sel name="method" value={method} onChange={setMethod} opts={PAYROLL_METHODS} />
          </Field>
          <FI label="Payment date" type="date" name="paidDate" value={paidDate} max={v.today} onChange={(e) => setPaidDate(e.target.value)} />
          <div className="box span2">
            <div className="sum-line total">
              <span>Net salary payable</span>
              <span>{money(previewNet)}</span>
            </div>
          </div>
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- disburse / mark payslip(s) paid ---------- */
function PaySlipForm({ ids, open, onClose }: OP & { ids: string[] }) {
  const v = useAcView();
  const { guard, acLog } = useAcUi();
  const slips = ids.map((id) => v.payslip(id)).filter((x): x is PayrollSlip => Boolean(x && x.status !== "Paid"));
  const [method, setMethod] = useState<string>("Bank Transfer");
  const [paidDate, setPaidDate] = useState(v.today);
  const [ref, setRef] = useState("");
  const [err, setErr] = useState("");
  const [busy, run] = useSubmit(setErr);
  if (!slips.length) return null;

  const totalNet = slips.reduce((a, p) => a + p.netPayable, 0);
  const singleStaff = slips.length === 1 ? v.getStaff(slips[0]!.staff_id) : null;

  const save = () => {
    if (!guard()) return;
    if (!paidDate) return setErr("Choose a payment date.");
    if (paidDate > v.today) return setErr("Payment date cannot be in the future.");
    void run(async () => {
      const n = await v.markPayslipsPaid(
        slips.map((s) => s.id),
        { method: method as PayrollPaymentMethod, paidDate, ref }
      );
      const paid = n === slips.length ? ` · ${money(totalNet)} disbursed via ${method}` : ` via ${method}; ${slips.length - n} were already paid`;
      acLog("setup", `${n} salary payslip${n === 1 ? "" : "s"} paid`, paid.replace(/^ · /, ""));
      onClose();
      designToast(`${n} payslip${n === 1 ? "" : "s"} marked Paid${paid}.`, "ok");
    });
  };

  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={slips.length === 1 ? `Disburse Salary · ${singleStaff?.name ?? slips[0]!.id}` : `Disburse ${slips.length} Approved Payslips`}
      sub={slips.length === 1 ? `${slips[0]!.id} · ${monthLabel(slips[0]!.month)}` : `Total disbursement ${money(totalNet)}`}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button type="submit" form="pay-slip-form" className="btn btn-primary" disabled={busy}>
            <Icon name="wallet" size={15} />
            Confirm Disbursement
          </button>
        </>
      }
    >
      <form id="pay-slip-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          <div className="box span2">
            <div className="sum-line">
              <span>Payslips selected</span>
              <span>{slips.length}</span>
            </div>
            <div className="sum-line total">
              <span>Total Net Payable</span>
              <span>{money(totalNet)}</span>
            </div>
          </div>
          <Field label="Payment Method">
            <Sel name="method" value={method} onChange={setMethod} opts={PAYROLL_METHODS} />
          </Field>
          <FI label="Payment Date" req type="date" name="paidDate" value={paidDate} max={v.today} onChange={(e) => setPaidDate(e.target.value)} />
          <FI label="Bank / Transfer Reference" cls="span2" type="text" name="ref" placeholder="e.g. IBFT batch ref, cheque no., or cash voucher" value={ref} onChange={(e) => setRef(e.target.value)} />
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- generate monthly payroll ---------- */
function GenPayrollForm({ open, onClose }: OP) {
  const v = useAcView();
  const { guard, setUi, acLog } = useAcUi();
  const months = monthWindow(-1, 2);
  const [month, setMonth] = useState(v.curMonth);
  const [roleFilter, setRoleFilter] = useState("all");
  const [useAtt, setUseAtt] = useState(true);
  const [err, setErr] = useState("");
  const [busy, run] = useSubmit(setErr);
  // Database mode: the server computes the preview with the same code that creates the payslips.
  const [server, setServer] = useState<{ eligible: number; newCount: number; totalNet: number; withoutSalary: string[] } | null>(null);
  const { previewPayroll, payrollSlips } = v;
  useEffect(() => {
    let live = true;
    setServer(null);
    previewPayroll({ month, roleFilter, useAttendanceDeductions: useAtt })
      .then((r) => live && setServer(r))
      .catch((e: unknown) => live && setErr(e instanceof Error ? e.message : "Could not load the payroll preview."));
    return () => {
      live = false;
    };
  }, [month, roleFilter, useAtt, previewPayroll, payrollSlips]);

  const localStaff = v.staff.filter(
    (s) => s.status !== "Inactive" && (roleFilter === "all" || s.role === roleFilter)
  );
  const localNew = localStaff.filter(
    (s) => !v.payrollSlips.some((p) => p.staff_id === s.id && p.month === month)
  );
  const localFresh = localNew.filter((s) => v.getStaffSalary(s.id));
  const localTotal = localFresh.reduce((acc, s) => {
    const cfg = v.getStaffSalary(s.id)!;
    const abs = useAtt ? v.getStaffAttendanceTally(s.id, month).absent : 0;
    const attDed = useAtt && abs > 0 && cfg.workingDaysPerMonth > 0 ? Math.round((cfg.baseSalary / cfg.workingDaysPerMonth) * abs) : 0;
    return acc + payslipNet({ baseSalary: cfg.baseSalary, allowances: cfg.allowances, bonus: 0, attendanceDeduction: attDed, otherDeduction: cfg.defaultDeduction });
  }, 0);
  const db = isSupabaseConfigured();
  const eligible = db ? server?.eligible ?? 0 : localStaff.length;
  const freshCount = db ? server?.newCount ?? 0 : localFresh.length;
  const estTotal = db ? server?.totalNet ?? 0 : localTotal;
  const withoutSalary = db ? server?.withoutSalary ?? [] : localNew.filter((s) => !v.getStaffSalary(s.id)).map((s) => s.name);

  const save = () => {
    if (!guard()) return;
    if (db && !server) return setErr("The preview is still loading. Try again in a moment.");
    if (!freshCount) return setErr(withoutSalary.length ? `Set a salary structure first for: ${withoutSalary.join(", ")}.` : `Payslips for ${monthLabel(month)} already exist for all matching staff.`);
    void run(async () => {
      const n = await v.generateMonthlyPayroll({ month, roleFilter, useAttendanceDeductions: useAtt });
      setUi({ prTab: "run", prMonth: month, prRole: roleFilter, prStatus: "all", prQ: "" });
      acLog("setup", `${n} payroll slip${n === 1 ? "" : "s"} generated for ${monthLabel(month)}`, `Est. total ${money(estTotal)}`);
      onClose();
      designToast(`${n} payslip${n === 1 ? "" : "s"} generated for ${monthLabel(month)}.`, "ok");
    });
  };

  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title="Generate Monthly Payroll"
      sub="Create draft payslips for active campus staff using their salary structures and attendance."
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button type="submit" form="gen-payroll-form" className="btn btn-primary" disabled={busy}>
            <Icon name="briefcase" size={15} />
            Generate Payslips
          </button>
        </>
      }
    >
      <form id="gen-payroll-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          <Field label="Payroll Month">
            <Sel name="month" value={month} onChange={setMonth} opts={months.map((m) => [m, monthLabel(m)] as [string, string])} />
          </Field>
          <Field label="Staff Role">
            <Sel
              name="roleFilter"
              value={roleFilter}
              onChange={setRoleFilter}
              opts={[
                ["all", "All Campus Staff"],
                ["Teacher", "Teachers Only"],
                ["School Admin", "School Admin"],
                ["Accountant", "Accountant"],
                ["Support", "Support Staff"],
              ]}
            />
          </Field>
          <label className="check span2">
            <input type="checkbox" checked={useAtt} onChange={(e) => setUseAtt(e.target.checked)} /> Auto-deduct absent days from Staff Attendance register
          </label>
          <div className="box span2">
            <div className="sum-line">
              <span>Eligible staff</span>
              <span>{eligible}</span>
            </div>
            <div className="sum-line">
              <span>Already generated for {monthLabel(month)}</span>
              <span>{Math.max(0, eligible - freshCount - withoutSalary.length)}</span>
            </div>
            {withoutSalary.length ? (
              <div className="sum-line">
                <span>Skipped, no salary structure</span>
                <span>{withoutSalary.join(", ")}</span>
              </div>
            ) : null}
            <div className="sum-line total">
              <span>New payslips to generate</span>
              <span>
                {freshCount} · {money(estTotal)}
              </span>
            </div>
          </div>
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}

/* ---------- edit staff salary structure ---------- */
function EditSalaryForm({ staffId, open, onClose }: OP & { staffId: string }) {
  const v = useAcView();
  const { guard, acLog } = useAcUi();
  const s = v.getStaff(staffId);
  const cfg = v.getStaffSalary(staffId);
  const [f, setF] = useState({
    baseSalary: cfg ? String(cfg.baseSalary) : "",
    allowances: String(cfg?.allowances ?? 0),
    defaultDeduction: String(cfg?.defaultDeduction ?? 0),
    workingDaysPerMonth: String(cfg?.workingDaysPerMonth ?? 26),
    // A type that is not in the list is shown as "Other" with its text.
    deductionType: !cfg?.deductionType ? "" : DEDUCTION_TYPES.includes(cfg.deductionType) ? cfg.deductionType : "Other",
    deductionOther: cfg?.deductionType && !DEDUCTION_TYPES.includes(cfg.deductionType) ? cfg.deductionType : "",
    bankName: cfg?.bankName ?? "",
    bankAccount: cfg?.bankAccount ?? "",
  });
  const [err, setErr] = useState("");
  const [busy, run] = useSubmit(setErr);
  if (!s) return null;

  const up = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const save = () => {
    if (!guard()) return;
    if (!f.baseSalary.trim()) return setErr("Enter the base salary.");
    const base = +f.baseSalary;
    const allow = +f.allowances;
    const ded = +f.defaultDeduction;
    const wd = +f.workingDaysPerMonth;
    if ([base, allow, ded].some((x) => !Number.isFinite(x) || x < 0)) {
      return setErr("Base salary, allowances, and default deduction must be 0 or more.");
    }
    if (!Number.isFinite(wd) || wd < 1 || wd > 31) {
      return setErr("Working days per month must be between 1 and 31.");
    }
    const type = f.deductionType === "Other" ? f.deductionOther.trim() : f.deductionType;
    if (ded > 0 && !type) return setErr("Choose what the deduction is for.");
    void run(async () => {
      await v.updateStaffSalary(staffId, {
        baseSalary: Math.round(base),
        allowances: Math.round(allow),
        defaultDeduction: Math.round(ded),
        deductionType: ded > 0 ? type : undefined,
        workingDaysPerMonth: Math.round(wd),
        bankName: f.bankName.trim(),
        bankAccount: f.bankAccount.trim(),
      });
      acLog("setup", `Salary structure updated · ${s.name}`, `Gross ${money(base + allow)} / month`);
      onClose();
      designToast(`${s.name} salary structure updated to ${money(base + allow)} per month.`, "ok");
    });
  };

  return (
    <DesignModal
      open={open}
      onClose={onClose}
      title={`Salary Structure · ${s.name}`}
      sub={`${s.role} · ${s.assignment}`}
      foot={
        <>
          <CancelBtn onClick={onClose} />
          <button type="submit" form="edit-salary-form" className="btn btn-primary" disabled={busy}>
            <Icon name="save" size={15} />
            Save Salary
          </button>
        </>
      }
    >
      <form id="edit-salary-form" noValidate onSubmit={(e) => (e.preventDefault(), save())}>
        <div className="form-grid">
          <FI label="Base Salary (PKR)" req type="number" min={0} name="baseSalary" value={f.baseSalary} onChange={(e) => up({ baseSalary: e.target.value })} />
          <FI label="Monthly Allowances (PKR)" type="number" min={0} name="allowances" value={f.allowances} onChange={(e) => up({ allowances: e.target.value })} />
          <FI label="Default Deduction (PKR)" type="number" min={0} name="defaultDeduction" value={f.defaultDeduction} onChange={(e) => up({ defaultDeduction: e.target.value })} />
          <Field label="Deduction type" div>
            <Sel name="deductionType" value={f.deductionType} onChange={(x) => up({ deductionType: x })} opts={[["", "Choose type"], ...DEDUCTION_TYPES.map((t) => [t, t] as [string, string]), ["Other", "Other"]]} />
          </Field>
          {f.deductionType === "Other" ? <FI label="Deduction note" cls="span2" type="text" name="deductionOther" placeholder="What is it for?" value={f.deductionOther} onChange={(e) => up({ deductionOther: e.target.value })} /> : null}
          <FI label="Working Days / Month" type="number" min={1} max={31} name="workingDaysPerMonth" value={f.workingDaysPerMonth} onChange={(e) => up({ workingDaysPerMonth: e.target.value })} />
          <FI label="Bank Name" type="text" name="bankName" placeholder="e.g. Meezan Bank, HBL" value={f.bankName} onChange={(e) => up({ bankName: e.target.value })} />
          <FI label="Bank Account / IBAN" type="text" name="bankAccount" placeholder="Account number or IBAN" value={f.bankAccount} onChange={(e) => up({ bankAccount: e.target.value })} />
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignModal>
  );
}
