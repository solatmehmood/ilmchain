"use client";

/** Parent Fees: send a proof of payment for an unpaid month and see what happened to it. */
import React, { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { compressImageFile } from "@/lib/utils/imageCompression";

type Proof = { challanNo: string; status: "pending" | "accepted" | "rejected"; reason: string | null };

export function useParentProofs(live: boolean) {
  const [list, setList] = useState<Proof[]>([]);
  const reload = useCallback(() => {
    if (!live) return;
    fetch("/api/parent/payment-proof")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { proofs?: Proof[] } | null) => j?.proofs && setList(j.proofs))
      .catch(() => {});
  }, [live]);
  useEffect(reload, [reload]);
  return { of: (challanNo: string) => list.find((p) => p.challanNo === challanNo), reload };
}

export function ParentProof({ challanNo, proof, onSent }: { challanNo: string; proof?: Proof; onSent: () => void }) {
  const [busy, setBusy] = useState(false);
  const send = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    setBusy(true);
    try {
      const body = new FormData();
      // Pictures are shrunk first; a PDF goes as it is.
      const file = picked.type === "application/pdf" ? picked : await (await fetch((await compressImageFile(picked, "payment-proof")).dataUrl)).blob();
      body.set("file", new File([file], "proof", { type: file.type }));
      body.set("challanNo", challanNo);
      const res = await fetch("/api/parent/payment-proof", { method: "POST", body });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(json?.error ?? "Could not send the proof.");
      designToast("Proof sent", "ok", "The school office will check it.");
      onSent();
    } catch (err) {
      designToast(err instanceof Error ? err.message : "Could not send the proof.", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="row" style={{ gap: 8, padding: "0 16px 10px", flexWrap: "wrap", alignItems: "center" }}>
      {proof?.status === "pending" ? <span className="sm muted">Proof sent. The school office is checking it.</span> : null}
      {proof?.status === "rejected" ? <span className="sm muted">Proof not accepted: {proof.reason}</span> : null}
      <label className="btn btn-sm btn-ghost" style={{ cursor: "pointer" }} aria-disabled={busy}>
        <Icon name="upload" size={13} />
        {busy ? "Sending…" : proof?.status === "pending" ? "Change proof" : "Upload payment proof"}
        <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" hidden disabled={busy} onChange={(e) => void send(e)} />
      </label>
    </div>
  );
}
