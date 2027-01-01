"use client";

/* Exact DOM port of design-preview/super-admin-locked.html → guidesPage(), guideCard(), openGuide() and openGuideForm(). */

import { PC_GROUPS } from "@/components/parent/ParentTabs";
import { Select } from "@/components/design/Select";
import { apiUploadGuideVideo } from "@/lib/services/guidesApi";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ROLE_NAV_ITEMS, type NavItem } from "@/lib/config/navigation";
import { ROLE_LABELS } from "@/lib/services/authService";
import { useShell, type VideoGuide } from "@/lib/services/shellStore";
import type { Role } from "@/lib/types/domain";
import { useToast } from "@/components/ui/ToastProvider";
import { Icon } from "@/components/design/Icon";
import { uploadKeys, DesignDrawer, DesignModal, Field, PageHead, FormError, useDiscardGuard } from "@/components/design/kit";
import { fdate } from "@/lib/design/charts";

// Super Admin has no guides of its own (user, 2026-12-30).
const GUIDE_ROLES: Role[] = ["group", "admin", "accountant", "teacher", "parent"];
const pad = (n: number) => String(n).padStart(2, "0");
const dur = (d: string) => d.replace(/^0(\d:)/, "$1");
const durSec = (d: string) => {
  const [m, s] = String(d).split(":").map(Number);
  return (m || 0) * 60 + (s || 0);
};
const fmtSec = (n: number) => `${Math.floor(n / 60)}:${pad(n % 60)}`;
/** App nav ids that differ from the design page id (thumb tone hashes the design id). */
const DESIGN_PAGE_ID: Record<string, string> = { "ac-class-fees": "ac-classes", "t-exams": "t-marks" };
/** App-only nav pages with no design page: not offered as guide pages (teacher My Students). */
const GUIDE_SKIP = new Set(["t-students"]);
const thumbTone = (m: string) => ["t0", "t1", "t2", "t3", "t4", "t5"][[...(DESIGN_PAGE_ID[m] ?? m)].reduce((a, c) => a + c.charCodeAt(0), 0) % 6];
/** Module dropdown: each role's sidebar, same order (keep in step with the *ShellConfig nav lists). */
const SIDEBAR: Record<Role, string[]> = {
  superadmin: ["sa-overview", "sa-revenue", "sa-schools", "sa-features", "sa-payments", "sa-billing", "sa-deleted"],
  group: ["gp-overview", "gp-campus", "gp-staff", "gp-students", "gp-finance", "gp-ops", "gp-results", "gp-complaints", "gp-alumni", "gp-notices"],
  admin: ["ad-overview", "ad-setup", "ad-staff", "ad-students", "ad-siblings", "ad-promotion", "ad-alumni", "ad-attendance", "ad-timetable", "ad-syllabus", "ad-online", "ad-tests", "ad-exams", "ad-ptm", "ad-reports", "ad-expenses", "ad-complaints"],
  accountant: ["ac-overview", "ac-challans", "ac-collections", "ac-defaulters", "ac-payroll"],
  teacher: ["t-overview", "t-attendance", "t-diary", "t-timetable", "t-syllabus", "t-online", "t-tests", "t-exams", "t-promotion", "t-feedback", "t-ptm"],
  parent: ["p-overview", "p-fees", "p-diary", "p-studies", "p-contact"],
};
/** A page by id, including the Parent sidebar's two tab groups. Older guides may use a page outside the sidebar. */
const navOf = (role: Role, id?: string): NavItem | undefined => {
  const g = role === "parent" ? PC_GROUPS.find((x) => x.id === id) : undefined;
  if (g) return { id: g.id, label: g.label, shortLabel: g.short, href: g.tabs[0]!.href, icon: g.icon as NavItem["icon"] };
  return ROLE_NAV_ITEMS[role].find((n) => n.id === id);
};
const guidePages = (role: Role): NavItem[] => SIDEBAR[role].map((id) => navOf(role, id)!);
const pageOk = (role: Role, id?: string) => !id || (Boolean(navOf(role, id)) && !/-(guides|settings)$/.test(id) && !GUIDE_SKIP.has(id));
const embedOf = (url: string) => {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
};

function GuideCard({ g, onOpen }: { g: VideoGuide; onOpen: () => void }) {
  const nv = navOf(g.role, g.module) || { label: g.category, icon: "layers" };
  const steps = g.steps?.length ?? 0;
  const isLink = !g.videoPath && g.videoUrl && /^https?:/.test(g.videoUrl);
  // A frame of the video itself; without one the drawn placeholder stays.
  const fill: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };
  // Loaded only near the screen, so a phone does not fetch every video at once.
  const thumb = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = thumb.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const shot = g.videoUrl && !isLink ? (
    near ? <video src={`${g.videoUrl}#t=2`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden="true" style={fill} /> : null
  ) : null;
  return (
    <button className="vg-card" onClick={onOpen} aria-label={`Play ${g.title}`}>
      <span ref={thumb} className={`vg-thumb ${thumbTone(g.module ?? g.id)}`}>
        {shot ?? (
          <>
            <span className="vg-shot" aria-hidden="true">
              <i className="vs-side" />
              <span className="vs-main">
                <i className="vs-h" />
                <span className="vs-row">
                  <i />
                  <i />
                  <i />
                </span>
                <i className="vs-l" />
                <i className="vs-l s" />
              </span>
            </span>
            <span className="vg-ic">
              <Icon name={nv.icon} size={18} />
            </span>
          </>
        )}
        <span className="vg-play">
          <Icon name="play" size={16} />
        </span>
        <span className="vg-dur">{dur(g.duration)}</span>
      </span>
      <span className="vg-body">
        <span className="vg-mod">
          <Icon name={nv.icon} size={12} />
          {nv.label}
        </span>
        <b>{g.title}</b>
        <small>{g.summary}</small>
        <span className="vg-meta">
          {steps > 1 ? `${steps} steps · ` : ""}
          {dur(g.duration)} min
          {isLink ? (
            <>
              {" · "}
              <Icon name="link" size={11} /> video link
            </>
          ) : null}
        </span>
      </span>
    </button>
  );
}

/**
 * Design guidesPage() for every role. `viewer` = signed-in role (design state.role):
 * superadmin manages guides for all roles; other roles see only their own (design guideRolesFor/guideMgr).
 * `head` renders the role's page head (design head()); SA keeps PageHead.
 */
export function SuperAdminGuidesView({ viewer = "superadmin", head }: { viewer?: Role; head?: (sub: string) => React.ReactNode } = {}) {
  const mgr = viewer === "superadmin";
  // Design guideRolesFor(): School Admin also browses Accountant / Teacher / Parent guides.
  const roles: Role[] = mgr ? GUIDE_ROLES : viewer === "admin" ? GUIDE_ROLES.filter((r) => r !== "group") : [viewer];
  const router = useRouter();
  const { guides, addGuide, deleteGuide, updateGuide } = useShell();
  const { toast } = useToast();
  const [R, setR] = useState<Role>(viewer === "superadmin" ? "group" : viewer);
  const [gMod, setGMod] = useState("all");
  const [gQ, setGQ] = useState("");
  const [open, setOpen] = useState<VideoGuide | null>(null);

  // Sidebar order; a guide for a page outside the sidebar goes last.
  const rank = (g: VideoGuide) => (SIDEBAR[g.role].indexOf(g.module ?? "") + 1) || Infinity;
  const roleGuides = (r: Role) => guides.filter((g) => g.role === r && pageOk(r, g.module) && (!isSupabaseConfigured() || Boolean(g.videoPath))).sort((a, b) => rank(a) - rank(b) || 0);
  const all = roleGuides(R);
  const mods = [...new Set(all.map((g) => g.module).filter((m): m is string => Boolean(m)))];
  const list = useMemo(() => {
    const q = gQ.trim().toLowerCase();
    return all.filter(
      (g) =>
        (gMod === "all" || g.module === gMod) &&
        (!q || `${g.title} ${g.summary} ${navOf(R, g.module)?.label ?? ""}`.toLowerCase().includes(q))
    );
  }, [all, gMod, gQ, R]);

  // ---------- player (design vp-stage simulation) ----------
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const total = open ? durSec(open.duration) : 0;
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setPlaying(false);
  };
  useEffect(() => () => stop(), []);
  const toggle = () => {
    if (timer.current) return stop();
    setPlaying(true);
    setPos((p) => (p >= total ? 0 : p));
    timer.current = setInterval(() => {
      setPos((p) => {
        const n = Math.min(total, p + 5);
        if (n >= total) stop();
        return n;
      });
    }, 250);
  };
  const openGuide = (g: VideoGuide) => {
    stop();
    setPos(0);
    setOpen(g);
  };
  const closeGuide = () => {
    stop();
    setOpen(null);
  };
  const chap = open
    ? (open.steps?.length ? open.steps : ["Watch the walkthrough"]).map((s, i, arr) => ({
        s,
        t: Math.round((total * i) / arr.length),
      }))
    : [];

  // ---------- add / edit form ----------
  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [gf, setGf] = useState({ title: "", role: "group" as Role, module: "", dur: "2:30", url: "", summary: "", steps: "" });
  const [fileName, setFileName] = useState("");
  const [fileUrl, setFileUrl] = useState<string | undefined>();
  const [formErr, setFormErr] = useState("");
  const [formBase, setFormBase] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const formGuard = useDiscardGuard(
    formOpen && JSON.stringify([gf, fileName, file?.name ?? ""]) !== formBase,
    () => setFormOpen(false),
    "You started a video guide. If you leave now, it won’t be saved.",
    "Nothing was saved. The guide was not changed."
  );
  const openForm = (g: VideoGuide | null) => {
    const role = g ? g.role : R;
    setEditId(g ? g.id : null);
    const init = {
      title: g?.title ?? "",
      role,
      module: g?.module ?? guidePages(role)[0]?.id ?? "",
      dur: g ? dur(g.duration) : "2:30",
      url: !g?.videoPath && g?.videoUrl && /^https?:/.test(g.videoUrl) ? g.videoUrl : "",
      summary: g?.summary ?? "",
      steps: (g?.steps ?? []).join("\n"),
    };
    setGf(init);
    setFileName(g?.fileName ?? "");
    setFileUrl(undefined);
    setFile(null);
    setFormBase(JSON.stringify([init, g?.fileName ?? "", ""]));
    setFormErr("");
    setFormOpen(true);
  };
  /** Accepts the file only once its length is read, so the duration is never typed by hand. */
  const pickVideo = (f: File) => {
    if (!/^video\/(mp4|webm)$/.test(f.type)) return toast("Please upload an MP4 or WebM video.", "error");
    if (f.size > 50 * 1024 * 1024) return toast("The video must be 50 MB or smaller.", "error");
    const url = URL.createObjectURL(f);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      setGf((cur) => ({ ...cur, dur: fmtSec(Math.max(1, Math.round(probe.duration))) }));
      setFileName(f.name);
      setFileUrl(url);
      setFile(f);
    };
    probe.onerror = () => toast("This video could not be read.", "error");
    probe.src = url;
  };
  const [uploading, setUploading] = useState(false);
  const saving = useRef(false);
  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const steps = gf.steps.split("\n").map((x) => x.trim()).filter(Boolean);
    if (!editId && !file) return setFormErr("Choose a video file.");
    if (!gf.title.trim()) return setFormErr("Add a title.");
    if (gf.title.trim().length > 160) return setFormErr("The title can be at most 160 characters.");
    let videoPath: string | undefined;
    if (file && fileUrl && isSupabaseConfigured()) {
      if (uploading) return;
      setUploading(true);
      try {
        videoPath = await apiUploadGuideVideo(file);
      } catch (err) {
        return setFormErr(err instanceof Error ? err.message : "Could not upload the video.");
      } finally {
        setUploading(false);
      }
    }
    const vals = {
      title: gf.title.trim(),
      role: gf.role,
      module: gf.module,
      category: navOf(gf.role, gf.module)?.label ?? "Walkthrough",
      duration: gf.dur.trim(),
      summary: gf.summary.trim(),
      steps: steps.length ? steps : ["Watch the walkthrough"],
      videoUrl: videoPath ? undefined : (fileUrl ?? (gf.url.trim() || undefined)),
      // "" clears a previous upload when a link replaces it; undefined keeps it.
      videoPath: videoPath ?? (gf.url.trim() ? "" : undefined),
      fileName: fileName || undefined,
    };
    if (saving.current) return;
    saving.current = true;
    const ok = await (editId ? updateGuide(editId, vals) : addGuide(vals));
    saving.current = false;
    if (!ok) return setFormErr("The guide was not saved.");
    setR(gf.role);
    setGMod("all");
    setFormOpen(false);
    toast(
      editId ? "Guide saved" : "Video guide added",
      "ok",
      `${vals.title} · shown on the ${ROLE_LABELS[gf.role]} How to Use page.`
    );
  };

  const nv = open ? navOf(open.role, open.module) || { label: open.category, icon: "layers", href: "" } : null;
  const emb = !open?.videoPath && open?.videoUrl && /^https?:/.test(open.videoUrl) ? embedOf(open.videoUrl) : null;
  const isFile = Boolean(open?.videoPath) || Boolean(open?.videoUrl && !/^https?:/.test(open.videoUrl));

  return (
    <>
      {head ? head(`Short video walkthroughs for the ${ROLE_LABELS[R]} panel — start with the first one, then pick what you need.`) : null}
      {mgr ? (
      <PageHead
        title="How To Use"
        sub={`Add and manage walkthrough videos for each role — videos published for ${ROLE_LABELS[R]} appear automatically in their How to Use panel.`}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => openForm(null)}>
            <Icon name="plus" size={15} />
            Add Video Guide
          </button>
        }
      />
      ) : null}
      {roles.length > 1 ? (
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {roles.map((r) => (
          <button
            key={r}
            type="button"
            className={`btn btn-sm ${r === R ? "btn-primary" : ""}`}
            onClick={() => {
              setR(r);
              setGMod("all");
            }}
          >
            {ROLE_LABELS[r]} <span style={{ opacity: 0.8, marginLeft: 4 }}>({roleGuides(r).length})</span>
          </button>
        ))}
      </div>
      ) : null}
      <div className="card mb">
        <div className="toolbar">
          <div className="vg-chips" role="tablist">
            <button className={`chip-f ${gMod === "all" ? "on" : ""}`} onClick={() => setGMod("all")}>
              All topics
            </button>
            {mods.map((m) => {
              const n = navOf(R, m);
              return (
                <button key={m} className={`chip-f ${gMod === m ? "on" : ""}`} onClick={() => setGMod(m)}>
                  <Icon name={n?.icon ?? "layers"} size={13} />
                  {n?.label ?? m}
                </button>
              );
            })}
          </div>
          <span className="grow" />
          <div className="search">
            <Icon name="search" size={15} />
            <input
              type="search"
              placeholder="Search guides"
              value={gQ}
              onChange={(e) => setGQ(e.target.value)}
              aria-label="Search guides"
            />
          </div>
        </div>
      </div>
      <div id="vg-wrap">
        {list.length ? (
          <>
            <div className="sec-title">
              <Icon name="list" size={15} />
              All guides <span className="chip">{list.length}</span>
            </div>
            <div className="vg-grid">
              {list.map((g) => (
                <GuideCard key={g.id} g={g} onOpen={() => openGuide(g)} />
              ))}
            </div>
          </>
        ) : (
          <div className="card">
            <div className="empty-row">{`No guides match. ${mgr ? "Use Add Video Guide to create one." : all.length ? "Try another topic." : "No videos yet."}`}</div>
          </div>
        )}
      </div>

      {/* Player */}
      <DesignModal
        open={Boolean(open)}
        onClose={closeGuide}
        title={open?.title ?? ""}
        sub={open && nv ? `${isFile && !mgr && open.role === viewer ? "" : `${ROLE_LABELS[open.role]} · `}${nv.label} · ${dur(open.duration)} min` : undefined}
        width={820}
        foot={
          open ? (
            <>
              {mgr ? (
              <>
              <button
                className="btn btn-danger-ghost"
                onClick={() => {
                  const g = open;
                  closeGuide();
                  void deleteGuide(g.id).then((ok) => ok && toast("Guide removed", "ok", `${g.title} · no longer shown to ${ROLE_LABELS[g.role]}.`, {
                    label: "Undo",
                    onClick: () => {
                      const { id: _id, updatedAt: _u, ...rest } = g;
                      void _id;
                      void _u;
                      void addGuide(rest).then((back) => back && toast("Guide restored", "info"));
                    },
                  }));
                }}
              >
                <Icon name="trash" size={15} />
                Remove
              </button>
              <button
                className="btn"
                onClick={() => {
                  const g = open;
                  closeGuide();
                  openForm(g);
                }}
              >
                <Icon name="edit" size={15} />
                Edit
              </button>
              </>
              ) : null}
              {/* A school role closes an uploaded video with the X (user, 2026-12-30). */}
              {isFile && !mgr ? null : (
                <button className="btn" onClick={closeGuide}>
                  <Icon name="x" size={15} />
                  Close
                </button>
              )}
              <button
                className="btn btn-primary"
                onClick={() => {
                  const g = open;
                  closeGuide();
                  if (g.role === viewer) {
                    const href = navOf(g.role, g.module)?.href;
                    if (href) router.push(href);
                  } else {
                    toast(`${ROLE_LABELS[g.role]} panel`, "info", `This guide appears on the ${ROLE_LABELS[g.role]} How to Use page.`);
                  }
                }}
              >
                {open.role === viewer ? `Open ${nv?.label}` : `Preview as ${ROLE_LABELS[open.role]}`}
                <Icon name="arrow" size={15} />
              </button>
            </>
          ) : null
        }
      >
        {open ? (
          <>
            <div className="vp">
              {isFile && open.videoUrl ? (
                <video className="vp-frame" controls playsInline src={open.videoUrl} style={{ background: "black" }} />
              ) : emb ? (
                <iframe
                  className="vp-frame"
                  src={emb}
                  title={open.title}
                  allow="accelerometer; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              ) : (
                <div className={`vp-stage ${thumbTone(open.module ?? open.id)}${playing ? " playing" : ""}`} id="vp-stage">
                  <div className="vp-center">
                    <button className="vp-big" onClick={toggle} aria-label="Play">
                      <Icon name="play" size={26} />
                    </button>
                    <b>{open.title}</b>
                    <span>
                      {open.videoUrl ? `Video link: ${open.videoUrl}` : "Preview player · the walkthrough video plays here"}
                    </span>
                  </div>
                  <div className="vp-bar">
                    <button className="vp-btn" onClick={toggle} aria-label="Play or pause">
                      <Icon name="play" size={14} />
                    </button>
                    <span className="vp-time" id="vp-time">
                      {fmtSec(pos)} / {fmtSec(total)}
                    </span>
                    <span
                      className="vp-track"
                      onClick={(e) => {
                        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                        setPos(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total));
                      }}
                    >
                      {chap.slice(1).map((c) => (
                        <i key={c.t} style={{ left: `${(c.t / total) * 100}%` }} />
                      ))}
                      <span className="vp-fill" id="vp-fill" style={{ width: `${total ? (pos / total) * 100 : 0}%` }} />
                    </span>
                  </div>
                </div>
              )}
            </div>
            {/* An uploaded video needs nothing beside it (user, 2026-12-30). */}
            {isFile ? null : (
              <div className="vp-grid">
                <div>
                  <div className="dsec-h">
                    <span className="lbl-i">
                      <Icon name="list" size={13} />
                      Key steps
                    </span>
                  </div>
                  <ol className="vp-steps">
                    {chap.map((c, i) => {
                      const nx = chap[i + 1] ? chap[i + 1].t : total + 1;
                      return (
                        <li key={i}>
                          <button
                            className={pos >= c.t && pos < nx && !emb ? "on" : ""}
                            disabled={Boolean(emb)}
                            onClick={() => {
                              setPos(c.t);
                              if (!timer.current) toggle();
                            }}
                          >
                            <span className="vs-n">{i + 1}</span>
                            <span className="vs-t">{c.s}</span>
                            <span className="vs-time">{fmtSec(c.t)}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </div>
                <div className="vp-side">
                  <div className="dsec-h">
                    <span className="lbl-i">
                      <Icon name="info" size={13} />
                      About this guide
                    </span>
                  </div>
                  {open.summary ? <p className="sm">{open.summary}</p> : null}
                  <dl className="tk-dl">
                    <div>
                      <dt>For</dt>
                      <dd>{ROLE_LABELS[open.role]}</dd>
                    </div>
                    <div>
                      <dt>Module</dt>
                      <dd>
                        <Icon name={nv?.icon ?? "layers"} size={13} /> {nv?.label}
                      </dd>
                    </div>
                    <div>
                      <dt>Added</dt>
                      <dd>
                        {/^\d{4}-/.test(open.updatedAt) ? fdate(open.updatedAt.slice(0, 10)) : open.updatedAt} · Ilmchain Team
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}
          </>
        ) : null}
      </DesignModal>

      {/* Add / edit guide */}
      <DesignDrawer
        open={formOpen}
        onClose={formGuard.requestClose}
        title={editId ? "Edit video guide" : "Add Video Guide"}
        sub={
          editId
            ? `${editId} · shown in the ${ROLE_LABELS[gf.role]} panel`
            : "Add a walkthrough to a role’s How to Use page"
        }
        foot={
          <>
            <button className="btn" onClick={formGuard.requestClose}>
              <Icon name="x" size={15} />
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" form="guide-form">
              <Icon name="save" size={15} />
              {editId ? "Save guide" : "Add guide"}
            </button>
          </>
        }
      >
        <form id="guide-form" onSubmit={submitForm} noValidate>
          <input type="hidden" name="id" value={editId ?? ""} />
          <div className="form-grid">
            <Field label="Video" req={!editId} div cls="span2">
              <label {...uploadKeys} className="btn btn-sm" style={{ cursor: "pointer", alignSelf: "flex-start" }}>
                <Icon name="upload" size={14} />
                Choose Video
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) pickVideo(f);
                  }}
                />
              </label>
              <div className="sm muted" id="sg-guide-file-lbl">
                {file ? `${fileName} · ${gf.dur}` : fileName || "MP4 or WebM, up to 50 MB"}
              </div>
            </Field>
            <Field label="Title" req ic="edit" cls="span2">
              <input
                type="text"
                name="title"
                value={gf.title}
                maxLength={160}
                placeholder="e.g. Generate bulk challans"
                onChange={(e) => setGf({ ...gf, title: e.target.value })}
              />
            </Field>
            <Field label="Show to">
              <Select
                name="role"
                value={gf.role}
                onChange={(e) => {
                  const r = e.target.value as Role;
                  setGf({ ...gf, role: r, module: guidePages(r)[0]?.id ?? "" });
                }}
              >
                {GUIDE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Module">
              <Select name="module" id="guide-mod" value={gf.module} onChange={(e) => setGf({ ...gf, module: e.target.value })}>
                {[...guidePages(gf.role), ...(SIDEBAR[gf.role].includes(gf.module) ? [] : [navOf(gf.role, gf.module)].filter((n) => n !== undefined))].map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <FormError msg={formErr} cls="mt-s" />
        </form>
      </DesignDrawer>
      {formGuard.dialog}
    </>
  );
}
