"use client";

import React from "react";
import { MOCK_SCHOOLS } from "@/lib/services/mockData";
import { DEMO_CREST_SVG, avatarTone, initials } from "@/lib/design/markup";
import type { School } from "@/lib/types/domain";

const DEMO_ID = MOCK_SCHOOLS[0]?.id;

/** A school's uploaded logo, or its initials. Used wherever Super Admin lists schools. */
export function SchoolCrestCell({ x }: { x: School }) {
  if (x.logoUrl) {
    return (
      <span className="crest-logo" style={{ padding: 2 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={x.logoUrl} alt={x.name} className="school-logo-img" />
      </span>
    );
  }
  if (x.id === DEMO_ID) return <span className="crest-logo" dangerouslySetInnerHTML={{ __html: DEMO_CREST_SVG }} />;
  const ini = initials(x.name);
  return (
    <span className="crest" data-tone={avatarTone(ini)}>
      {ini}
    </span>
  );
}
