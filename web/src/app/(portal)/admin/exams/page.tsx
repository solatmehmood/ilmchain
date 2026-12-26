import React, { Suspense } from "react";
import { ResultsView } from "@/components/admin/ResultsView";

export default function AdminExamsPage() {
  return (
    <Suspense>
      <ResultsView />
    </Suspense>
  );
}
