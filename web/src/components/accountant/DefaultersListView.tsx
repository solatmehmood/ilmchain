"use client";

/** Accountant Defaulters List — exact port of design P['ac-defaulters'] (accountant-locked.html). */

import type { FeeChallan } from "@/lib/types/domain";
import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Segx } from "@/components/super-admin/AddSchoolDrawer";
import { fdate, monthLabel } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { reminderSummary, sendFeeReminder } from "@/lib/services/feeReminder";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AcHead, AdStat, StatClick, defaulterGroups, money, pf, sgCSV } from "@/components/accountant/acKit";
import { cBal, cStatus, isOverdue, owedNow, useAcUi, useAcView, dueOn } from "@/components/accountant/acUi";

export function DefaultersListView() {
  const v = useAcView();
  const { ui, setUi, open, guard, acLog } = useAcUi();
  const [q, setQ] = useState("");
  const allGroups = defaulterGroups(v, ui);
  const fAge = ui.defAge;
  const groups = allGroups.filter((g) => fAge === "all" || (fAge === "1-30" ? g.days >= 1 && g.days <= 30 : fAge === "31-60" ? g.days >= 31 && g.days <= 60 : g.days >= 61));
  const ql = q.trim().toLowerCase();
  // Design list-q: hides rows whose text does not contain the query.
  const matchesQ = (g: (typeof groups)[number]) =>
    !ql ||
    `${g.s.name} ${g.s.className} · ${g.s.id} ${g.s.guardianName} ${g.s.guardianPhone} ${g.list.map((c) => `${monthLabel(c.month)} · ${cStatus(c)}`).join(" ")} ${fdate(dueOn(g.oldest))} ${money(g.bal)} ${v.remindedIds[g.s.id] || "Not sent"}`
      .toLowerCase()
      .includes(ql);
  const shown = groups.filter(matchesQ);
  // Cards follow class and search; the age filter is what they set, so each card adds up the students that filter shows (by oldest due).
  const matched = allGroups.filter(matchesQ);
  const owed = (g: (typeof groups)[number]) => g.list.filter((c) => isOverdue(c));
  const overdue = matched.flatMap(owed);
  const owed1 = (c: FeeChallan) => owedNow(c, v.policy.lateFine, v.today);
  const bucket = (lo: number, hi: number) =>
    matched
      .filter((g) => g.days >= lo && g.days <= hi)
      .flatMap(owed)
      .reduce((a, c) => a + owed1(c), 0);
  // Supabase mode sends real email and reports the outcome; mock mode keeps the design's demo wording.
  const sendTo = (g: { s: { name: string; guardianEmail?: string }; bal: number; oldest: FeeChallan }) =>
    sendFeeReminder(g.s.guardianEmail, "overdue_reminder", { studentName: g.s.name, amountPKR: Math.round(g.bal), dueDate: dueOn(g.oldest) });
  const remind = async (sid: string) => {
    if (!guard()) return;
    const g = allGroups.find((x) => x.s.id === sid);
    if (!g) return;
    if (!isSupabaseConfigured()) {
      v.markReminded(g.s.id);
      acLog("remind", `Reminder sent to ${g.s.guardianName}`, `${g.s.name} · ${g.s.className} · WhatsApp and email`);
      designToast(`Reminder sent to ${g.s.guardianName} by WhatsApp and email.`, "ok");
      return;
    }
    const status = await sendTo(g);
    if (status === "sent" || status === "queued") v.markReminded(g.s.id);
    const sum = reminderSummary([status]);
    acLog("remind", `${sum.text} · ${g.s.guardianName}`, `${g.s.name} · ${g.s.className}`);
    designToast(sum.text, sum.ok ? "ok" : "warn", `${g.s.guardianName} · ${g.s.name}`);
  };
  const remindAll = async () => {
    if (!guard()) return;
    // Only the rows on screen: class, age and search filters all apply.
    const all = shown;
    if (!isSupabaseConfigured()) {
      all.forEach((x) => v.markReminded(x.s.id));
      acLog("remind", `${all.length} payment reminders sent to defaulters`, "WhatsApp and email to every overdue guardian");
      designToast(`${all.length} payment reminders sent to guardians.`, "ok");
      return;
    }
    const batch = all.slice(0, 25);
    const statuses = await Promise.all(batch.map(sendTo));
    batch.forEach((x, i) => (statuses[i] === "sent" || statuses[i] === "queued") && v.markReminded(x.s.id));
    const sum = reminderSummary(statuses);
    const rest = all.length > batch.length ? `First ${batch.length} of ${all.length} defaulters` : `${all.length} defaulters`;
    acLog("remind", sum.text, `${rest} · email delivery`);
    designToast(sum.text, sum.ok ? "ok" : "warn", rest);
  };
  const csv = () =>
    sgCSV(
      `ilmchain-defaulters-${v.today}.csv`,
      [["Student ID", "Student", "Class", "Guardian", "Phone", "Pending Challans", "Oldest Due", "Days Overdue", "Outstanding (PKR)"], ...shown.map((g) => [g.s.id, g.s.name, g.s.className, g.s.guardianName, g.s.guardianPhone, g.list.length, dueOn(g.oldest), g.days, g.bal])],
      pf(`Defaulters list exported (${shown.length} students).`)
    );

  return (
    <>
      <AcHead
        v={v}
        title="Defaulters List"
        sub="Students who owe fees. Remind the guardian or collect the payment."
        actions={
          <>
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              Export
            </button>
            {shown.length ? (
              <button type="button" className="btn btn-primary" onClick={remindAll}>
                <Icon name="bell" size={14} />
                Remind All ({shown.length})
              </button>
            ) : null}
          </>
        }
      />
      <div className="stats mb">
        <StatClick onClick={() => setUi({ defAge: "all", defMode: "overdue" })}>
          <AdStat label="Total overdue" value={money(overdue.reduce((a, c) => a + owed1(c), 0))} sub={pf(`${new Set(overdue.map((c) => c.student_id)).size} students`)} />
        </StatClick>
        <StatClick onClick={() => setUi({ defAge: "1-30", defMode: "overdue" })}>
          <AdStat label="1–30 days" value={money(bucket(1, 30))} sub="Recently overdue" />
        </StatClick>
        <StatClick onClick={() => setUi({ defAge: "31-60", defMode: "overdue" })}>
          <AdStat label="31–60 days" value={money(bucket(31, 60))} sub="Follow up by phone" />
        </StatClick>
        <StatClick onClick={() => setUi({ defAge: "61+", defMode: "overdue" })}>
          <AdStat label="61+ days" value={money(bucket(61, 9999))} sub="Escalate to principal" />
        </StatClick>
      </div>
      <div className="pg-filters mb">
          <div className="seg-pills">
            <Segx cur={ui.defMode} onPick={(x) => setUi({ defMode: x })} opts={[["overdue", "Overdue only"], ["all", "All pending"]]} />
          </div>
          <SearchSelect
            name="cls"
            compact
            opts={[["all", "All classes"], ...v.classLabels]}
            value={ui.defCls}
            onChange={(val) => setUi({ defCls: val })}
            aria-label="Filter by class"
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search name…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search defaulters" />
          </div>
          {fAge !== "all" || ui.defCls !== "all" ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ defAge: "all", defCls: "all" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="table ac-ch ac-def">
            <thead>
              <tr>
                <th>Student</th>
                <th>Guardian</th>
                <th>Oldest due</th>
                <th>Balance Due</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.length ? (
                shown.map((g) => {
                  const rem = v.remindedIds[g.s.id];
                  return (
                    <tr key={g.s.id}>
                      <td>
                        <div className="cell-title nw">{g.s.name}</div>
                        <div className="cell-sub nw">{g.s.className}</div>
                      </td>
                      <td>
                        <div className="nw">{g.s.guardianName}</div>
                        <div className="cell-sub nw">{g.s.guardianPhone}</div>
                      </td>
                      <td className="nw">
                        {fdate(dueOn(g.oldest))}
                        <div className="cell-sub">{g.days > 0 ? <span className="overdue-tag">{g.days} days overdue</span> : "Not yet due"}</div>
                      </td>
                      <td className="nw">
                        <b className="strong">{money(g.bal)}</b>
                        <div className="cell-sub">{g.list.map((c) => monthLabel(c.month)).join(", ")}</div>
                      </td>
                      <td className="nw">
                        <button type="button" className="btn btn-sm" onClick={() => remind(g.s.id)}>
                          <Icon name={rem ? "tick" : "bell"} size={14} />
                          Remind
                        </button>{" "}
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => open({ kind: "pay", id: g.oldest.id, all: true })}>
                          <Icon name="wallet" size={14} />
                          Collect
                        </button>
                        {rem ? <div className="cell-sub">Reminded {rem}</div> : null}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-row">No defaulters for this filter.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
