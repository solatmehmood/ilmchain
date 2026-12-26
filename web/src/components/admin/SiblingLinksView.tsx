"use client";

/** School Admin · Sibling Links — exact port of design P['ad-siblings'] + famCard(). Families = app students grouped by familyId. */

import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/design/Icon";
import { Tween } from "@/components/design/kit";
import { fdate } from "@/lib/design/charts";
import { avatarTone, initials } from "@/lib/design/markup";
import { designToast } from "@/lib/design/toasts";
import { AdHead, AdStat, Person, Segx, StatClick, dlCSV } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { famSuggestions, families } from "@/components/admin/adDerive";
import type { AdminStudent } from "@/lib/services/adminStore";
import { gradeRank } from "@/lib/utils/gradeRank";

const pad = (n: number) => String(n).padStart(2, "0");
const sch = (s: AdminStudent) => (s.concessionType && s.concessionType !== "None" ? s.concessionType : s.discount !== "None" ? s.discount.replace(/\s*\d+%$/, "") : "None");

export function Av({ name, cls = "" }: { name: string; cls?: string }) {
  const ini = initials(name);
  return (
    <span className={`avatar${cls ? ` ${cls}` : ""}`} data-tone={avatarTone(ini)}>
      {ini}
    </span>
  );
}
/** Design kidChip(k, lbl). */
export function KidChip({ k, lbl }: { k: AdminStudent; lbl?: string }) {
  return (
    <span className="kid-chip" title={`${k.name} · ${k.className}`}>
      <Av name={k.name} cls="xs" />
      {lbl || k.name.split(" ")[0]}
      <small>{k.className}</small>
    </span>
  );
}

export function SiblingLinksView() {
  const router = useRouter();
  const { open, ui, setUi, setExt, guard } = useAdminUi();
  const v = useAdminView();
  const { students } = v;
  const parentOn = true;
  const F = families(students).map((f) => {
    const kids = f.kids.slice().sort((a, b) => gradeRank(b.className) - gradeRank(a.className) || a.name.localeCompare(b.name));
    const first = f.kids[0]!;
    const since = f.kids.map((k) => k.admittedMonth).sort()[0] ?? v.sess.startDate.slice(0, 7);
    return { id: f.id, kids, parent: first.guardianName, relation: "Guardian", phone: first.guardianPhone, email: first.guardianEmail || "—", portal: parentOn, since: since >= v.sess.startDate.slice(0, 7) ? v.sess.startDate : `${since}-01` };
  });
  const sugg = famSuggestions(students);
  const inFam = F.reduce((a, f) => a + f.kids.length, 0);
  const famQ = ui.famQ || "";
  const q = famQ.trim().toLowerCase();
  const list = F.filter((f) => !q || `${f.id} ${f.parent} ${f.email} ${f.kids.map((k) => `${k.name} ${k.className}`).join(" ")}`.toLowerCase().includes(q));
  // Review and linked families are separate tabs (owner, 2026-12-26); review opens first while it has rows.
  const [picked, setTab] = useState("");
  const sib = students.filter((s) => sch(s) === "Sibling"), orphan = sib.filter((s) => !s.familyId);

  const review = sugg.length + orphan.length;
  const tab = picked || (review ? "review" : "families");
  // Suggestions match on guardian name and phone.
  const phonesOf = (kids: AdminStudent[]) => {
    const all = [...new Set(kids.map((k) => k.guardianPhone).filter(Boolean))];
    if (!all.length) return "No phone on record";
    return all.length === 1 && kids.every((k) => k.guardianPhone) ? `${all[0]} · same phone` : all.join(", ");
  };
  const unlink = (fid: string, k: AdminStudent) => {
    if (!guard()) return;
    const fam = F.find((f) => f.id === fid);
    const gone = fam ? fam.kids.length <= 2 : false;
    const ids = gone && fam ? fam.kids.map((x) => x.id) : [k.id];
    if (isSupabaseConfigured()) {
      const members = students.filter((s) => ids.includes(s.id) && s.dbId);
      const to = (f: string | null) => Object.fromEntries(members.map((s) => [s.dbId!, f]));
      // When only two were linked both leave the family, but only the clicked child leaves the parent's login.
      void v.assignFamilies(to(null), { keep: members.filter((s) => s.id !== k.id).map((s) => s.dbId!) }).then((revoked) => {
        if (!revoked) return;
        designToast(gone ? "Family unlinked" : "Child unlinked", "warn", gone ? `${fid} had only one child left, so the link was removed. ${k.name} no longer appears in the family's parent login.` : `${k.name} is no longer in this family and no longer appears in the family's parent login.`, {
          label: "Undo",
          onClick: () => void v.assignFamilies(to(fid), { restore: revoked }),
        });
      });
      return;
    }
    setExt((x) => ({ ...x, fam: { ...x.fam, ...Object.fromEntries(ids.map((i) => [i, null])) } }));
    designToast(gone ? "Family unlinked" : "Child unlinked", "warn", gone ? `${fid} had only one child left, so the link was removed.` : `${k.name} now has a separate parent account.`, {
      label: "Undo",
      onClick: () => setExt((x) => ({ ...x, fam: { ...x.fam, ...Object.fromEntries(ids.map((i) => [i, fid])) } })),
    });
  };
  const exportFams = () =>
    dlCSV("sibling-families.csv", [
      ["Family", "Parent", "Relation", "Phone", "Email", "Portal login", "Children", "Classes"],
      ...list.map((f) => [f.id, f.parent, f.relation, f.phone, f.email, f.portal ? "Yes" : "No", f.kids.map((k) => k.name).join("; "), f.kids.map((k) => k.className).join("; ")]),
    ]);

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Sibling Links"
        sub="Link brothers and sisters under one parent account, so a family sees every child with a single login."
        actions={
          <>
            <button type="button" className="btn" onClick={exportFams}>
              <Icon name="download" size={14} />
              Export Families
            </button>
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-family" })}>
              <Icon name="link" size={15} />
              Link siblings
            </button>
          </>
        }
      />
      <div className="stats">
        <StatClick
          title=""
          onClick={() => {
            setUi({ famQ: "" });
            setTab("families");
          }}
        >
          <AdStat label="Linked families" value={<Tween k="fam-n" val={F.length} />} sub={`${F.filter((f) => f.portal).length} with a shared portal login`} />
        </StatClick>
        <StatClick title="" onClick={() => router.push("/admin/students")}>
          <AdStat label="Students in families" value={<Tween k="fam-k" val={inFam} />} sub={`${Math.round((inFam / Math.max(1, students.length)) * 100)}% of ${students.length} students`} />
        </StatClick>
        <StatClick
          title=""
          onClick={() => {
            setUi({ stuSch: "yes" });
            router.push("/admin/students");
          }}
        >
          <AdStat label="Sibling discounts" value={<Tween k="fam-d" val={sib.length} />} sub={`${v.discountRules.siblingSecondChildPct}% off tuition${orphan.length ? ` · ${orphan.length} not linked` : ""}`} />
        </StatClick>
        <StatClick title="" onClick={() => setTab("review")}>
          <AdStat label="Suggested links" value={<Tween k="fam-s" val={sugg.length} />} sub={sugg.length ? "Same guardian and phone on separate records" : "Nothing to review"} />
        </StatClick>
      </div>
      <div className="mb mt">
        <Segx
          cur={tab}
          onPick={setTab}
          opts={[
            ["review", <><Icon name="info" size={13} />Needs Review</>, review],
            ["families", <><Icon name="link" size={13} />Linked Families</>, F.length],
          ]}
        />
      </div>
      {tab === "review" ? (
        <div className="card fam-sugg">
          <div className="table-wrap">
            <table className="table fam-review">
              <thead>
                <tr>
                  <th>Guardian</th>
                  <th>Children</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sugg.map((g) => (
                  <tr key={g.ids.join(",")}>
                    <td>
                      <Person
                        name={g.kids[0]?.guardianName || "Guardian"}
                        sub={phonesOf(g.kids)}
                      />
                    </td>
                    <td>
                      <div className="fam-names">
                        {g.kids.map((k) => (
                          <span key={k.id}>
                            {k.name} <small className="muted">{k.className}</small>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="r">
                      <button type="button" className="btn btn-sm" onClick={() => open({ kind: "add-family", ids: g.ids })}>
                        <Icon name="link" size={14} />
                        Link
                      </button>
                    </td>
                  </tr>
                ))}
                {orphan.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Person name={o.guardianName} sub="Sibling discount, no sibling linked" />
                    </td>
                    <td>{`${o.name} (${o.className})`}</td>
                    <td className="r">
                      <button type="button" className="btn btn-sm" onClick={() => open({ kind: "add-family", ids: [o.id] })}>
                        <Icon name="link" size={14} />
                        Find Sibling
                      </button>
                    </td>
                  </tr>
                ))}
                {!review ? (
                  <tr>
                    <td colSpan={3}>
                      <div className="empty-row">Nothing to review.</div>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
      <div className="card mb">
        <div className="toolbar">
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search families…" value={famQ} onChange={(e) => setUi({ famQ: e.target.value })} aria-label="Search families" />
          </div>
          <span className="grow" />
          <span className="sm muted" id="fam-count">
            {list.length} famil{list.length === 1 ? "y" : "ies"}
          </span>
        </div>
      </div>
      <div className="fam-grid" id="fam-grid">
        {list.length ? (
          list.map((f) => (
            <div className="card fam-card" key={f.id}>
              <div className="fam-top">
                <Av name={f.parent} />
                <div className="fam-p">
                  <b>{f.parent}</b>
                  <span>{f.relation} · shared parent account</span>
                </div>
                <span className="mono fam-id">{f.id}</span>
              </div>
              <div className="fam-acct">
                <span>
                  <Icon name="mail" size={13} />
                  {f.email}
                </span>
                <span>
                  <Icon name="phone" size={13} />
                  {f.phone}
                </span>
              </div>
              <div className={`fam-login ${f.portal ? "" : "off"}`}>
                <Icon name="shield" size={13} />
                {isSupabaseConfigured() ? `${f.kids.length} children linked as one family` : f.portal ? `One portal login · sees all ${f.kids.length} children` : "Portal login not sent yet"}
              </div>
              <div className="fam-kids">
                {f.kids.map((k, i) => (
                  <div className="fam-kid" key={k.id}>
                    <button className="fk-main" onClick={() => open({ kind: "student", id: k.id })}>
                      <Av name={k.name} />
                      <span className="fk-t">
                        <b>{k.name}</b>
                        <small>
                          {k.className} · Roll {pad(k.roll)}
                          {i === 0 ? " · eldest" : ""}
                        </small>
                      </span>
                    </button>
                    {sch(k) !== "None" ? <span className="chip accent">{sch(k)}</span> : null}
                    <button className="icon-btn" onClick={() => unlink(f.id, k)} title={`Unlink ${k.name}`} aria-label={`Unlink ${k.name}`}>
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="fam-foot">
                <span className="sm muted">
                  <Icon name="link" size={12} /> Linked {fdate(f.since)}
                </span>
                <button type="button" className="btn btn-sm" onClick={() => open({ kind: "edit-family", id: f.id })}>
                  <Icon name="edit" size={14} />
                  Manage
                </button>
              </div>
            </div>
          ))
        ) : (
          <div className="empty-row">{q ? "No linked families match your search." : "No families are linked yet."}</div>
        )}
      </div>
        </>
      )}
    </>
  );
}
