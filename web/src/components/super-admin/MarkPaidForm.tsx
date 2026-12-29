"use client";

import { DateField } from "@/components/design/CalendarFilter";
import { Select } from "@/components/design/Select";
import React, { useState } from "react";
import { uploadKeys, DesignModal, Field, FormError } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { MAX_PROOF_CHARS, PAYMENT_METHODS_RECEIVED, type NewPayment } from "@/lib/config/payments";
import { compressImageFile } from "@/lib/utils/imageCompression";
import { getAppToday } from "@/lib/config/demoDate";
import type { School } from "@/lib/types/domain";

/** "Mark Paid": what was received, saved to Payment History. Mounted per school, so the fields start fresh. */
export function MarkPaidForm({ school, onClose, onSave }: { school: School; onClose: () => void; onSave: (p: NewPayment) => Promise<boolean> }) {
  const today = getAppToday();
  const [amount, setAmount] = useState(String(school.monthlyFeePKR || ""));
  const [method, setMethod] = useState<string>(PAYMENT_METHODS_RECEIVED[0]);
  const [reference, setReference] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  const [proof, setProof] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { dataUrl } = await compressImageFile(file, "payment-proof");
      if (dataUrl.length > MAX_PROOF_CHARS) return setErr("This picture is too large. Please use a smaller screenshot.");
      setErr("");
      setProof(dataUrl);
    } catch (x) {
      setErr(x instanceof Error ? x.message : "Could not read this picture.");
    }
  };
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!Number.isInteger(n) || n < 1) return setErr("Enter the amount received, in whole rupees.");
    if (!paidOn || paidOn > today) return setErr("Enter the date it was paid (not in the future).");
    setErr("");
    setBusy(true);
    const ok = await onSave({ amount_pkr: n, method, reference: reference.trim() || null, paid_on: paidOn, proof });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <DesignModal
      open
      onClose={onClose}
      title="Mark Paid"
      sub={school.name}
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Cancel
          </button>
          <button type="submit" form="mark-paid-form" className="btn btn-primary" disabled={busy}>
            <Icon name="check" size={15} />
            Save Payment
          </button>
        </>
      }
    >
      <form id="mark-paid-form" className="form-grid" noValidate onSubmit={submit}>
        <Field label="Amount received (PKR)" req>
          <input type="number" name="amount" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Method" req>
          <Select name="method" value={method} onChange={(e) => setMethod(e.target.value)}>
            {PAYMENT_METHODS_RECEIVED.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </Field>
        <Field label="Transaction ID">
          <input type="text" name="reference" maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
        <Field label="Date paid" req>
          <DateField value={paidOn} onChange={(value) => setPaidOn(value)} name="paid_on" max={today} />
        </Field>
        <div className="field span2">
          <span className="lbl">Screenshot</span>
          <div className="row" style={{ gap: 8 }}>
            <label {...uploadKeys} className="btn btn-sm" style={{ cursor: "pointer" }}>
              <Icon name="upload" size={13} />
              {proof ? "Change Screenshot" : "Upload Screenshot"}
              <input type="file" name="proof" accept="image/png,image/jpeg,image/webp" aria-label="Payment screenshot" hidden onChange={(e) => void pick(e)} />
            </label>
            {proof ? (
              <button type="button" className="btn btn-sm" onClick={() => setProof(null)}>
                <Icon name="x" size={13} />
                Remove
              </button>
            ) : null}
          </div>
          {proof ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={proof} alt="Payment screenshot" style={{ maxWidth: "100%", maxHeight: 220, marginTop: 8, borderRadius: 8, alignSelf: "flex-start" }} />
          ) : null}
          <span className="hint">Optional. PNG, JPG or WebP.</span>
        </div>
        <FormError msg={err} />
      </form>
    </DesignModal>
  );
}
