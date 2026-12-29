"use client";

import { uploadKeys } from "@/components/design/kit";
import { Select } from "@/components/design/Select";
import React, { useMemo, useState } from "react";
import {
  Film,
  Flag,
  List,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { ROLE_NAV_ITEMS, type NavItem } from "@/lib/config/navigation";
import { NavIcon } from "@/components/layout/NavIcon";
import { cn } from "@/lib/utils/format";
import type { Role } from "@/lib/types/domain";
import { ROLE_LABELS } from "@/lib/services/authService";
import { useAuth } from "@/components/auth/AuthProvider";
import { ScopeBreadcrumbs } from "@/components/layout/ScopeBreadcrumbs";
import { useShell, type VideoGuide } from "@/lib/services/shellStore";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";

const ROLE_TABS: Array<{ key: Role; label: string }> = [
  { key: "superadmin", label: "Super Admin" },
  { key: "group", label: "School Owner" },
  { key: "admin", label: "School Admin" },
  { key: "accountant", label: "Accountant" },
  { key: "teacher", label: "Teacher" },
  { key: "parent", label: "Parent / Student" },
];

const THUMB_TONES = [
  "bg-[var(--vg-t0)]",
  "bg-[var(--vg-t1)]",
  "bg-[var(--vg-t2)]",
  "bg-[var(--vg-t3)]",
  "bg-[var(--vg-t4)]",
  "bg-[var(--vg-t5)]",
];
const thumbTone = (key: string) =>
  THUMB_TONES[[...key].reduce((a, c) => a + c.charCodeAt(0), 0) % THUMB_TONES.length];

/** Pages a guide can point at for a role (everything except How To Use / Account Settings). */
const guidePages = (role: Role): NavItem[] =>
  ROLE_NAV_ITEMS[role].filter((n) => !/-(guides|settings)$/.test(n.id));

const navOf = (role: Role, module?: string) =>
  ROLE_NAV_ITEMS[role].find((n) => n.id === module);

const durationMin = (d: string) => d.replace(/^0/, "");

function GuideCard({
  guide,
  big = false,
  onOpen,
}: {
  guide: VideoGuide;
  big?: boolean;
  onOpen: () => void;
}) {
  const nav = navOf(guide.role, guide.module);
  const steps = guide.steps?.length ?? 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Play ${guide.title}`}
      className={cn(
        "group flex w-full flex-col overflow-hidden rounded-[14px] border border-line bg-surface text-left shadow-[var(--card-shadow)] transition hover:border-[var(--border-2)] hover:shadow-sg-md",
        big && "lg:flex-row"
      )}
    >
      <span
        className={cn(
          "relative grid shrink-0 place-items-center overflow-hidden",
          thumbTone(guide.module ?? guide.id),
          big ? "aspect-[16/8] w-full lg:aspect-auto lg:min-h-[210px] lg:w-[44%]" : "aspect-[16/8.5] w-full"
        )}
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-[16px] bottom-0 top-[14px] flex overflow-hidden rounded-t-[8px] border border-b-0 border-line bg-surface shadow-[0_8px_20px_-12px_rgba(16,24,40,0.25)]"
        >
          <i className="w-[22%] bg-[var(--navy)]" />
          <span className="flex flex-1 flex-col gap-[7px] px-[12px] py-[10px]">
            <i className="h-[8px] w-[42%] rounded-[4px] bg-[var(--border-2)]" />
            <span className="grid grid-cols-3 gap-[6px]">
              <i className="h-[22px] rounded-[5px] border border-line bg-[var(--fill)]" />
              <i className="h-[22px] rounded-[5px] border border-line bg-[var(--fill)]" />
              <i className="h-[22px] rounded-[5px] border border-line bg-[var(--fill)]" />
            </span>
            <i className="h-[6px] rounded-[3px] bg-[var(--vg-line)]" />
            <i className="h-[6px] w-[64%] rounded-[3px] bg-[var(--vg-line)]" />
          </span>
        </span>
        <span
          className={cn(
            "relative z-[1] grid place-items-center rounded-full bg-[var(--navy)] text-white shadow-[0_8px_20px_-6px_rgba(14,31,61,0.5)] transition-transform group-hover:scale-[1.06]",
            big ? "h-[68px] w-[68px]" : "h-[54px] w-[54px]"
          )}
        >
          <Play className={cn("ml-[3px] fill-white", big ? "h-[22px] w-[22px]" : "h-[16px] w-[16px]")} />
        </span>
        <span className="absolute bottom-[12px] right-[12px] z-[1] rounded-[6px] bg-[rgba(16,24,40,0.82)] px-[8px] py-[2px] text-[11.5px] font-bold tabular-nums text-white">
          {durationMin(guide.duration)}
        </span>
      </span>
      <span
        className={cn(
          "flex flex-1 flex-col gap-[6px]",
          big ? "justify-center px-[26px] py-[24px]" : "px-[18px] pb-[18px] pt-[16px]"
        )}
      >
        <span className="inline-flex items-center gap-[5px] text-[11.5px] font-bold uppercase tracking-[0.04em] text-[var(--stat-ic-navy-fg)]">
          {nav ? <NavIcon name={nav.icon} className="h-[12px] w-[12px]" /> : null}
          {nav?.label ?? guide.category}
        </span>
        <b
          className={cn(
            "font-display font-bold capitalize leading-[1.3] text-[var(--text)]",
            big ? "text-[19px]" : "text-[15.5px]"
          )}
        >
          {guide.title}
        </b>
        <small className="text-[13px] leading-[1.5] text-[var(--text-2)]">{guide.summary}</small>
        <span className="mt-auto pt-[6px] text-[12px] text-[var(--muted)]">
          {steps ? `${steps} steps · ` : ""}
          {durationMin(guide.duration)} min
        </span>
      </span>
    </button>
  );
}

export function HowToUseView() {
  const { session } = useAuth();
  const { guides, addGuide, deleteGuide } = useShell();
  const { toast } = useToast();

  const [query, setQuery] = useState("");
  const [roleTab, setRoleTab] = useState<Role>(session?.user.role ?? "superadmin");
  const [topic, setTopic] = useState<string>("all");
  const [activeGuide, setActiveGuide] = useState<VideoGuide | null>(null);

  // Super Admin Add Video Guide Modal state
  const [addOpen, setAddOpen] = useState(false);
  const [targetRole, setTargetRole] = useState<Role>("admin");
  const [title, setTitle] = useState("");
  const [guideModule, setGuideModule] = useState<string>("");
  const [duration, setDuration] = useState("03:00");
  const [summary, setSummary] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [uploadedBlobUrl, setUploadedBlobUrl] = useState<string | undefined>(
    undefined
  );

  const isSuperAdmin = session?.user.role === "superadmin";

  const role: Role = isSuperAdmin ? roleTab : session?.user.role ?? "superadmin";
  const pageIds = useMemo(() => new Set(guidePages(role).map((n) => n.id)), [role]);
  // Guides for pages the role actually has (a guide for a missing page stays hidden).
  const roleGuides = useMemo(
    () => guides.filter((g) => g.role === role && (!g.module || pageIds.has(g.module))),
    [guides, pageIds, role]
  );
  const topics = useMemo(
    () => [...new Set(roleGuides.map((g) => g.module).filter((m): m is string => Boolean(m)))],
    [roleGuides]
  );
  const visibleGuides = useMemo(() => {
    const q = query.trim().toLowerCase();
    return roleGuides.filter((g) => {
      if (topic !== "all" && g.module !== topic) return false;
      if (!q) return true;
      const label = navOf(role, g.module)?.label ?? g.category;
      return `${g.title} ${g.summary} ${label}`.toLowerCase().includes(q);
    });
  }, [query, role, roleGuides, topic]);
  const featured = visibleGuides.find((g) => g.featured) ?? visibleGuides[0];
  const rest = visibleGuides.filter((g) => g !== featured);
  const roleCount = (r: Role) => {
    const ids = new Set(guidePages(r).map((n) => n.id));
    return guides.filter((g) => g.role === r && (!g.module || ids.has(g.module))).length;
  };

  if (!session) return null;

  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const valid =
      file.type.startsWith("video/") ||
      /\.(mp4|webm|mov)$/i.test(file.name);
    if (!valid) {
      toast("Please upload an MP4, WebM, or MOV video file.", "error");
      return;
    }
    const url = URL.createObjectURL(file);
    setUploadedFileName(file.name);
    setUploadedBlobUrl(url);
  };

  const handlePublishGuide = async () => {
    if (!title.trim()) {
      toast("Video Title is required.", "error");
      return;
    }
    if (!summary.trim()) {
      toast("Short Summary is required.", "error");
      return;
    }
    const mod = guideModule || guidePages(targetRole)[0]?.id;
    const ok = await addGuide({
      role: targetRole,
      module: mod,
      title: title.trim(),
      category: navOf(targetRole, mod)?.label ?? "Walkthrough",
      duration: duration.trim() || "03:00",
      summary: summary.trim(),
      videoUrl: uploadedBlobUrl,
      fileName: uploadedFileName || undefined,
    });
    if (!ok) return;
    setTitle("");
    setSummary("");
    setUploadedFileName("");
    setUploadedBlobUrl(undefined);
    setAddOpen(false);
    toast(
      `Published video guide for ${ROLE_LABELS[targetRole]}.`,
      "ok"
    );
  };

  return (
    <div className="space-y-[18px]">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-[4px]">
        <div>
          <ScopeBreadcrumbs />
          <h1 className="font-display text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-ink">
            How To Use
          </h1>
          <p className="mt-[6px] max-w-[760px] text-[14px] leading-[21px] text-[var(--text-2)]">
            {isSuperAdmin
              ? `Add and manage walkthrough videos for each role — videos published for ${ROLE_LABELS[role]} appear automatically in their How to Use panel.`
              : `Short video walkthroughs for the ${ROLE_LABELS[role]} panel — start with the first one, then pick what you need.`}
          </p>
        </div>

        {/* Strictly Super Admin Only (BUG-015 Lock) */}
        {isSuperAdmin ? (
          <Button variant="primary" id="sg-add-guide-btn" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" />
            Add Video Guide
          </Button>
        ) : null}
      </div>

      {/* Role tabs (Super Admin manages every role's guides) */}
      {isSuperAdmin ? (
        <div className="flex flex-wrap gap-[8px]">
          {ROLE_TABS.map((tab) => (
            <Button
              key={tab.key}
              size="sm"
              variant={tab.key === role ? "primary" : "secondary"}
              aria-pressed={tab.key === role}
              onClick={() => {
                setRoleTab(tab.key);
                setTopic("all");
              }}
            >
              {tab.label}
              <span className="ml-[4px] opacity-80">({roleCount(tab.key)})</span>
            </Button>
          ))}
        </div>
      ) : null}

      {/* Topic chips + search */}
      <div className="flex flex-wrap items-center gap-[10px] rounded-[var(--card-radius)] border border-line bg-surface px-[18px] py-[12px] shadow-[var(--card-shadow)]">
        <div role="tablist" aria-label="Guide topics" className="flex flex-wrap gap-[6px]">
          {["all", ...topics].map((m) => {
            const on = topic === m;
            const nav = m === "all" ? null : navOf(role, m);
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setTopic(m)}
                className={cn(
                  "inline-flex h-[32px] items-center gap-[6px] rounded-full border px-[12px] text-[12.5px] font-semibold transition-colors",
                  on
                    ? "border-[var(--chip-on)] bg-[var(--chip-on)] text-white"
                    : "border-line bg-surface text-[var(--text-2)] hover:border-[var(--border-2)] hover:text-[var(--text)]"
                )}
              >
                {nav ? <NavIcon name={nav.icon} className="h-[13px] w-[13px]" /> : null}
                {m === "all" ? "All Topics" : nav?.label ?? m}
              </button>
            );
          })}
        </div>
        <span className="flex-1" />
        <div className="relative w-full sm:w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search guides"
            aria-label="Search guides"
            className="h-[38px] w-full rounded-[var(--r-sm)] border border-[var(--border-2)] bg-[var(--surface)] pl-9 pr-3 text-[14px] text-ink focus:border-brand focus:outline-none"
          />
        </div>
      </div>

      {!featured ? (
        <div className="rounded-[var(--card-radius)] border border-line bg-surface px-6 py-12 text-center shadow-[var(--card-shadow)]">
          <Film className="mx-auto h-9 w-9 text-ink-muted" />
          <p className="mt-3 text-[13px] text-[var(--text-2)]">
            No guides match.{" "}
            {isSuperAdmin ? "Use Add Video Guide to create one." : "Try another topic."}
          </p>
        </div>
      ) : (
        <div>
          <div className="mb-[12px] mt-[8px] flex items-center gap-[8px] font-display text-[15px] font-extrabold text-[var(--text)]">
            <Flag className="h-[15px] w-[15px]" />
            Start Here
          </div>
          <GuideCard guide={featured} big onOpen={() => setActiveGuide(featured)} />
          {rest.length ? (
            <>
              <div className="mb-[12px] mt-[26px] flex items-center gap-[8px] font-display text-[15px] font-extrabold text-[var(--text)]">
                <List className="h-[15px] w-[15px]" />
                All Guides
                <Badge tone="gray">{rest.length}</Badge>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-[16px]">
                {rest.map((g) => (
                  <GuideCard key={g.id} guide={g} onOpen={() => setActiveGuide(g)} />
                ))}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Video Player Modal */}
      <Modal
        open={Boolean(activeGuide)}
        onClose={() => setActiveGuide(null)}
        title={activeGuide?.title ?? "Walkthrough"}
        subtitle={
          activeGuide
            ? `${ROLE_LABELS[activeGuide.role]} · ${navOf(activeGuide.role, activeGuide.module)?.label ?? activeGuide.category} · ${durationMin(activeGuide.duration)} min`
            : undefined
        }
        footer={
          <>
            {isSuperAdmin && activeGuide ? (
              <Button
                variant="secondary"
                onClick={() => {
                  void deleteGuide(activeGuide.id).then((ok) => ok && toast("Video guide removed.", "info"));
                  setActiveGuide(null);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </Button>
            ) : null}
            <Button variant="secondary" onClick={() => setActiveGuide(null)}>
              Close
            </Button>
          </>
        }
      >
        {activeGuide ? (
          <div className="space-y-4">
            {activeGuide.videoUrl ? (
              <video
                src={activeGuide.videoUrl}
                controls
                className="aspect-video w-full rounded-xl bg-slate-950"
              />
            ) : (
              <div className="flex aspect-video w-full flex-col items-center justify-center rounded-xl bg-gradient-to-br from-navy to-navy-3 p-6 text-center text-white">
                <div className="grid h-14 w-14 place-items-center rounded-full bg-white/15">
                  <Play className="ml-0.5 h-6 w-6 fill-white text-white" />
                </div>
                <div className="mt-3 font-display text-[16px] font-bold">
                  {activeGuide.title}
                </div>
                <p className="mt-1 max-w-md text-[12.5px] text-white/80">
                  Interactive walkthrough preview ({activeGuide.duration}).
                  Uploaded MP4/WebM/MOV files play directly in this player.
                </p>
              </div>
            )}
            <p className="text-[13.5px] leading-relaxed text-ink-2">
              {activeGuide.summary}
            </p>
            {activeGuide.steps?.length ? (
              <div>
                <div className="mb-[8px] text-[11.5px] font-bold uppercase tracking-[0.04em] text-[var(--muted)]">
                  Key Steps
                </div>
                <ol className="space-y-[6px]">
                  {activeGuide.steps.map((step, i) => (
                    <li key={step} className="flex items-center gap-[10px] text-[13px] text-[var(--text)]">
                      <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-[var(--navy-soft)] text-[11px] font-bold text-[var(--navy)]">
                        {i + 1}
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      {/* Super Admin Add Video Guide Modal */}
      {isSuperAdmin ? (
        <Modal
          open={addOpen}
          onClose={() => setAddOpen(false)}
          title="Add Video Guide"
          subtitle="Publish a walkthrough video for a specific Ilmchain role."
          footer={
            <>
              <Button variant="secondary" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" id="sg-publish-guide-btn" onClick={handlePublishGuide}>
                Publish Guide
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="sg-guide-role"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
                >
                  Target Role
                </label>
                <Select
                  id="sg-guide-role"
                  value={targetRole}
                  onChange={(e) => {
                    setTargetRole(e.target.value as Role);
                    setGuideModule("");
                  }}
                  className="sg-modal-input"
                >
                  <option value="superadmin">Super Admin</option>
                  <option value="group">School Owner</option>
                  <option value="admin">School Admin</option>
                  <option value="accountant">Accountant</option>
                  <option value="teacher">Teacher</option>
                  <option value="parent">Parent / Student</option>
                </Select>
              </div>
              <div>
                <label
                  htmlFor="sg-guide-module"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
                >
                  Module
                </label>
                <Select
                  id="sg-guide-module"
                  value={guideModule || guidePages(targetRole)[0]?.id}
                  onChange={(e) => setGuideModule(e.target.value)}
                  className="sg-modal-input"
                >
                  {guidePages(targetRole).map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="sg-guide-title"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
                >
                  Video Title
                </label>
                <input
                  id="sg-guide-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="sg-modal-input"
                  placeholder="e.g. Marking Class Attendance"
                />
              </div>
              <div>
                <label
                  htmlFor="sg-guide-duration"
                  className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
                >
                  Duration
                </label>
                <input
                  id="sg-guide-duration"
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="sg-modal-input"
                  placeholder="03:30"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="sg-guide-summary"
                className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
              >
                Summary
              </label>
              <textarea
                id="sg-guide-summary"
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Briefly describe what this walkthrough covers…"
                className="w-full rounded-[10px] border border-[var(--input-border)] bg-[var(--input-bg)] p-3 text-[13.5px] text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
              />
            </div>

            <div>
              <span className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]">
                Upload Video From Computer (MP4 / WebM / MOV)
              </span>
              <label {...uploadKeys} className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-line-2 bg-fill-2 px-4 py-3 text-[13px] text-ink-2 transition hover:border-brand hover:text-brand">
                <span className="flex items-center gap-2 truncate">
                  <Upload className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {uploadedFileName || "Choose video file from computer…"}
                  </span>
                </span>
                <span className="shrink-0 rounded-md bg-surface px-2.5 py-1 text-[11.5px] font-semibold text-ink shadow-sg-xs">
                  Browse
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                  onChange={handleVideoFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
