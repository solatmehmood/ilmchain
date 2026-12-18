import React from "react";
import { ROLE_NAV_ITEMS } from "@/lib/config/navigation";
import { UpcomingModuleView } from "@/components/shared/UpcomingModuleView";

export default async function ExecutiveSectionPlaceholder({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const href = `/executive/${slug.join("/")}`;
  const nav = ROLE_NAV_ITEMS.group.find((i) => i.href === href);
  return (
    <UpcomingModuleView
      role="group"
      sectionTitle={nav?.label ?? "School Owner Module"}
    />
  );
}
