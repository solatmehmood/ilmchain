"use client";

/** App-only page (owner, 2026-12-17): students who passed out or left the school. */

import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Badge, PageHead } from "@/components/design/kit";
import { AdStat, Person, Segx } from "@/components/admin/adKit";
import { exportList } from "@/lib/design/exportList";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { designToast } from "@/lib/design/toasts";
import { fdate } from "@/lib/design/charts";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { useAuth } from "@/components/auth/AuthProvider";

type Alumnus = { id: string; admission_no: string; full_name: string; class_name: string; status: "passed_out" | "left"; left_on: string | null; guardian_name: string; guardian_phone: string; campus: string; session: string; can_move_back: boolean };

export function AlumniView({ role }: { role: "admin" | "group" }) {
  const { activeSchool } = useAuth();
  const live = isSupabaseConfigured();
  const [rows, setRows] = useState<Alumnus[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("all");
  const [q, setQ] = useState("");
  const [session, setSession] = useState("all");
  const [back, setBack] = useState<Alumnus | null>(null);
  const moveBack = async (a: Alumnus) => {
    setBack(null);
    const res = await fetch("/api/promotion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "move_back", student_id: a.id }) }).catch(() => null);
    const json = await res?.json().catch(() => null);
    if (!res?.ok) return designToast(json?.error || "Could not move the student back. Try again.", "err");
    setRows((r) => (r ?? []).filter((x) => x.id !== a.id));
    designToast(`${a.full_name} is back in ${a.class_name}.`, "ok");
  };

  useEffect(() => {
    if (!live) return;
    void (async () => {
      const res = await fetch("/api/alumni", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok) return setError(json?.error || "Could not load alumni.");
      setRows(json.alumni as Alumnus[]);
    })();
  }, [live]);

  const all = rows ?? [];
  const sessions = [...new Set(all.map((a) => a.session).filter(Boolean))].sort().reverse();
  const needle = q.trim().toLowerCase();
  const scoped = all.filter((a) => (session === "all" || a.session === session) && (!needle || `${a.full_name} ${a.admission_no} ${a.guardian_name} ${a.class_name}`.toLowerCase().includes(needle)));
  const shown = scoped.filter((a) => tab === "all" || a.status === tab);
  const exportAlumni = () =>
    exportList("alumni.csv", ["Student", "Admission no.", "Last class", "Session", "Guardian", "Phone", "Left on", "Status"], shown, (a) => [a.full_name, a.admission_no, a.class_name, a.session, a.guardian_name, a.guardian_phone ?? "", a.left_on ?? "", a.status === "passed_out" ? "Passed Out" : "Left School"]);
  const n = (k: Alumnus["status"]) => scoped.filter((a) => a.status === k).length;
  const message = !live ? "Alumni works with the live database." : error || (rows === null ? "Loading…" : "");

  return (
    <>
      <PageHead crumb={activeSchool?.name ?? "School"} role={role === "group" ? "School Owner" : "School Admin"} title="Alumni" sub={role === "group" ? "Students who passed out or left, across all campuses." : "Students who passed out or left this campus."} actions={
        <button type="button" className="btn" onClick={exportAlumni}>
          <Icon name="download" size={14} />
          Export Alumni
        </button>
      } />
      <div className="card mb">
        <div className="toolbar" style={{ borderBottom: 0 }}>
          <Segx
            cur={tab}
            onPick={setTab}
            opts={[
              ["all", "All"],
              ["passed_out", "Passed Out"],
              ["left", "Left School"],
            ]}
          />
          <span className="grow" />
          <SearchSelect compact aria-label="Filter by session" opts={[["all", "All Sessions"], ...sessions]} value={session} onChange={setSession} />
        </div>
      </div>
      <div className="stats ad-kpi-4 mb">
        <AdStat label="Total alumni" value={scoped.length} sub="Passed out and left" />
        <AdStat label="Passed out" value={n("passed_out")} sub="Completed their studies here" />
        <AdStat label="Left school" value={n("left")} sub="Left before finishing" />
        <AdStat label="Sessions" value={new Set(scoped.map((a) => a.session).filter(Boolean)).size} sub="With alumni records" />
      </div>
      <div className="card">
        {message ? (
          <div className="empty-row">{message}</div>
        ) : (
          <>
            <div className="toolbar">
              <div className="search">
                <Icon name="search" size={15} />
                <input type="search" placeholder="Search alumni" aria-label="Search alumni" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <span className="grow" />
              <span className="sm muted">{shown.length} shown</span>
            </div>
            {shown.length ? (
              <div className="table-wrap">
                <table className="table alumni-t">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Last class</th>
                      <th>Session</th>
                      {role === "group" ? <th>Campus</th> : null}
                      <th>Guardian</th>
                      <th>Date</th>
                      <th>Status</th>
                      {role === "admin" ? <th>Actions</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <Person name={a.full_name} sub={a.admission_no} />
                        </td>
                        <td className="nw">{a.class_name}</td>
                        <td className="nw">{a.session}</td>
                        {role === "group" ? <td>{a.campus}</td> : null}
                        <td>
                          <div>{a.guardian_name}</div>
                          {a.guardian_phone ? <div className="cell-sub">{a.guardian_phone}</div> : null}
                        </td>
                        <td className="nw">{a.left_on ? fdate(a.left_on) : "—"}</td>
                        <td className="nw">
                          <Badge kind={a.status === "passed_out" ? "blue" : "gray"}>{a.status === "passed_out" ? "Passed Out" : "Left School"}</Badge>
                        </td>
                        {role === "admin" ? (
                          <td className="nw">
                            {a.can_move_back ? (
                              <div className="promo-acts">
                                <button type="button" className="btn btn-sm" onClick={() => setBack(a)}>
                                  <Icon name="undo" size={13} />
                                  Move Back
                                </button>
                              </div>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-row">{all.length ? "No students match." : "No alumni yet. Students appear here after a new year is started."}</div>
            )}
          </>
        )}
      </div>
      <ConfirmPopup
        open={!!back}
        onClose={() => setBack(null)}
        tone="info"
        title="Move back"
        heading={back ? `Move ${back.full_name} back to ${back.class_name}?` : ""}
        description="The student becomes active again. If the promotion was already confirmed, it has to be confirmed again."
        confirmLabel="Yes, Move Back"
        onConfirm={() => void moveBack(back!)}
      />
    </>
  );
}
