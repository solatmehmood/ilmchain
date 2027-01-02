"use client";

import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { supabaseSignOut } from "@/lib/services/supabaseAuth";
import { isSupportHost } from "@/lib/support/host";

type Support = { name: string; role: string; school: string; slug: string };

/** Shown only on the support address: who Super Admin is signed in as, and the way out. */
export function SupportBanner() {
  const [who, setWho] = useState<Support | null>(null);

  useEffect(() => {
    if (!isSupportHost(window.location.host)) return;
    fetch("/api/support/context")
      .then((r) => r.json())
      .then((j: { support?: Support | null }) => setWho(j.support ?? null))
      .catch(() => undefined);
  }, []);

  if (!who) return null;
  const exit = async () => {
    await supabaseSignOut();
    window.localStorage.clear();
    window.close(); // works for the tab Super Admin opened; otherwise go to the school login
    window.location.replace(`/${who.slug}/login`);
  };
  return (
    <div className="support-bar" role="status">
      <span>
        Support: signed in as <b>{who.name}</b> ({who.role}), {who.school}
      </span>
      <button type="button" className="btn btn-sm" onClick={exit}>
        <Icon name="x" size={14} />
        Exit
      </button>
    </div>
  );
}
