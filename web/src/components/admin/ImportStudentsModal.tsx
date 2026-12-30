"use client";

import React, { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { DesignModal } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { designToast } from "@/lib/design/toasts";
import { downloadCSV } from "@/lib/utils/format";
import { useAdmin } from "@/lib/services/adminStore";
import { useAdminView } from "@/components/admin/adminUi";
import {
  buildStudentCsvTemplate,
  parseStudentsCsv,
  type ParsedStudentCsvResult,
} from "@/lib/utils/studentCsv";

export function ImportStudentsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { importStudents, getDefaultDiscountPct } = useAdmin();
  const v = useAdminView();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ParsedStudentCsvResult | null>(null);
  const [genChallan, setGenChallan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const defaultMonth = v.today.slice(0, 7);

  const reset = () => {
    setFileName("");
    setParsed(null);
    setGenChallan(false);
    setBusy(false);
    setDragOver(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleClose = () => {
    if (busy) return;
    reset();
    onClose();
  };

  const handleFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith(".csv") && !file.type.includes("csv") && !file.type.includes("text")) {
      designToast("Please choose a .csv file.", "error");
      return;
    }
    try {
      const text = await file.text();
      const res = parseStudentsCsv(text, v.classLabels, defaultMonth, getDefaultDiscountPct);
      setFileName(file.name);
      setParsed(res);
    } catch {
      designToast("Could not read that CSV file.", "error");
    }
  };

  const downloadTemplate = () => {
    const rows = buildStudentCsvTemplate(v.classLabels, defaultMonth);
    downloadCSV("ilmchain-students-sample.csv", rows);
    designToast("Sample CSV downloaded.", "ok", "Follow this column pattern to add your students and upload it here.");
  };

  const validRows = parsed ? parsed.rows.filter((r) => r.errors.length === 0) : [];
  const tooMany = validRows.length > 500;
  // Same name in the same class: two children can share one, so warn and still import.
  const nameKey = (name: string, cls: string) => `${name.trim().replace(/\s+/g, " ").toLowerCase()}|${cls}`;
  const enrolled = new Set(v.students.map((s) => nameKey(s.name, s.className)));
  const inFile = new Map<string, number>();
  for (const r of validRows) inFile.set(nameKey(r.data.full_name, r.data.class_name), (inFile.get(nameKey(r.data.full_name, r.data.class_name)) ?? 0) + 1);
  const dupNote = (r: (typeof validRows)[number]) => {
    const k = nameKey(r.data.full_name, r.data.class_name);
    return enrolled.has(k) ? "Already in this class" : (inFile.get(k) ?? 0) > 1 ? "Twice in this file" : "";
  };
  const dupCount = validRows.filter(dupNote).length;

  const runImport = async () => {
    if (busy || validRows.length === 0 || tooMany) return;
    setBusy(true);
    try {
      const res = await importStudents(
        validRows.map((r) => ({ rowNum: r.rowNum, data: r.data })),
        genChallan
      );
      const challanNote = res.challansCreated ? ` · ${res.challansCreated} fee challan(s) generated` : "";
      const failNote = res.failed.length ? ` · ${res.failed.length} skipped by server` : "";
      designToast(
        `${res.imported} student${res.imported === 1 ? "" : "s"} imported.`,
        res.failed.length || res.skippedGrades?.length || res.challanError ? "warn" : "ok",
        `Added to ${v.campusName}${challanNote}${failNote}${res.skippedGrades?.length ? ` · no fee challan for ${res.skippedGrades.join(", ")} (no fee structure)` : ""}${res.challanError ? ` · fee challans failed: ${res.challanError}` : ""}.`
      );
      reset();
      onClose();
    } catch (err) {
      designToast(err instanceof Error ? err.message : "Bulk student import failed.", "error");
      setBusy(false);
    }
  };

  return (
    <DesignModal
      open={open}
      onClose={handleClose}
      title="Import Students From CSV"
      sub={`${v.campusName} · Upload a CSV spreadsheet to add students in bulk (up to 500 rows)`}
      width={720}
      foot={
        <>
          <button type="button" className="btn" onClick={downloadTemplate} disabled={busy}>
            <Icon name="download" size={14} />
            Download Sample CSV
          </button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn" onClick={handleClose} disabled={busy}>
            <Icon name="x" size={14} />
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || validRows.length === 0 || tooMany}
            onClick={runImport}
          >
            <Upload size={14} className="ic" />
            {busy ? "Importing…" : `Import ${validRows.length || ""} Student${validRows.length === 1 ? "" : "s"}`}
          </button>
        </>
      }
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
        style={{
          border: `1.5px dashed ${dragOver ? "var(--blue)" : "var(--border-2)"}`,
          borderRadius: 10,
          background: dragOver ? "var(--blue-soft)" : "var(--fill-2)",
          padding: "20px 16px",
          textAlign: "center",
          marginBottom: 14,
          transition: "border-color 150ms ease, background 150ms ease",
        }}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <Upload size={18} className="ic" />
          <span className="strong">{fileName || "Drop a CSV file here, or browse from your computer"}</span>
        </div>
        <div className="sm muted" style={{ marginBottom: 10 }}>
          Required columns: <strong>Name</strong>, <strong>Class</strong>, <strong>Guardian</strong>. Optional: Gender, Phone, Email, Admitted On, Discount Type/Value/Unit/Note.
        </div>
        <div style={{ display: "inline-flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
          >
            <Icon name="file" size={13} />
            {fileName ? "Choose Another File" : "Choose CSV File"}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={downloadTemplate}
            disabled={busy}
          >
            <Icon name="download" size={13} />
            Download Sample CSV
          </button>
          {parsed ? (
            <button type="button" className="btn btn-sm" onClick={reset} disabled={busy}>
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {v.classLabels.length ? (
        <div className="sm muted" style={{ marginBottom: 12 }}>
          <strong>Valid classes on this campus:</strong> {v.classLabels.join(", ")}
        </div>
      ) : null}

      {parsed?.fatalError ? (
        <div className="danger-box">
          <Icon name="alert" size={18} />
          <div>{parsed.fatalError}</div>
        </div>
      ) : null}

      {parsed && !parsed.fatalError ? (
        <>
          {tooMany ? (
            <p className="sec" role="alert" style={{ color: "var(--red)", marginBottom: 10 }}>
              This file has {validRows.length} valid rows. One import takes at most 500 students: split the file and upload it in parts.
            </p>
          ) : null}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
              marginBottom: 10,
            }}
          >
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span className="badge b-green">{parsed.validCount} ready to import</span>
              {dupCount > 0 ? <span className="badge b-amber">{dupCount} possible duplicate{dupCount === 1 ? "" : "s"} (will still be imported)</span> : null}
              {parsed.errorCount > 0 ? (
                <span className="badge b-red">{parsed.errorCount} row{parsed.errorCount === 1 ? "" : "s"} with errors (will be skipped)</span>
              ) : null}
            </div>
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 7,
                fontSize: 12.5,
                color: "var(--text-2)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={genChallan}
                onChange={(e) => setGenChallan(e.target.checked)}
                style={{ accentColor: "var(--blue)" }}
              />
              <span>Generate current-month fee challans</span>
            </label>
          </div>

          <div
            className="table-wrap"
            style={{
              maxHeight: 280,
              overflowY: "auto",
              border: "1px solid var(--border)",
              borderRadius: 8,
            }}
          >
            <table className="table compact csv-preview">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Student</th>
                  <th>Class</th>
                  <th>Guardian</th>
                  <th>Discount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {parsed.rows.slice(0, 100).map((r) => {
                  const ok = r.errors.length === 0;
                  return (
                    <tr key={r.rowNum}>
                      <td className="mono sm">#{r.rowNum}</td>
                      <td>
                        <div className="strong">{r.data.full_name || "—"}</div>
                        {r.data.gender ? <div className="sm muted">{r.data.gender}</div> : null}
                        {ok && dupNote(r) ? <div className="sm" style={{ color: "var(--amber-tx)" }}>{dupNote(r)}</div> : null}
                      </td>
                      <td className="nw">{r.data.class_name || "—"}</td>
                      <td>
                        <div>{r.data.guardian_name || "—"}</div>
                        <div className="sm muted csv-contact">
                          {[r.data.guardian_phone, r.data.guardian_email].filter(Boolean).join(" · ") || "—"}
                        </div>
                      </td>
                      <td className="nw sm">
                        {r.data.concession_type === "None"
                          ? "None"
                          : `${r.data.concession_type} (${r.data.concession_unit === "pkr" ? `PKR ${r.data.concession_value}` : `${r.data.concession_value}%`})`}
                      </td>
                      <td>
                        {ok ? (
                          <span className="badge b-green">Ready</span>
                        ) : (
                          <span className="sm" style={{ color: "var(--red-tx)", fontWeight: 500 }}>
                            {r.errors.join(" ")}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {parsed.rows.length > 100 ? (
            <div className="sm muted" style={{ marginTop: 6 }}>
              Showing first 100 of {parsed.rows.length} rows. All {parsed.validCount} valid rows will be imported.
            </div>
          ) : null}
        </>
      ) : null}
    </DesignModal>
  );
}
