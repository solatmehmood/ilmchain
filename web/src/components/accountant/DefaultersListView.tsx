"use client";

/** Accountant Defaulters List — exact port of design P['ac-defaulters'] (accountant-locked.html). */

import React, { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { daysBetween, fdate, monthLabel } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { reminderSummary, sendFeeReminder } from "@/lib/services/feeReminder";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AcHead, AdExportBtn, AdStat, StatClick, defaulterGroups, money, pf, runExport, sgCSV, sgPDF } from "@/components/accountant/acKit";
import { cBal, cStatus, isOverdue, useAcUi, useAcView } from "@/components/accountant/acUi";

export function DefaultersListView() {
  const v = useAcView();
  const { ui, setUi, open, guard, log, acLog } = useAcUi();
  const [q, setQ] = useState("");
  const allGroups = defaulterGroups(v, ui);
  const fAge = ui.defAge;
  const groups = allGroups.filter((g) => fAge === "all" || (fAge === "1-30" ? g.days >= 1 && g.days <= 30 : fAge === "31-60" ? g.days >= 31 && g.days <= 60 : g.days >= 61));
  const ql = q.trim().toLowerCase();
  // Design list-q: hides rows whose text does not contain the query.
  const matchesQ = (g: (typeof groups)[number]) =>
    !ql ||
    `${g.s.name} ${g.s.className} · ${g.s.id} ${g.s.guardianName} ${g.s.guardianPhone} ${g.list.map((c) => `${monthLabel(c.month)} · ${cStatus(c)}`).join(" ")} ${fdate(g.oldest.dueDate)} ${money(g.bal)} ${v.remindedIds[g.s.id] || "Not sent"}`
      .toLowerCase()
      .includes(ql);
  const shown = groups.filter(matchesQ);
  const overdue = v.challans.filter((c) => isOverdue(c));
  const bucket = (lo: number, hi: number) =>
    overdue
      .filter((c) => {
        const d = daysBetween(c.dueDate, v.today);
        return d >= lo && d <= hi;
      })
      .reduce((a, c) => a + cBal(c), 0);
  // Supabase mode sends real email and reports the outcome; mock mode keeps the design's demo wording.
  const sendTo = (g: { s: { name: string; guardianEmail?: string }; bal: number; oldest: { dueDate: string } }) =>
    sendFeeReminder(g.s.guardianEmail, "overdue_reminder", { studentName: g.s.name, amountPKR: Math.round(g.bal), dueDate: g.oldest.dueDate });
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
      [["Student ID", "Student", "Class", "Guardian", "Phone", "Pending Challans", "Oldest Due", "Days Overdue", "Outstanding (PKR)"], ...allGroups.map((g) => [g.s.id, g.s.name, g.s.className, g.s.guardianName, g.s.guardianPhone, g.list.length, g.oldest.dueDate, g.days, g.bal])],
      pf(`Defaulters list exported (${allGroups.length} students).`)
    );
  const pdf = () =>
    sgPDF(v, "Fee Defaulters Report", `${allGroups.length} students · Total ${money(allGroups.reduce((a, g) => a + g.bal, 0))}`, ["Student", "Class", "Guardian", "Phone", "Oldest Due", "Days Overdue", "Outstanding"], allGroups.map((g) => [g.s.name, g.s.className, g.s.guardianName, g.s.guardianPhone, fdate(g.oldest.dueDate), `${g.days}d`, money(g.bal)]));

  return (
    <>
      <AcHead
        v={v}
        title="Defaulters List"
        sub="Students with pending or overdue balances. Send reminders, export lists, or collect payment directly."
        actions={
          <>
            <AdExportBtn onClick={() => runExport("defaulters", v, ui, log)} />
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              CSV
            </button>
            <button type="button" className="btn" onClick={pdf}>
              <Icon name="file" size={14} />
              PDF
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
          <AdStat label="Total overdue" value={money(overdue.reduce((a, c) => a + cBal(c), 0))} sub={pf(`${new Set(overdue.map((c) => c.student_id)).size} students`)} />
        </StatClick>
        <StatClick onClick={() => setUi({ defAge: "1-30", defMode: "overdue" })}>
          <AdStat label="1–30 days" value={money(bucket(1, 30))} sub="Recently overdue · click to filter" />
        </StatClick>
        <StatClick onClick={() => setUi({ defAge: "31-60", defMode: "overdue" })}>
          <AdStat label="31–60 days" value={money(bucket(31, 60))} sub="Follow up by phone · click to filter" />
        </StatClick>
        <StatClick onClick={() => setUi({ defAge: "61+", defMode: "overdue" })}>
          <AdStat label="61+ days" value={money(bucket(61, 9999))} sub="Escalate to principal · click to filter" />
        </StatClick>
      </div>
      <div className="card">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
          <div className="seg" role="tablist">
            {[
              ["overdue", "Overdue only"],
              ["all", "All pending"],
            ].map(([k, l]) => (
              <button type="button" role="tab" key={k} aria-selected={ui.defMode === k} className={ui.defMode === k ? "on" : ""} onClick={() => setUi({ defMode: k! })}>
                {l}
              </button>
            ))}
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
            <input type="search" placeholder="Search student or guardian…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search defaulters" />
          </div>
          {fAge !== "all" || ui.defCls !== "all" ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setUi({ defAge: "all", defCls: "all" })}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">
            {pf(`${groups.length} students`)} · <strong>{money(groups.reduce((a, g) => a + g.bal, 0))}</strong>
          </span>
        </div>
        <div className="table-wrap">
          <table className="table sg-tight">
            <thead>
              <tr>
                <th>Student</th>
                <th>Guardian</th>
                <th>Pending Challans</th>
                <th>Oldest Due</th>
                <th>Outstanding</th>
                <th>Last Reminder</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {groups.length ? (
                groups.map((g) => {
                  const last = v.payments.filter((p) => p.student_id === g.s.id).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))[0];
                  const chips = g.list.map((c) => `${monthLabel(c.month)} · ${cStatus(c)}`);
                  const rem = v.remindedIds[g.s.id];
                  return (
                    <tr key={g.s.id} hidden={!matchesQ(g)}>
                      <td>
                        <div className="cell-title nw">{g.s.name}</div>
                        <div className="cell-sub nw">
                          {g.s.className} · {g.s.id}
                        </div>
                      </td>
                      <td>
                        <div className="nw">{g.s.guardianName}</div>
                        <div className="cell-sub nw">{g.s.guardianPhone}</div>
                      </td>
                      <td>
                        {chips.map((t, i) => (
                          <span className="chip" key={i} style={{ margin: "1px 4px 1px 0" }}>
                            {t}
                          </span>
                        ))}
                      </td>
                      <td className="nw">
                        {fdate(g.oldest.dueDate)}
                        {g.days > 0 ? <span className="overdue-tag">{g.days} days overdue</span> : <span className="cell-sub">Not yet due</span>}
                      </td>
                      <td className="r nw strong">{money(g.bal)}</td>
                      <td className="nw sec">
                        {rem ? (
                          <>
                            <Icon name="tick" size={14} style={{ display: "inline", verticalAlign: -2, color: "var(--green-tx)" }} /> {rem}
                          </>
                        ) : (
                          <span className="muted">Not sent</span>
                        )}
                      </td>
                      <td className="r nw">
                        <button type="button" className="btn btn-sm" onClick={() => remind(g.s.id)}>
                          <Icon name="bell" size={14} />
                          Remind
                        </button>{" "}
                        <button type="button" className="btn btn-sm" onClick={() => open({ kind: "pay", id: g.oldest.id })}>
                          <Icon name="wallet" size={14} />
                          Collect
                        </button>{" "}
                        {last ? (
                          <button className="btn btn-sm btn-ghost" onClick={() => open({ kind: "receipt", id: last.id })}>
                            <Icon name="receipt" size={14} />
                            Last receipt
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-row">No defaulters for this filter. All balances are clear.</div>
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
