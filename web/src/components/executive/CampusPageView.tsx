"use client";

/* App-only (owner, 2026-12-25): Students and Results pages with a campus filter, opened from the campus cards. */

import { Select } from "@/components/design/Select";
import React from "react";
import { useExecutive, useGpCampuses } from "@/lib/services/executiveStore";
import { GpHead } from "@/components/executive/gpKit";
import { LiveStudentsBody, ResultsContent } from "@/components/executive/CampusSelectorView";
import { CampusResultsView } from "@/components/executive/CampusResultsView";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export function CampusPageView({ kind }: { kind: "students" | "results" }) {
  const { ui, setUi } = useExecutive();
  const { C, V } = useGpCampuses();
  const i = Math.max(0, C.findIndex((x) => x.id === ui.gpPageCamp));
  const c = C[i], v = V[i];
  const students = kind === "students";
  const campusPick = c ? (
    <Select className="input" style={{ width: "auto", height: 34 }} value={c.id} onChange={(e) => setUi({ gpPageCamp: e.target.value, gpStuCls: "all" })} aria-label="Filter by campus">
      {C.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </Select>
  ) : null;
  return (
    <>
      <GpHead
        title={students ? "Students" : "Results And Reports"}
        sub={students ? "Student records by campus and class." : "Exam results, test reports and meetings of one campus."}
        actions={
          <>
            {isSupabaseConfigured() ? null : campusPick}
          </>
        }
      />
      {/* Results is not remounted per campus, so the chosen tab stays. */}
      {c && v ? (
        <div className="gp-body" key={students ? c.id : "results"}>
          {students ? <LiveStudentsBody c={c} campusPick={isSupabaseConfigured() ? campusPick : null} /> : isSupabaseConfigured() ? <CampusResultsView c={c} campusPick={campusPick} /> : <ResultsContent c={c} v={v} noCount />}
        </div>
      ) : null}
    </>
  );
}
