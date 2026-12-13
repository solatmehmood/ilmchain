"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type { Campus, FeatureKey, PlanTier, School } from "@/lib/types/domain";
import {
  FEATURE_CATALOG,
  useSuperAdmin,
  type FeatureMeta,
} from "@/lib/services/superAdminStore";
import { useToast } from "@/components/ui/ToastProvider";
import { Icon } from "@/components/design/Icon";
import { Badge, DesignModal, PageHead, PlanBadge } from "@/components/design/kit";
import { MOD_AFF, MOD_IC } from "@/components/design/modIcons";
import { useRouter } from "next/navigation";
import { avatarTone } from "@/lib/design/markup";
import { usd } from "@/lib/design/charts";

const TIERS: PlanTier[] = ["Starter", "Growth", "Enterprise"];
/** Modules a plan cannot switch on (design-preview PLAN_LOCK). */
const PLAN_LOCK: Record<PlanTier, FeatureKey[]> = {
  Starter: ["expenses", "online", "testreports"],
  Growth: [],
  Enterprise: [],
};

const TIER_BLURB: Record<PlanTier, string> = {
  Starter: "Core school modules included in all plans",
  Growth: "Advanced finance, online auto-attendance, test analytics & PTMs",
  Enterprise: "Multi-campus oversight & executive group governance",
};

const STATUS_TONE: Record<School["status"], string> = { Trial: "blue", Active: "green", Grace: "amber", Locked: "red" };

const STATUS_LABEL: Record<School["status"], string> = {
  Active: "Active",
  Grace: "Grace Period",
  Trial: "15-Day Trial",
  Locked: "Read-Only Lockout",
};

/** Campus overrides only cover school-level modules (multi-campus oversight stays school-wide). */
const CAMPUS_FEATURES = FEATURE_CATALOG.filter((f) => f.key !== "campuses");

type Scope = "school" | string;

/** Design planTiers key order (`students` stands in for the design's `portal`). */
const TIER_KEYS: Record<PlanTier, FeatureKey[]> = {
  Starter: ["fees", "attendance", "diary", "exams", "students", "siblings", "complaints", "guides"],
  Growth: ["expenses", "online", "testsched", "testreports", "ptm"],
  Enterprise: ["campuses"],
};

const initials = (n: string) =>
  n
    .replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Prof\.)\s*/, "")
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

function isPlanLocked(school: School, f: FeatureMeta) {
  return PLAN_LOCK[school.plan].includes(f.key);
}

function isOn(school: School, campus: Campus | null, key: FeatureKey) {
  if (!school.features[key]) return false;
  return campus ? campus.features[key] !== false : true;
}

export function FeatureTogglesView() {
  const { schools, plans, toggleSchoolFeature, toggleCampusFeature } = useSuperAdmin();
  const { toast } = useToast();
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string>(schools[0]?.id ?? "");
  const [scope, setScope] = useState<Scope>("school");

  // Deep link from Schools And Billing → "Manage modules" (?school=<id>).
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current) return;
    const id = new URLSearchParams(window.location.search).get("school");
    if (!id) {
      deepLinked.current = true;
      return;
    }
    if (schools.some((s) => s.id === id)) {
      setSelectedId(id);
      deepLinked.current = true;
    }
  }, [schools]);
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<"all" | PlanTier>("all");
  const [stateFilter, setStateFilter] = useState<"all" | "on" | "off">("all");

  const school = useMemo(
    () => schools.find((s) => s.id === selectedId) ?? schools[0] ?? null,
    [schools, selectedId]
  );
  const campus =
    school && scope !== "school"
      ? school.campuses.find((c) => c.id === scope) ?? null
      : null;
  const catalog = campus ? CAMPUS_FEATURES : FEATURE_CATALOG;

  const onCount = (s: School) => FEATURE_CATALOG.filter((f) => s.features[f.key]).length;

  const pickSchool = (id: string) => {
    setSelectedId(id);
    setScope("school");
  };

  const flash = () => {
    const el = document.getElementById("saved-flash");
    if (!el) return;
    el.classList.add("show");
    window.clearTimeout((el as HTMLElement & { _t?: number })._t);
    (el as HTMLElement & { _t?: number })._t = window.setTimeout(() => el.classList.remove("show"), 1400);
  };
  const toggle = (f: FeatureMeta) => {
    if (!school) return;
    if (isPlanLocked(school, f) && !school.features[f.key]) {
      toast(`${f.name} isn’t in the ${school.plan} plan`, "info", `Upgrade ${school.name} to Growth or Enterprise to switch it on.`, {
        label: "Change Plan",
        onClick: () => router.push(`/super-admin/schools?edit=${school.id}`),
      });
      return;
    }
    const was = isOn(school, campus, f.key);
    if (campus) {
      if (!school.features[f.key]) {
        toast(`${f.name} is off for the whole school`, "info", `Turn it on under Whole School first — then ${campus.name} can use it.`);
        return;
      }
      toggleCampusFeature(school.id, campus.id, f.key);
      const n = campusOnCount(campus) + (was ? -1 : 1);
      toast(
        `${f.name} turned ${was ? "off" : "on"} at ${campus.name}`,
        was ? "warn" : "ok",
        `${n} of ${CAMPUS_FEATURES.length} modules on for this campus. Other campuses are unchanged.`,
        {
          label: "Undo",
          onClick: () => {
            toggleCampusFeature(school.id, campus.id, f.key);
            toast("Change undone", "info", `${f.name} is ${was ? "on" : "off"} again at ${campus.name}.`);
          },
        }
      );
    } else {
      toggleSchoolFeature(school.id, f.key);
      const v = !was;
      const n = onCount(school) + (v ? 1 : -1);
      toast(
        `${f.name} turned ${v ? "on" : "off"}`,
        v ? "ok" : "warn",
        `${school.name} · ${n} of ${FEATURE_CATALOG.length} modules on. ${v ? "Now visible" : "Now hidden"} — ${MOD_AFF[f.key]}.`,
        {
          label: "Undo",
          onClick: () => {
            toggleSchoolFeature(school.id, f.key);
            toast("Change undone", "info", `${f.name} is ${was ? "on" : "off"} again for ${school.name}.`);
          },
        }
      );
    }
    flash();
  };

  const [confirmOff, setConfirmOff] = useState(false);
  const setAll = (on: boolean, confirmed = false) => {
    if (!school) return;
    if (!on && !confirmed) {
      setConfirmOff(true);
      return;
    }
    setConfirmOff(false);
    const todo = catalog.filter(
      (f) =>
        !isPlanLocked(school, f) &&
        isOn(school, campus, f.key) !== on &&
        (!campus || school.features[f.key])
    );
    if (todo.length === 0) {
      toast(`Nothing to change at ${campus?.name ?? school.name}.`, "info");
      return;
    }
    todo.forEach((f) =>
      campus
        ? toggleCampusFeature(school.id, campus.id, f.key)
        : toggleSchoolFeature(school.id, f.key)
    );
    toast(
      `${todo.length} module${todo.length > 1 ? "s" : ""} turned ${on ? "on" : "off"} at ${
        campus?.name ?? school.name
      }.`,
      on ? "ok" : "warn"
    );
  };

  const resetFilters = () => {
    setSearch("");
    setTierFilter("all");
    setStateFilter("all");
  };

  const q = search.trim().toLowerCase();
  const groups = school
    ? TIERS.filter((t) => tierFilter === "all" || tierFilter === t)
        .map((tier) => ({
          tier,
          items: TIER_KEYS[tier]
            .map((k) => catalog.find((f) => f.key === k))
            .filter((f): f is FeatureMeta => Boolean(f))
            .filter((f) => {
            const on = isOn(school, campus, f.key);
            if (stateFilter === "on" && !on) return false;
            if (stateFilter === "off" && on) return false;
            if (q && !`${f.name} ${f.desc}`.toLowerCase().includes(q)) return false;
            return true;
          }),
        }))
        .filter((g) => g.items.length > 0)
    : [];

  const campusOnCount = (c: Campus) =>
    school ? CAMPUS_FEATURES.filter((f) => isOn(school, c, f.key)).length : 0;

  const priceOf = (tier: PlanTier) =>
    plans.find((p) => p.tier === tier)?.monthlyFeePKR ?? 0;

  const total = FEATURE_CATALOG.length;
  if (!school) return null;
  const n = onCount(school);

  return (
    <>
      <PageHead
        title="Feature Toggles"
        sub="Enable or disable Ilmchain modules per school or campus. Changes apply instantly."
      />
      <label className="ft-mob">
        <select
          name="ftschool"
          value={school.id}
          onChange={(e) => pickSchool(e.target.value)}
          aria-label="Choose a school"
        >
          {schools.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {onCount(s)}/{total} ON
            </option>
          ))}
        </select>
      </label>
      <div className="sg-ft-layout">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="building" size={15} />
                </span>
                Schools
              </h3>
              <p>{schools.length} registered</p>
            </div>
          </div>
          {schools.map((s) => {
            const ini = initials(s.name);
            return (
              <button
                key={s.id}
                className={`school-item ${s.id === school.id ? "on" : ""}`}
                onClick={() => pickSchool(s.id)}
              >
                <span className="crest" data-tone={avatarTone(ini)}>
                  {ini}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="cell-title" style={{ display: "block", lineHeight: 1.3 }}>
                    {s.name}
                  </span>
                  <span
                    className="cell-sub"
                    style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}
                  >
                    <PlanBadge plan={s.plan} />{" "}
                    <span>
                      {onCount(s)}/{total} ON
                    </span>
                  </span>
                </span>
                <span
                  className={`sdot s-${s.status}`}
                  title={STATUS_LABEL[s.status]}
                  aria-label={STATUS_LABEL[s.status]}
                />
              </button>
            );
          })}
        </div>
        <div className="card" id="ft-panel">
          <div className="card-head">
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <h3 style={{ margin: 0 }}>
                  <span className="h-ic t-blue">
                    <Icon name="layers" size={15} />
                  </span>
                  {school.name}
                </h3>
                <PlanBadge plan={school.plan} />
                <Badge kind={STATUS_TONE[school.status]}>{STATUS_LABEL[school.status]}</Badge>
              </div>
              <p style={{ marginTop: 4 }}>
                {campus
                  ? `${campusOnCount(campus)} of ${CAMPUS_FEATURES.length} modules ON at ${campus.name}`
                  : `${n} of ${total} modules enabled`}{" "}
                · <span className="mono">ilmchain.com/{school.slug}</span>
              </p>
            </div>
            <div className="row">
              <span className="saved-flash" id="saved-flash">
                <Icon name="tick" size={13} />
                Saved
              </span>
              <button className="btn btn-sm" onClick={() => setAll(true)}>
                <Icon name="check-circle" size={14} />
                Enable All
              </button>
              <button className="btn btn-sm" onClick={() => setAll(false)}>
                <Icon name="slash" size={14} />
                Disable All
              </button>
            </div>
          </div>
          {school.status === "Locked" ? (
            <div className="ft-note locked">
              <Icon name="lock" size={15} /> This school is in Read-Only Lockout. Toggle changes are saved and take effect
              once access is restored.
            </div>
          ) : null}
          {school.campuses.length < 2 ? (
            <div className="scope-bar">
              <Icon name="building" size={14} />
              <span>
                Single-campus school — modules apply to <b>{school.campuses[0]?.name || "Main Campus"}</b>.
              </span>
            </div>
          ) : (
            <div className="scope-bar">
              <span className="lbl-i">
                <Icon name="sliders" size={13} />
                Apply To
              </span>
              {school.campuses.length <= 3 ? (
                (() => {
                  const opts: Array<[string, React.ReactNode]> = [
                    [
                      "school",
                      <>
                        <Icon name="layers" size={13} />
                        Whole School
                      </>,
                    ],
                    ...school.campuses.map((c) => [c.id, c.name] as [string, React.ReactNode]),
                  ];
                  const idx = Math.max(0, opts.findIndex((o) => o[0] === scope));
                  return (
                    <div
                      className="segx scope-seg"
                      style={{ "--n": opts.length, "--i": idx } as React.CSSProperties}
                    >
                      <span className="segx-thumb" />
                      {opts.map((o, j) => (
                        <button
                          key={o[0]}
                          type="button"
                          className={j === idx ? "on" : ""}
                          aria-pressed={j === idx}
                          onClick={() => setScope(o[0])}
                        >
                          {o[1]}
                        </button>
                      ))}
                    </div>
                  );
                })()
              ) : null}
              <select
                className={`scope-sel ${school.campuses.length <= 3 ? "mob-only" : ""}`}
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                aria-label="Apply toggles to"
              >
                <option value="school">Whole School</option>
                {school.campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span className="scope-hint">
                {campus
                  ? "Campus override · a module must be ON for the whole school first."
                  : `School-wide · all ${school.campuses.length} campuses inherit these switches.`}
              </span>
            </div>
          )}
          <div className="toolbar" style={{ flexWrap: "wrap", gap: 10, borderBottom: "1px solid var(--border)" }}>
            <input
              type="search"
              className="input"
              style={{ width: 200, height: 34 }}
              placeholder="Search modules…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search modules"
            />
            <select
              className="input"
              style={{ width: "auto", minWidth: 135, height: 34 }}
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as "all" | PlanTier)}
              aria-label="Filter by plan tier"
            >
              <option value="all">All Plan Tiers</option>
              <option value="Starter">Starter Tier</option>
              <option value="Growth">Growth Tier</option>
              <option value="Enterprise">Enterprise Tier</option>
            </select>
            <select
              className="input"
              style={{ width: "auto", minWidth: 125, height: 34 }}
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value as "all" | "on" | "off")}
              aria-label="Filter by toggle state"
            >
              <option value="all">All States</option>
              <option value="on">ON Only</option>
              <option value="off">OFF Only</option>
            </select>
            <span className="grow" />
            <button type="button" className="btn btn-sm" onClick={resetFilters}>
              Reset
            </button>
          </div>
          {groups.length ? (
            groups.map(({ tier, items }) => (
              <div key={tier} className="sg-ft-sec">
                <div className="row-between" style={{ marginBottom: 12, gap: 10, flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <PlanBadge plan={tier} />
                    <span className="sm strong" style={{ color: "var(--text)" }}>
                      {tier} Plan Features
                    </span>
                    <span className="sm muted">· {TIER_BLURB[tier]}</span>
                  </div>
                  <span className="sm muted">{usd(priceOf(tier))}/mo</span>
                </div>
                <div className="sg-ft-cards">
                  {items.map((m) => {
                    const lock = isPlanLocked(school, m);
                    const on = isOn(school, campus, m.key);
                    return (
                      <div key={m.key} className={`sg-ft-tile ${on ? "" : "off"} ${lock ? "plan-lock" : ""}`}>
                        <div className="sg-ft-info">
                          <span className={`h-ic ${on ? "t-blue" : "t-navy"}`} style={{ flex: "none" }}>
                            <Icon name={MOD_IC[m.key] || "grid"} size={15} />
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <b>{m.name}</b>
                            <span>{lock ? `Upgrade from ${school.plan} to unlock` : m.desc}</span>
                          </div>
                        </div>
                        <div className="sg-ft-ctrl">
                          <span
                            className="sm strong"
                            style={{ color: on ? "var(--blue)" : "var(--muted)", minWidth: 26, textAlign: "right" }}
                          >
                            {on ? "ON" : "OFF"}
                          </span>
                          <button
                            className="switch"
                            role="switch"
                            aria-checked={on}
                            aria-disabled={lock ? true : undefined}
                            aria-label={`${m.name} for ${school.name}`}
                            onClick={() => toggle(m)}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            <div className="empty-row">No modules match the selected filters.</div>
          )}
        </div>
      </div>

      <DesignModal
        open={confirmOff}
        onClose={() => setConfirmOff(false)}
        title="Disable Every Module?"
        sub={`${school.name}${campus ? ` · ${campus.name}` : ""}`}
        width={480}
        foot={
          <>
            <button className="btn" onClick={() => setConfirmOff(false)}>
              <Icon name="x" size={15} />
              Cancel
            </button>
            <button className="btn btn-danger" onClick={() => setAll(false, true)}>
              <Icon name="slash" size={15} />
              Disable All Modules
            </button>
          </>
        }
      >
        <div className="danger-box">
          <Icon name="alert" size={18} />
          <div>
            <b>All pages that depend on these modules disappear immediately.</b>
            <div className="sm mt-s">Records are kept and come back when modules are switched on again.</div>
          </div>
        </div>
      </DesignModal>
    </>
  );
}
