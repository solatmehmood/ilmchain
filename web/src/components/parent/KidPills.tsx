"use client";

/** Child picker (Overview and Fees): shown only with two or more children. */

import React from "react";
import { Segx } from "@/components/parent/pcKit";
import type { PcView } from "@/components/parent/pcUi";
import { initials } from "@/lib/design/markup";

export function KidPills({ v }: { v: PcView }) {
  if (v.kids.length < 2) return null;
  return (
    <div className="mb seg-pills pc-kid-pills" aria-label="Choose child">
      <Segx
        cur={v.child.id}
        onPick={(id) => v.store.setActiveChildId(id)}
        opts={v.kids.map((k): [string, React.ReactNode] => [
          k.id,
          <React.Fragment key={k.id}>
            <span className="pc-ini">{initials(k.name)}</span>
            {k.name}
            <small>{k.className}</small>
          </React.Fragment>,
        ])}
      />
    </div>
  );
}
