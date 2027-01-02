"use client";

import { useEffect, useState } from "react";

/**
 * Opened in a new tab on the support address. It asks the Super Admin tab for the ticket and posts it to
 * its own address, so the sign-in cookie belongs to this address only.
 */
export default function SupportEnterPage() {
  const [message, setMessage] = useState("Opening the account…");

  useEffect(() => {
    const appOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL ?? window.location.origin).origin;
    const opener = window.opener as Window | null;
    if (!opener) {
      setMessage("Open the account from Super Admin.");
      return;
    }
    const onMessage = async (e: MessageEvent) => {
      const ticket = (e.data as { ticket?: unknown } | null)?.ticket;
      if (e.origin !== appOrigin || e.source !== opener || typeof ticket !== "string") return;
      window.removeEventListener("message", onMessage);
      try {
        const res = await fetch("/api/support/enter", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ticket }),
        });
        const json = (await res.json()) as { redirectTo?: string; error?: string };
        if (!res.ok || !json.redirectTo) {
          setMessage(json.error ?? "Could not open this account.");
          return;
        }
        // The previous account's cached profile must not show for a moment.
        window.localStorage.clear();
        window.location.replace(json.redirectTo);
      } catch {
        setMessage("Could not reach the server. Try again from Super Admin.");
      }
    };
    window.addEventListener("message", onMessage);
    opener.postMessage("ready", appOrigin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <main style={{ padding: 32, textAlign: "center" }} role="status">
      {message}
    </main>
  );
}
