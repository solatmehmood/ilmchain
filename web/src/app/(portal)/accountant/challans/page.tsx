"use client";

import React from "react";
import { ClassFeesView } from "@/components/accountant/ClassFeesView";
import { FeesChallansView } from "@/components/accountant/FeesChallansView";
import { useAcUi } from "@/components/accountant/acUi";

export default function AccountantChallansPage() {
  const { ui } = useAcUi();
  return ui.chTab === "classes" ? <ClassFeesView /> : <FeesChallansView />;
}
