import React from "react";
import type { Metadata } from "next";
import "@/styles/design.css";
import "@/styles/design-accountant.css";
import "@/styles/admin-pages.css";
import "@/styles/theme-ilmchain.css";
import "@/styles/theme-ilmchain-accountant.css";
import "@/styles/ilmchain-palette.css";
import "@/styles/design-fixes.css";
import { AccountantProvider } from "@/lib/services/accountantStore";
import { AccountantUiProvider } from "@/components/accountant/acUi";
import { AccountantFeatureGuard } from "@/components/accountant/AccountantFeatureGuard";
import { DesignShell } from "@/components/design/DesignShell";

export const metadata: Metadata = { title: "Ilmchain · Accountant" };

export default function AccountantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AccountantProvider>
      <AccountantUiProvider>
        <DesignShell role="accountant">
          <AccountantFeatureGuard>{children}</AccountantFeatureGuard>
        </DesignShell>
      </AccountantUiProvider>
    </AccountantProvider>
  );
}
