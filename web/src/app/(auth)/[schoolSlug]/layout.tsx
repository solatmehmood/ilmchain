import React from "react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Ilmchain · School Sign In" };

export default function SchoolSignInLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
