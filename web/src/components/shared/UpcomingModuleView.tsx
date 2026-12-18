"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Layers, PlayCircle } from "lucide-react";
import type { Role } from "@/lib/types/domain";
import { ROLE_HOME_ROUTE, ROLE_LABELS } from "@/lib/services/authService";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

const ROLE_MILESTONE: Record<Role, string> = {
  superadmin: "M3 · Super Admin Portal",
  group: "M4 · School Owner Portal",
  admin: "M5 · School Admin Portal",
  accountant: "M6 · Accountant Portal",
  teacher: "M7 · Teacher Portal",
  parent: "M8 · Parent / Student Portal",
};

export function UpcomingModuleView({
  role,
  sectionTitle,
}: {
  role: Role;
  sectionTitle: string;
}) {
  const homeHref = ROLE_HOME_ROUTE[role];
  return (
    <div className="rounded-[var(--card-radius)] border border-line bg-surface p-8 text-center shadow-sg-xs">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-navy-soft text-navy">
        <Layers className="h-5 w-5" />
      </div>
      <div className="mt-3 flex justify-center gap-2">
        <Badge tone="navy">{ROLE_LABELS[role]}</Badge>
        <Badge tone="blue">{ROLE_MILESTONE[role]}</Badge>
      </div>
      <h1 className="mt-3 font-display text-[21px] font-bold text-ink">
        {sectionTitle}
      </h1>
      <p className="mx-auto mt-1.5 max-w-md text-[13.5px] text-ink-2">
        This surface is wired into the M2 App Shell navigation and will be
        implemented next in <strong>{ROLE_MILESTONE[role]}</strong>.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        <Link href={homeHref}>
          <Button variant="secondary">
            <ArrowLeft className="h-4 w-4" />
            Back To Overview
          </Button>
        </Link>
        <Link href={`${homeHref}/guides`}>
          <Button>
            <PlayCircle className="h-4 w-4" />
            Open How To Use
          </Button>
        </Link>
      </div>
    </div>
  );
}
