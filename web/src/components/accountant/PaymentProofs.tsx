"use client";

/** Proofs parents sent: view the file, then record the payment or reject it with a reason. */
import React, { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { useAcUi, useAcView } from "@/components/accountant/acUi";
import { fdate, monthLabel } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { isSupabaseConfigured } from "@/lib/supabase/env";

type Proof = { id: string; challanNo: string; month: string; student: string; className: string; sentAt: string; url: string | null };

export function PaymentProofs() {
  const { open } = useAcUi();
  const v = useAcView();
  const [list, setList] = useState<Proof[]>([]);
  const [rejecting, setRejecting] = useState("");
  const [reason, setReason] = useState("");
  const load = useCallback(() => {
    if (!isSupabaseConfigured()) return;
    fetch("/api/accountant/payment-proofs")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { proofs?: Proof[] } | null) => j?.proofs && setList(j.proofs))
      .catch(() => {});
  }, []);
  // A recorded payment answers a proof, so the list is read again when the receipts change.
  useEffect(load, [load, v.payments.length]);

  const reject = async (id: string) => {
    const res = await fetch("/api/accountant/payment-proofs", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, reason }) });
    const json = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) return void designToast(json?.error ?? "Could not reject the proof.", "error");
    setRejecting("");
    setReason("");
    designToast("Proof rejected", "ok", "The parent can see the reason.");
    load();
  };

  if (!list.length) return null;
  return (
    <div className="card mb" style={{ padding: 16 }}>
      <b>Payment proofs from parents ({list.length})</b>
      {list.map((p) => (
        <div key={p.id} className="row mt-s" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ flex: "1 1 220px", minWidth: 0 }}>
            {p.student} · {p.className} · {monthLabel(p.month)}
            <span className="sm muted"> · sent {fdate(p.sentAt.slice(0, 10))}</span>
          </span>
          {p.url ? (
            <a className="btn btn-sm" href={p.url} target="_blank" rel="noreferrer">
              <Icon name="eye" size={13} />
              View
            </a>
          ) : null}
          <button type="button" className="btn btn-sm btn-primary" onClick={() => open({ kind: "pay", id: p.challanNo })}>
            <Icon name="check" size={13} />
            Record Payment
          </button>
          {rejecting === p.id ? (
            <>
              <input type="text" className="sg-input" maxLength={200} placeholder="Why is it rejected?" aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
              <button type="button" className="btn btn-sm" onClick={() => void reject(p.id)}>
                Confirm
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setRejecting(p.id); setReason(""); }}>
              <Icon name="x" size={13} />
              Reject
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
