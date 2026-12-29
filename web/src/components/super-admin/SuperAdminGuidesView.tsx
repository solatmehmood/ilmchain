"use client";

/* Exact DOM port of design-preview/super-admin-locked.html → guidesPage(), guideCard(), openGuide() and openGuideForm(). */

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

const GUIDE_ROLES: Role[] = ["superadmin", "group", "admin", "accountant", "teacher", "parent"];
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
const guidePages = (role: Role): NavItem[] => ROLE_NAV_ITEMS[role].filter((n) => !/-(guides|settings)$/.test(n.id) && !GUIDE_SKIP.has(n.id));
const navOf = (role: Role, id?: string) => ROLE_NAV_ITEMS[role].find((n) => n.id === id);
const pageOk = (role: Role, id?: string) => !id || guidePages(role).some((n) => n.id === id);
const embedOf = (url: string) => {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/);
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}`;
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
};

function GuideCard({ g, big, onOpen }: { g: VideoGuide; big?: boolean; onOpen: () => void }) {
  const nv = navOf(g.role, g.module) || { label: g.category, icon: "layers" };
  const steps = g.steps?.length ?? 0;
  const isLink = !g.videoPath && g.videoUrl && /^https?:/.test(g.videoUrl);
  return (
    <button className={`vg-card ${big ? "big" : ""}`} onClick={onOpen} aria-label={`Play ${g.title}`}>
      <span className={`vg-thumb ${thumbTone(g.module ?? g.id)}`}>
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
          <Icon name={nv.icon} size={big ? 22 : 18} />
        </span>
        <span className="vg-play">
          <Icon name="play" size={big ? 22 : 16} />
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
          {steps} steps · {dur(g.duration)} min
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
  const roles: Role[] = mgr ? GUIDE_ROLES : viewer === "admin" ? GUIDE_ROLES.filter((r) => r !== "superadmin" && r !== "group") : [viewer];
  const router = useRouter();
  const { guides, addGuide, deleteGuide, updateGuide } = useShell();
  const { toast } = useToast();
  const [R, setR] = useState<Role>(viewer);
  const [gMod, setGMod] = useState("all");
  const [gQ, setGQ] = useState("");
  const [open, setOpen] = useState<VideoGuide | null>(null);

  const roleGuides = (r: Role) => guides.filter((g) => g.role === r && pageOk(r, g.module));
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
  const feat1 = list.find((g) => g.featured) || list[0];
  const rest = list.filter((g) => g !== feat1);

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
  const [gf, setGf] = useState({ title: "", role: "superadmin" as Role, module: "", dur: "2:30", url: "", summary: "", steps: "" });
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
  const [uploading, setUploading] = useState(false);
  const saving = useRef(false);
  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const steps = gf.steps.split("\n").map((x) => x.trim()).filter(Boolean);
    if (!gf.title.trim() || !gf.summary.trim() || !gf.dur.trim()) return setFormErr("Add a title, a short summary and the duration.");
    if (!/^\d{1,2}:[0-5]\d$/.test(gf.dur.trim())) return setFormErr("Write the duration as minutes:seconds, for example 2:30.");
    if (durSec(gf.dur.trim()) === 0) return setFormErr("The duration must be longer than 0:00.");
    if (gf.title.trim().length > 160) return setFormErr("The title can be at most 160 characters.");
    if (gf.summary.trim().length > 500) return setFormErr("The summary can be at most 500 characters.");
    if (steps.length > 20) return setFormErr("A guide can have at most 20 key steps (one per line).");
    if (steps.some((x) => x.length > 240)) return setFormErr("Each key step can be at most 240 characters.");
    if (gf.url.trim() && !/^https:\/\/\S+$/i.test(gf.url.trim())) return setFormErr("The video link must start with https://");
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
        {feat1 ? (
          <>
            <div className="sec-title">
              <Icon name="flag" size={15} />
              Start here
            </div>
            <GuideCard g={feat1} big onOpen={() => openGuide(feat1)} />
            {rest.length ? (
              <>
                <div className="sec-title mt">
                  <Icon name="list" size={15} />
                  All guides <span className="chip">{rest.length}</span>
                </div>
                <div className="vg-grid">
                  {rest.map((g) => (
                    <GuideCard key={g.id} g={g} onOpen={() => openGuide(g)} />
                  ))}
                </div>
              </>
            ) : null}
          </>
        ) : (
          <div className="card">
            <div className="empty-row">{`No guides match. ${mgr ? "Use Add Video Guide to create one." : "Try another topic."}`}</div>
          </div>
        )}
      </div>

      {/* Player */}
      <DesignModal
        open={Boolean(open)}
        onClose={closeGuide}
        title={open?.title ?? ""}
        sub={open && nv ? `${ROLE_LABELS[open.role]} · ${nv.label} · ${dur(open.duration)} min` : undefined}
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
              <button className="btn" onClick={closeGuide}>
                <Icon name="x" size={15} />
                Close
              </button>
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
                <p className="sm">{open.summary}</p>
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
          <Field label="Title" req ic="edit">
            <input
              type="text"
              name="title"
              value={gf.title}
              maxLength={160}
              placeholder="e.g. Generate bulk challans"
              onChange={(e) => setGf({ ...gf, title: e.target.value })}
            />
          </Field>
          <div className="grid-2 g-tight">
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
                {guidePages(gf.role).map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Duration (min:sec)" req>
              <input
                type="text"
                name="dur"
                value={gf.dur}
                maxLength={5}
                placeholder="2:30"
                inputMode="numeric"
                onChange={(e) => setGf({ ...gf, dur: e.target.value })}
              />
            </Field>
            <Field label="Video or embed URL" hint="Optional · YouTube and Vimeo links play inside Ilmchain">
              <input
                type="url"
                name="url"
                value={gf.url}
                placeholder="https://youtu.be/… or Vimeo link"
                maxLength={500}
                onChange={(e) => setGf({ ...gf, url: e.target.value })}
              />
            </Field>
            <Field label="Or upload video from computer" cls="span2">
              <label {...uploadKeys} className="btn btn-sm" style={{ cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Icon name="upload" size={14} />
                Choose Video File (MP4 / WebM)
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (!f.type.startsWith("video/") && !/\.(mp4|webm|mov)$/i.test(f.name)) {
                      toast("Please upload an MP4, WebM, or MOV video file.", "error");
                      return;
                    }
                    setFileName(f.name);
                    setFileUrl(URL.createObjectURL(f));
                    setFile(f);
                  }}
                />
              </label>
              <div className="sm muted" id="sg-guide-file-lbl" style={{ marginTop: 6 }}>
                {fileName ? (
                  <>
                    Uploaded: <strong>{fileName}</strong>
                  </>
                ) : (
                  "No video file selected · plays directly in Ilmchain"
                )}
              </div>
            </Field>
          </div>
          <Field label="Summary" req>
            <textarea
              name="summary"
              rows={2}
              placeholder="What will the viewer learn?"
              value={gf.summary}
              maxLength={500}
              onChange={(e) => setGf({ ...gf, summary: e.target.value })}
            />
          </Field>
          <Field label="Key steps" hint="One per line — they become chapters in the player">
            <textarea
              name="steps"
              rows={4}
              placeholder="One step per line"
              value={gf.steps}
              onChange={(e) => setGf({ ...gf, steps: e.target.value })}
            />
          </Field>
          <FormError msg={formErr} cls="mt-s" />
        </form>
      </DesignDrawer>
      {formGuard.dialog}
    </>
  );
}
