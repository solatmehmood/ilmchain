"use client";

import React from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12 text-slate-900 antialiased">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Application Error
          </p>
          <h1 className="mt-2 text-xl font-bold text-slate-900">
            Ilmchain ran into an unexpected problem
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Please reload the page to continue. If this persists, contact your
            school administrator.
          </p>
          {error?.digest ? (
            <p className="mt-3 font-mono text-xs text-slate-400">
              Reference: {error.digest}
            </p>
          ) : null}
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => reset()}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Reload
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
