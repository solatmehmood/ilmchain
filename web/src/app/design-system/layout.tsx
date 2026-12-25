import React from "react";
import { notFound } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Component demo page with seed data: local mock mode only. */
export default function DesignSystemLayout({ children }: { children: React.ReactNode }) {
  if (isSupabaseConfigured()) notFound();
  return <>{children}</>;
}
