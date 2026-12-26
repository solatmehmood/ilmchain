"use client";

/** Class Fees is now the Classes tab of Fees And Challans; old links land there. */

import React from "react";
import { useRouter } from "next/navigation";
import { useAcUi } from "@/components/accountant/acUi";

export default function AccountantClassFeesPage() {
  const router = useRouter();
  const { setUi } = useAcUi();
  React.useEffect(() => {
    setUi({ chTab: "classes" });
    router.replace("/accountant/challans");
  }, [router, setUi]);
  return null;
}
