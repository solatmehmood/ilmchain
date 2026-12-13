import React from "react";
import type { Metadata } from "next";
import "@/styles/design.css";
import "@/styles/theme-ilmchain.css";
import "@/styles/ilmchain-palette.css";
import "@/styles/design-fixes.css";
import { DesignShell } from "@/components/design/DesignShell";

export const metadata: Metadata = { title: "Ilmchain · Super Admin" };

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DesignShell>{children}</DesignShell>;
}
