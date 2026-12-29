"use client";

/** Optional payment screenshot: a picker for the Record Payment drawer and a view/add/replace/remove panel for the receipt preview. */

import { uploadKeys } from "@/components/design/kit";
import React, { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { designToast } from "@/lib/design/toasts";
import { useAcView } from "@/components/accountant/acUi";

const ACCEPT = "image/png,image/jpeg,image/webp,application/pdf";
const MAX_RAW = 10 * 1024 * 1024;

/** Returns a plain error message for a file the accountant picked, or "" when it is fine. */
export function proofFileError(f: File): string {
  if (!(f.type.startsWith("image/") || f.type === "application/pdf")) return "Choose a screenshot (PNG, JPG, WebP) or a small PDF.";
  if (f.size > MAX_RAW) return "File is too large (max 10 MB).";
  if (f.size === 0) return "This file is empty.";
  return "";
}

/** File picker for the pay drawer. The file is uploaded after the payment is saved. */
export function ProofPicker({ file, onPick, onError }: { file: File | null; onPick: (f: File | null) => void; onError: (m: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) return setPreview("");
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return (
    <div className="proof-pick" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <label {...uploadKeys} className="btn btn-sm" style={{ cursor: "pointer" }}>
        <Icon name="upload" size={14} />
        {file ? "Change file" : "Choose screenshot"}
        <input
          ref={input}
          type="file"
          name="proof"
          accept={ACCEPT}
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            e.target.value = "";
            if (!f) return;
            const err = proofFileError(f);
            if (err) return onError(err);
            onError("");
            onPick(f);
          }}
        />
      </label>
      {file ? (
        <>
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Payment proof preview" style={{ height: 38, width: 38, objectFit: "cover", borderRadius: 6, border: "1px solid var(--border)" }} />
          ) : null}
          <span style={{ fontSize: 12.5 }}>{file.name}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onPick(null)} aria-label="Remove chosen file">
            <Icon name="x" size={13} />
          </button>
        </>
      ) : (
        <span style={{ fontSize: 12.5, color: "var(--text-2)" }}>Optional. PNG, JPG, WebP or a small PDF.</span>
      )}
    </div>
  );
}

/** Proof row of the receipt preview (never printed: it sits outside the receipt document). */
export function ProofPanel({ receiptId }: { receiptId: string }) {
  const v = useAcView();
  const p = v.payments.find((x) => x.id === receiptId);
  const picker = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const has = !!p?.proofPath;
  useEffect(() => setUrl(null), [p?.proofPath]);
  if (!p) return null;

  const view = async () => {
    setBusy(true);
    try {
      const u = await v.proofUrl(receiptId);
      if (!u) designToast("No proof attached to this receipt.", "info");
      else setUrl(u);
    } catch (e) {
      designToast(e instanceof Error ? e.message : "Could not open the proof.", "error");
    } finally {
      setBusy(false);
    }
  };
  const save = async (f: File) => {
    const err = proofFileError(f);
    if (err) return designToast(err, "error");
    setBusy(true);
    try {
      await v.attachProof(receiptId, f);
      designToast(has ? "Proof replaced." : "Proof attached.", "ok");
    } catch (e) {
      designToast(e instanceof Error ? e.message : "Could not upload the proof.", "error");
    } finally {
      setBusy(false);
    }
  };
  const isPdf = !!url && (url.startsWith("data:application/pdf") || /\.pdf(\?|$)/i.test(url));

  return (
    <div className="proof-panel no-print" style={{ marginTop: 14, padding: 12, border: "1px solid var(--border)", borderRadius: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <strong style={{ fontSize: 13 }}>Payment proof</strong>
        <span style={{ fontSize: 12.5, color: "var(--text-2)" }}>{has ? "Screenshot attached." : "No screenshot attached."}</span>
        <span style={{ flex: 1 }} />
        {has ? (
          <button type="button" className="btn btn-sm" disabled={busy} onClick={view}>
            <Icon name="eye" size={14} />
            View proof
          </button>
        ) : null}
        <button type="button" className="btn btn-sm" disabled={busy} onClick={() => picker.current?.click()}>
          <Icon name="upload" size={14} />
          {has ? "Replace" : "Add proof"}
        </button>
        {has ? (
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setConfirm(true)}>
            <Icon name="trash" size={14} />
            Remove
          </button>
        ) : null}
        <input
          ref={picker}
          type="file"
          accept={ACCEPT}
          hidden
          aria-label="Choose payment proof"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void save(f);
          }}
        />
      </div>
      {url ? (
        <div style={{ marginTop: 10 }}>
          {isPdf ? (
            <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-sm">Open PDF</a>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="Payment proof" style={{ maxWidth: "100%", maxHeight: 420, borderRadius: 8, border: "1px solid var(--border)" }} />
          )}
        </div>
      ) : null}
      <ConfirmPopup
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Remove proof"
        heading="Remove this payment proof?"
        description="The screenshot is deleted. The payment and receipt stay as they are."
        tone="danger"
        confirmLabel="Remove"
        onConfirm={async () => {
          try {
            await v.removeProof(receiptId);
            designToast("Proof removed.", "ok");
          } catch (e) {
            designToast(e instanceof Error ? e.message : "Could not remove the proof.", "error");
          }
          setConfirm(false);
        }}
      />
    </div>
  );
}
