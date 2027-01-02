import type { Metadata } from "next";
import "./globals.css";
import { blockIndexing } from "@/lib/config/indexing";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { ShellProvider } from "@/lib/services/shellStore";

// Each view carries its own script code (content security policy), so pages cannot be prebuilt.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ilmchain · Multi-Campus School Management SaaS",
  description:
    "Multi-year, multi-session school management platform defaulting to Session 2026–27.",
  ...(blockIndexing ? { robots: { index: false, follow: false } } : {}),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-canvas text-ink antialiased">
        <ToastProvider>
          <AuthProvider>
            <ShellProvider>{children}</ShellProvider>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
