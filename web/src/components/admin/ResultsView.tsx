"use client";

/** School Admin · Results: tests and exams on one page (user, 2026-12-26). `?tab=tests&test=<id>` opens one test. */

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Segx } from "@/components/admin/adKit";
import { useAdminView } from "@/components/admin/adminUi";
import { ExamsResultsView } from "@/components/admin/ExamsResultsView";
import { TestReportsView } from "@/components/admin/TestReportsView";

export function ResultsView() {
  const { feat } = useAdminView();
  const params = useSearchParams();
  const testId = params.get("test");
  const both = feat("testreports") && feat("exams");
  const [picked, setPicked] = useState(params.get("tab") === "tests" ? "tests" : "exams");
  const tab = both ? picked : feat("testreports") ? "tests" : "exams";
  const tabs = both ? (
    <div className="pg-tabs">
      <Segx
        cur={tab}
        onPick={setPicked}
        opts={[
          ["tests", "Tests"],
          ["exams", "Exams"],
        ]}
      />
    </div>
  ) : null;
  return tab === "tests" ? <TestReportsView tabs={tabs} testId={testId} /> : <ExamsResultsView tabs={tabs} />;
}
