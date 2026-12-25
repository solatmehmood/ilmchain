"use client";

/* App-only (owner, 2026-12-25): Students and Results pages with a campus filter, opened from the campus cards. */

import React from "react";
import { useRouter } from "next/navigation";
import { SearchSelect } from "@/components/design/SearchSelect";
import { useExecutive, useGpCampuses } from "@/lib/services/executiveStore";
import { GpHead } from "@/components/executive/gpKit";
import { LiveStudentsBody, ResultsContent } from "@/components/executive/CampusSelectorView";

export function CampusPageView({ kind }: { kind: "students" | "results" }) {
  const router = useRouter();
  const { ui, setUi } = useExecutive();
  const { C, V } = useGpCampuses();
  const i = Math.max(0, C.findIndex((x) => x.id === ui.gpPageCamp));
  const c = C[i], v = V[i];
  const students = kind === "students";
  return (
    <>
      <GpHead
        title={students ? "Students And Classes" : "Results And Reports"}
        sub={students ? "Classes, class progress and student records of one campus." : "Exam results, test reports, meetings and complaints of one campus."}
        actions={
          <button type="button" className="btn" onClick={() => router.push("/owner")}>
            Back To Overview
          </button>
        }
      />
      {c && v ? (
        <>
          <div className="mb" style={{ display: "flex", justifyContent: "flex-end" }}>
            <SearchSelect
              compact
              opts={C.map((x) => [x.id, x.name] as [string, string])}
              value={c.id}
              onChange={(val) => setUi({ gpPageCamp: val, gpStuCls: "all" })}
              aria-label="Filter by campus"
            />
          </div>
          <div className="gp-body" key={c.id}>
            {students ? <LiveStudentsBody c={c} /> : <ResultsContent c={c} v={v} noCount />}
          </div>
        </>
      ) : null}
    </>
  );
}
