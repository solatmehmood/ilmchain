"use client";

import React, { use } from "react";
import { LoginCard, TenantNotFoundCard } from "@/components/auth/LoginCard";
import { useLoginSchool } from "@/components/auth/AuthProvider";

export default function BrandedCampusLoginPage({
  params,
}: {
  params: Promise<{ schoolSlug: string; campusSlug: string }>;
}) {
  const { schoolSlug, campusSlug } = use(params);
  const { school, loading } = useLoginSchool(schoolSlug);
  const campus = school?.campuses.find(
    (c) => c.slug.toLowerCase() === campusSlug.toLowerCase()
  );

  if (loading) return null;

  if (!school || !campus) {
    return <TenantNotFoundCard slug={schoolSlug} campusSlug={campusSlug} />;
  }

  const defaultCampusEmail =
    school.slug === "beacons" && campus.slug === "campus-1"
      ? "admin.c1@beacons.edu"
      : school.slug === "beacons" && campus.slug === "campus-2"
      ? "admin.c2@beacons.edu"
      : school.principalEmail;

  return (
    <LoginCard
      mode="school"
      school={school}
      campus={campus}
      defaultEmail={defaultCampusEmail}
    />
  );
}
