"use client";

import { Select } from "@/components/design/Select";
import React, { useCallback, useEffect, useState } from "react";
import { CalendarFilter, DesignModal, PageHead } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { fdate, usd } from "@/lib/design/charts";
import { downloadCSV } from "@/lib/utils/format";
import { apiFetchPaymentProof, apiFetchPayments } from "@/lib/services/superAdminApi";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { SchoolPayment } from "@/lib/config/payments";

export function PaymentHistoryView() {
  const [rows, setRows] = useState<SchoolPayment[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [school, setSchool] = useState("");
  const [month, setMonth] = useState(""); // YYYY-MM of the date paid
  const [shot, setShot] = useState<{ school: string; src: string } | null>(null);
  const view = async (p: SchoolPayment) => {
    try {
      setShot({ school: p.school_name, src: await apiFetchPaymentProof(p.id) });
    } catch (e) {
      designToast(e instanceof Error ? e.message : "Could not open the screenshot.", "error");
    }
  };
  const load = useCallback(async () => {
    setError("");
    try {
      setRows(isSupabaseConfigured() ? await apiFetchPayments() : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load payments.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const needle = q.trim().toLowerCase();
  const schools = Array.from(new Set((rows ?? []).map((p) => p.school_name))).sort((a, b) => a.localeCompare(b));
  const list = (rows ?? []).filter(
    (p) =>
      (!school || p.school_name === school) &&
      (!month || p.paid_on.startsWith(month)) &&
      (!needle || `${p.school_name} ${p.method} ${p.reference ?? ""}`.toLowerCase().includes(needle))
  );
  const filtered = Boolean(needle || school || month);
  const reset = () => {
    setQ("");
    setSchool("");
    setMonth("");
  };
  const total = list.reduce((a, p) => a + p.amount_pkr, 0);
  const exportCsv = () =>
    downloadCSV("payment-history.csv", [
      ["Date paid", "School", "Amount (PKR)", "Method", "Transaction ID", "For due date", "Next due date"],
      ...list.map((p) => [p.paid_on, p.school_name, p.amount_pkr, p.method, p.reference ?? "", p.period_due, p.next_due]),
    ]);

  return (
    <>
      <PageHead
        title="Payment History"
        sub="Every payment received from schools. Record one with Mark Paid on Schools And Billing."
        actions={
          <button type="button" className="btn" onClick={exportCsv} disabled={!list.length}>
            <Icon name="download" size={15} />
            Export
          </button>
        }
      />
      <div className="card">
        <div className="card-body">
          <div className="row-between" style={{ gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <div className="search">
              <Icon name="search" size={15} />
              <input type="search" placeholder="Search school or transaction ID" aria-label="Search payments" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <Select className="input" style={{ width: 220 }} aria-label="Filter by school" value={school} onChange={(e) => setSchool(e.target.value)}>
                <option value="">All schools</option>
                {schools.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </Select>
              <CalendarFilter type="month" value={month} onChange={setMonth} minWidth={195} ariaLabel="Filter by month paid" />
              <button type="button" className="btn btn-sm" onClick={reset} disabled={!filtered}>
                Reset
              </button>
            </div>
            <span className="sm muted">
              {list.length} payment{list.length === 1 ? "" : "s"} · <b>{usd(total)}</b>
            </span>
          </div>
          {error ? (
            <p className="sm">
              {error}{" "}
              <button type="button" className="btn btn-sm" onClick={() => void load()}>
                Try Again
              </button>
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table sa-table pay-table">
                <thead>
                  <tr>
                    <th>Date Paid</th>
                    <th>School</th>
                    <th className="r">Amount</th>
                    <th>Method</th>
                    <th>Transaction ID</th>
                    <th>For Due Date</th>
                    <th>Next Due</th>
                    <th>Screenshot</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.id}>
                      <td className="nw" data-label="Date Paid">{fdate(p.paid_on)}</td>
                      <td data-label="School">{p.school_name}</td>
                      <td className="r strong nw" data-label="Amount">{usd(p.amount_pkr)}</td>
                      <td data-label="Method">{p.method}</td>
                      <td data-label="Transaction ID">{p.reference || "—"}</td>
                      <td className="nw" data-label="For Due Date">{fdate(p.period_due)}</td>
                      <td className="nw" data-label="Next Due">{fdate(p.next_due)}</td>
                      <td data-label="Screenshot">
                        {p.has_proof ? (
                          <button type="button" className="btn btn-sm" onClick={() => void view(p)}>
                            <Icon name="eye" size={13} />
                            View
                          </button>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!list.length ? (
                    <tr>
                      <td className="muted" colSpan={8}>
                        {rows === null ? "Loading…" : filtered ? "No payments match these filters." : "No payments recorded yet."}
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {shot ? (
        <DesignModal open onClose={() => setShot(null)} title="Payment Screenshot" sub={shot.school}>
          <img src={shot.src} alt={`Payment screenshot from ${shot.school}`} style={{ maxWidth: "100%", borderRadius: 8 }} />
        </DesignModal>
      ) : null}
    </>
  );
}
