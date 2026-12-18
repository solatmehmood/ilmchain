"use client";

/* Exact DOM port of design-preview/super-admin-locked.html → P['sa-plans'] (final definition). */

import { usePersistedState } from "@/lib/services/usePersistedState";
import { useAuth } from "@/components/auth/AuthProvider";
import React, { useMemo, useState } from "react";
import type { PlanTier } from "@/lib/types/domain";
import {
  FEATURE_CATALOG,
  useSuperAdmin,
  type PlanConfig,
} from "@/lib/services/superAdminStore";
import { Icon } from "@/components/design/Icon";
import { PageHead, PlanBadge } from "@/components/design/kit";
import { MOD_IC } from "@/components/design/modIcons";
import { usd } from "@/lib/design/charts";
import { useToast } from "@/components/ui/ToastProvider";

const MAX_TAGLINE = 240;
const MAX_FEE_PKR = 100_000_000;
const MAX_COUNT = 1_000_000;

const DEFAULT_INCLUDED: Record<PlanTier, string[]> = {
  Starter: [
    "fees",
    "attendance",
    "diary",
    "exams",
    "complaints",
    "siblings",
    "testsched",
    "ptm",
    "guides",
    "syllabus",
    "timetable",
    "campuses",
    "students",
  ],
  Growth: [
    "fees",
    "attendance",
    "diary",
    "exams",
    "expenses",
    "complaints",
    "siblings",
    "online",
    "testsched",
    "testreports",
    "ptm",
    "guides",
    "syllabus",
    "timetable",
    "campuses",
    "students",
  ],
  Enterprise: FEATURE_CATALOG.map((f) => f.key as string),
};

export function PlansPricingView() {
  const { plans, schools, updatePlanConfig } = useSuperAdmin();
  const { toast } = useToast();
  const [selected, setSelected] = useState<PlanTier>("Starter");
  const [fee, setFee] = useState<string | null>(null);
  const [cap, setCap] = useState<string | null>(null);
  const [tagline, setTagline] = useState<string | null>(null);
  const [included, setIncluded] = usePersistedState<Record<PlanTier, string[]>>("planIncluded", DEFAULT_INCLUDED, useAuth().session?.user.id);
  const [search, setSearch] = useState("");
  const [incFilter, setIncFilter] = useState<"all" | "included" | "excluded">("all");

  const activePlan = plans.find((p) => p.tier === selected) as PlanConfig;
  const planCount = (tier: PlanTier) =>
    schools.filter((s) => s.plan === tier).length;

  const currentFee = fee ?? String(activePlan.monthlyFeePKR);
  const currentCap =
    cap ?? (activePlan.studentLimit === null ? "" : String(activePlan.studentLimit));
  const currentTagline = tagline ?? activePlan.tagline;
  const currentIncluded = included[selected];

  const featureRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FEATURE_CATALOG.filter((f) => {
      if (q && !`${f.name} ${f.desc}`.toLowerCase().includes(q)) return false;
      const on = included[selected].includes(f.key);
      if (incFilter === "included" && !on) return false;
      if (incFilter === "excluded" && on) return false;
      return true;
    });
  }, [search, incFilter, included, selected]);

  const toggleFeature = (key: string) => {
    setIncluded((prev) => {
      const set = new Set(prev[selected]);
      if (set.has(key)) set.delete(key);
      else set.add(key);
      return { ...prev, [selected]: Array.from(set) };
    });
  };

  // Typed values are saved exactly as typed or reported; nothing is clamped, rounded or defaulted.
  const feeOk = /^\d+$/.test(currentFee.trim()) && +currentFee <= MAX_FEE_PKR;
  const feeErr = feeOk ? "" : `Monthly price must be a whole number of PKR from 0 to ${MAX_FEE_PKR.toLocaleString("en-US")}.`;
  const capOk = !currentCap.trim() || (/^\d+$/.test(currentCap.trim()) && +currentCap >= 1 && +currentCap <= MAX_COUNT);
  const capErr = capOk ? "" : `Student limit must be a whole number from 1 to ${MAX_COUNT.toLocaleString("en-US")}, or empty for unlimited.`;

  const tagErr = currentTagline.trim().length > MAX_TAGLINE ? `Plan tagline can be at most ${MAX_TAGLINE} characters (now ${currentTagline.trim().length}).` : "";

  const savePlan = async () => {
    if (feeErr || capErr || tagErr) {
      document.getElementById(feeErr ? "sg-plan-price" : capErr ? "sg-plan-cap" : "sg-plan-desc")?.focus();
      return;
    }
    const tier = selected;
    const ok = await updatePlanConfig(tier, {
      monthlyFeePKR: +currentFee,
      studentLimit: currentCap.trim() ? +currentCap : null,
      tagline: currentTagline.trim(),
    });
    if (!ok) return;
    toast(`${tier} plan saved.`, "ok");
    setFee(null);
    setCap(null);
    setTagline(null);
  };

  const total = FEATURE_CATALOG.length;
  const includedCount = currentIncluded.length;
  const schoolsOnTier = planCount(selected);

  return (
    <>
      <PageHead
        title="Plans And Pricing Setup"
        sub="Configure monthly PKR pricing, student capacity limits, and included features for every subscription tier."
      />
      <div className="sg-grid-3" style={{ marginBottom: 20 }}>
        {plans.map((pl) => {
          const n = planCount(pl.tier);
          const inc = included[pl.tier].length;
          const isSel = pl.tier === selected;
          return (
            <button
              key={pl.tier}
              type="button"
              className="sg-stat-click"
              onClick={() => {
                setSelected(pl.tier);
                setFee(null);
                setCap(null);
                setTagline(null);
              }}
            >
              <div
                className="card"
                style={{
                  padding: 18,
                  border: isSel ? "2px solid var(--blue)" : "1px solid var(--border)",
                  background: isSel ? "var(--blue-soft)" : "var(--surface)",
                }}
              >
                <div className="row-between" style={{ marginBottom: 10 }}>
                  <PlanBadge plan={pl.tier} />
                  <span className="sm muted">
                    {n} school{n === 1 ? "" : "s"}
                  </span>
                </div>
                <div style={{ fontFamily: "var(--display)", fontSize: 22, fontWeight: 800, color: "var(--text)" }}>
                  {usd(pl.monthlyFeePKR)}{" "}
                  <span className="sm muted" style={{ fontWeight: 500 }}>
                    / mo
                  </span>
                </div>
                <div className="sm muted" style={{ marginTop: 6 }}>
                  {pl.studentLimit ? `Up to ${pl.studentLimit.toLocaleString("en-US")} students` : "Unlimited students"} ·{" "}
                  <strong>
                    {inc}/{total}
                  </strong>{" "}
                  features
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <div className="card mb">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h3 style={{ margin: 0 }}>
              <span className="h-ic t-blue">
                <Icon name="layers" size={15} />
              </span>
              Configure {selected} Plan
            </h3>
            <PlanBadge plan={selected} />
            <span className="sm muted">
              · {schoolsOnTier} active school{schoolsOnTier === 1 ? "" : "s"} · {includedCount} of {total} features
              included
            </span>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={savePlan}>
            Save {selected} Plan
          </button>
        </div>
        <div className="card-body">
          <div className="sg-grid-3">
            <div className="sg-field" style={{ margin: 0 }}>
              <label htmlFor="sg-plan-price">Monthly Price (PKR)</label>
              <input
                className="sg-input"
                id="sg-plan-price"
                type="number"
                min="0"
                step="500"
                value={currentFee}
                onChange={(e) => setFee(e.target.value)}
                aria-invalid={!feeOk}
              />
              {feeErr ? (
                <div className="form-error show mt-s" role="alert">
                  {feeErr}
                </div>
              ) : null}
            </div>
            <div className="sg-field" style={{ margin: 0 }}>
              <label htmlFor="sg-plan-cap">Student Limit (leave blank = Unlimited)</label>
              <input
                className="sg-input"
                id="sg-plan-cap"
                type="number"
                min="1"
                step="50"
                value={currentCap}
                placeholder="Unlimited"
                onChange={(e) => setCap(e.target.value)}
                aria-invalid={!capOk}
              />
              {capErr ? (
                <div className="form-error show mt-s" role="alert">
                  {capErr}
                </div>
              ) : null}
            </div>
            <div className="sg-field" style={{ margin: 0 }}>
              <label htmlFor="sg-plan-desc">Plan Tagline</label>
              <input
                className="sg-input"
                id="sg-plan-desc"
                type="text"
                value={currentTagline}
                onChange={(e) => setTagline(e.target.value)}
              />
              {tagErr ? (
                <div className="form-error show mt-s" role="alert">
                  {tagErr}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      <div className="card">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-navy">
                <Icon name="toggle" size={15} />
              </span>
              Included Features For {selected} Plan
            </h3>
            <p>
              Toggle which Ilmchain modules are bundled into the {selected} tier ({includedCount}/{total} included)
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <input
              type="search"
              className="input"
              style={{ width: 180, height: 32 }}
              placeholder="Search features…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search plan features"
            />
            <select
              className="input"
              style={{ width: "auto", height: 32 }}
              value={incFilter}
              onChange={(e) => setIncFilter(e.target.value as "all" | "included" | "excluded")}
              aria-label="Filter plan features"
            >
              <option value="all">All Features</option>
              <option value="included">Included Only</option>
              <option value="excluded">Excluded Only</option>
            </select>
          </div>
        </div>
        <div className="sg-ft-sec" style={{ borderTop: 0 }}>
          <div className="sg-ft-cards">
            {featureRows.length ? (
              featureRows.map((m) => {
                const isIncluded = currentIncluded.includes(m.key);
                return (
                  <div key={m.key} className={`sg-ft-tile ${isIncluded ? "" : "off"}`}>
                    <div className="sg-ft-info">
                      <span className={`h-ic ${isIncluded ? "t-blue" : "t-navy"}`} style={{ flex: "none" }}>
                        <Icon name={MOD_IC[m.key] || "grid"} size={15} />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <b>{m.name}</b>
                        <span>{m.desc}</span>
                      </div>
                    </div>
                    <div className="sg-ft-ctrl">
                      <span
                        className="sm strong"
                        style={{
                          color: isIncluded ? "var(--green-tx)" : "var(--muted)",
                          minWidth: 58,
                          textAlign: "right",
                        }}
                      >
                        {isIncluded ? "Included" : "Excluded"}
                      </span>
                      <button
                        type="button"
                        className="switch"
                        role="switch"
                        aria-checked={isIncluded}
                        aria-label={`Include ${m.name} in ${selected}`}
                        onClick={() => toggleFeature(m.key)}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="empty-row">No features match the current filter.</div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
