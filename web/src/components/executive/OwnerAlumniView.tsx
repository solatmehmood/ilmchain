"use client";

/* App-only (owner, 2026-12-25, database mode): the School Owner's alumni directory, in the same order as the other pages. */

import { Select } from "@/components/design/Select";
import React, { useEffect, useState } from "react";
import { fdate } from "@/lib/design/charts";
import { downloadCSV } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";
import { ExportBtn, GpHead, GpStat, Person, Segx, tblEmpty } from "@/components/executive/gpKit";

type Alumnus = { id: string; roll_no: number | null; full_name: string; class_name: string; status: "passed_out" | "left"; left_on: string | null; guardian_name: string; guardian_phone: string; campus: string; session: string };

const STATUS = { passed_out: "Passed Out", left: "Left School" } as const;

export function OwnerAlumniView() {
  const [rows, setRows] = useState<Alumnus[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [session, setSession] = useState("all");
  const [campus, setCampus] = useState("all");
  const [q, setQ] = useState("");

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/alumni", { cache: "no-store" }).catch(() => null);
      const json = await res?.json().catch(() => null);
      if (!res?.ok) return setError(json?.error || "Could not load alumni.");
      setRows(json.alumni as Alumnus[]);
    })();
  }, []);

  const all = rows ?? [];
  const opts = (key: "session" | "campus") => [...new Set(all.map((a) => a[key]).filter(Boolean))].sort();
  const scoped = all.filter((a) => (session === "all" || a.session === session) && (campus === "all" || a.campus === campus));
  const needle = q.trim().toLowerCase();
  const shown = scoped.filter((a) => (tab === "all" || a.status === tab) && (!needle || String(a.roll_no) === needle || `${a.full_name} ${a.guardian_name} ${a.class_name}`.toLowerCase().includes(needle)));
  const n = (st: Alumnus["status"]) => scoped.filter((a) => a.status === st).length;

  const exportCsv = () => {
    if (!shown.length) return designToast("Nothing to export", "warn", "No alumni match these filters.");
    downloadCSV("ilmchain-alumni.csv", [
      ["Student", "Roll No", "Last Class", "Session", "Campus", "Guardian", "Guardian Phone", "Left On", "Status"],
      ...shown.map((a) => [a.full_name, a.roll_no ?? "", a.class_name, a.session, a.campus, a.guardian_name, a.guardian_phone ?? "", a.left_on ?? "", STATUS[a.status]]),
    ]);
    designToast("Alumni exported", "ok", `${shown.length} row${shown.length === 1 ? "" : "s"}`);
  };

  const select = (label: string, value: string, onPick: (v: string) => void, first: string, list: string[]) => (
    <Select className="input" style={{ width: "auto", height: 34 }} value={value} onChange={(e) => onPick(e.target.value)} aria-label={label}>
      <option value="all">{first}</option>
      {list.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </Select>
  );

  return (
    <>
      <GpHead title="Alumni" sub="Students who passed out or left, across all campuses." actions={<ExportBtn onClick={exportCsv} />} />
      <div className="card mb">
        <div className="cf-bar" style={{ borderBottom: 0 }}>
          <Segx
            opts={[
              ["all", "All"],
              ["passed_out", "Passed Out"],
              ["left", "Left School"],
            ]}
            cur={tab}
            onPick={setTab}
          />
          <span className="grow" />
          {select("Filter by session", session, setSession, "All Sessions", opts("session"))}
          {select("Filter by campus", campus, setCampus, "All Campuses", opts("campus"))}
        </div>
      </div>
      <div className="stats stats-4">
        <GpStat label="Total alumni" value={scoped.length} sub="Passed out and left" />
        <GpStat label="Passed out" value={n("passed_out")} sub="Completed their studies here" />
        <GpStat label="Left school" value={n("left")} sub="Left before finishing" />
        <GpStat label="Campuses" value={new Set(scoped.map((a) => a.campus)).size} sub="With alumni records" />
      </div>
      <div className="card">
        <div className="cf-bar">
          <input type="search" className="input cf-search" placeholder="Search alumni" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search alumni" />
          <span className="grow" />
          <span className="sm muted">{shown.length} shown</span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Last Class</th>
                <th>Campus</th>
                <th>Guardian</th>
                <th>Left On</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.length
                ? shown.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <Person name={a.full_name} sub={`Roll No. ${a.roll_no ?? "—"}`} />
                      </td>
                      <td className="nw">
                        {a.class_name}
                        <div className="sm muted">{a.session}</div>
                      </td>
                      <td>{a.campus}</td>
                      <td>
                        {a.guardian_name}
                        {a.guardian_phone ? <div className="sm muted">{a.guardian_phone}</div> : null}
                      </td>
                      <td className="nw">{a.left_on ? fdate(a.left_on) : "—"}</td>
                      <td className="nw">{STATUS[a.status]}</td>
                    </tr>
                  ))
                : tblEmpty(6, error || (rows === null ? "Loading…" : all.length ? "No alumni match these filters." : "No alumni yet. Students appear here after a new year is started."))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
