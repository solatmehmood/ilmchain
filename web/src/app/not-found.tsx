import React from "react";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-canvas px-4 py-12 text-ink">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          404 · Page not found
        </p>
        <h1 className="mt-2 text-xl font-bold text-slate-900">
          This portal page doesn&apos;t exist
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          The link may be outdated or you may not have access to this route.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            href="/login"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Back to login
          </Link>
        </div>
      </div>
    </main>
  );
}
