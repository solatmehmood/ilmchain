"use client";

/**
 * School Admin building blocks — design head() crumbs for role admin, stat() with the admin
 * STAT_META icons (runtime STAT_META of school-admin-locked.html), stat click buttons, badges,
 * role badge, calendar event rows (upcomingHTML) and shared derivations from the app stores.
 */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { Stat } from "@/components/design/kit";
export { DateWrap } from "@/components/design/kit";
import { amp } from "@/components/executive/gpKit";
import { downloadCSV } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";

export { Person, GpBadge as AdBadge, Segx, tblEmpty, fshort, WEEKDAY, greet, kTick, pf, amp } from "@/components/executive/gpKit";

/** Design STAT_META (runtime value, after every Object.assign in the design file). */
const AD_STAT: Record<string, [string, string]> = {
  "Monthly recurring revenue": ["wallet", "green"], "Active": ["tick", "green"], "Grace period": ["clock", "amber"],
  "Read-only lockout": ["lock", "red"], "Active schools": ["building", "green"], "Total spend": ["wallet", "navy"],
  "Change vs previous month": ["trend", "blue"], "New admissions": ["user-plus", "green"], "Average attendance": ["check", "blue"],
  "Overdue fees": ["alert", "red"], "On scholarship": ["award", "amber"], "Deleted schools": ["trash", "red"],
  "Purging within 7 days": ["clock", "amber"], "Recoverable MRR": ["undo", "green"], "Grace accounts": ["clock", "amber"],
  "Locked accounts": ["lock", "red"], "Students enrolled": ["users", "blue"], "Spend this month": ["receipt", "amber"],
  "Year complete": ["flag", "navy"], "Staff": ["briefcase", "navy"], "Attendance today": ["check", "blue"],
  "December fee collection": ["wallet", "green"], "Open complaints & feedback": ["message", "red"],
  "Running costs": ["bolt", "amber"], "One-time purchases": ["box", "blue"], "December 2026 spend": ["wallet", "navy"],
  "Monthly running cost average": ["chart", "navy"], "Open": ["alert", "red"], "In review": ["clock", "amber"], "Resolved": ["tick", "green"],
  "From parents / teachers": ["users", "blue"], "Collected today": ["wallet", "green"], "Collected in December": ["calendar", "blue"],
  "Outstanding (all months)": ["alert", "red"], "Partial payments": ["clock", "amber"], "Total overdue": ["alert", "red"],
  "1–30 days": ["clock", "amber"], "31–60 days": ["clock", "amber"], "61+ days": ["alert", "red"], "Submitted": ["send", "blue"],
  "Awaiting response": ["clock", "amber"], "Attendance rate": ["check", "blue"], "Present": ["tick", "green"], "Absent": ["x", "red"],
  "Late": ["clock", "amber"], "Leave": ["calendar", "blue"], "Balance due": ["alert", "red"], "Paid this session": ["wallet", "green"],
  "Monthly fee": ["card", "blue"], "Homework due": ["book", "blue"], "Notices this week": ["bell", "blue"], "Total marks": ["award", "blue"],
  "Percentage": ["chart", "blue"], "Overall grade": ["award", "green"], "Class position": ["users", "navy"],
  "Linked families": ["link", "navy"], "Students in families": ["users", "blue"], "Sibling discounts": ["award", "amber"],
  "Suggested links": ["info", "amber"], "Live now": ["video", "red"], "Online classes today": ["calendar", "blue"],
  "Auto-attendance (7 days)": ["check", "green"], "Host issues (7 days)": ["alert", "amber"], "Upcoming tests (14 days)": ["clip", "blue"],
  "This week / next week": ["calendar", "navy"], "Schedule clashes": ["alert", "red"], "Heavy weeks": ["clock", "amber"],
  "Tests marked": ["clip", "navy"], "Class average": ["chart", "blue"], "Pass rate": ["check", "green"],
  "Strongest subject": ["award", "amber"], "Upcoming meetings": ["calendar", "blue"], "Next 7 days": ["clock", "navy"],
  "Completed": ["tick", "green"], "Cancelled": ["slash", "navy"], "Cancelled / needs update": ["alert", "amber"],
  "Outstanding in December": ["clock", "amber"], "Dec collection rate": ["chart", "blue"], "Collected this month": ["wallet", "green"],
  "Outstanding balance": ["alert", "red"], "Overdue students": ["alert", "red"], "Billed": ["file", "blue"],
  "Collected": ["wallet", "green"], "Still due": ["clock", "amber"], "Overdue": ["alert", "red"], "Today’s attendance": ["check", "green"],
  "Class attendance": ["trend", "blue"], "Upcoming tests": ["calendar", "blue"], "Parent meetings": ["calendar", "blue"],
  "My classes": ["grid", "navy"], "Students across campuses": ["users", "blue"], "Sections not marked": ["clock", "amber"],
  "Term attendance": ["check", "green"], "December billed": ["receipt", "navy"], "Outstanding": ["alert", "red"],
  "Tests completed": ["tick", "green"], "Average test score": ["chart", "blue"], "PTMs completed": ["tick", "green"],
  "Upcoming PTMs": ["calendar", "blue"], "Classes today": ["video", "blue"], "Join rate": ["activity", "green"],
  "Upcoming classes": ["calendar", "navy"], "Classes attended": ["check", "green"], "Missed": ["x", "red"],
  "Average score": ["award", "blue"], "Total staff": ["users", "blue"], "Campus admins": ["shield", "navy"], "Teachers": ["book", "blue"],
  "Accountants": ["wallet", "green"], "Outstanding invoices": ["receipt", "red"], "Students on platform": ["users", "blue"],
  "Registered schools": ["building", "navy"], "Total students": ["users", "blue"], "Monthly revenue (MRR)": ["wallet", "green"],
  "Overdue & renewals": ["alert", "amber"], "Overdue &amp; renewals": ["alert", "amber"], "Collected revenue": ["wallet", "green"],
  "Net monthly trend": ["chart", "blue"], "Unpaid / overdue": ["clock", "amber"], "At-risk (locked)": ["lock", "red"],
  "Total campuses": ["building", "navy"], "Performing well": ["award", "green"], "Needs attention": ["alert", "red"],
  "Students & classes": ["users", "blue"], "Students &amp; classes": ["users", "blue"], "Campus staff": ["shield", "navy"],
  "Attendance & online": ["check", "blue"], "Attendance &amp; online": ["check", "blue"], "Results & open issues": ["award", "amber"],
  "Results &amp; open issues": ["award", "amber"], "Fee revenue (PKR)": ["wallet", "green"], "Dec 2026 fee revenue": ["wallet", "green"],
  "Total expenses (PKR)": ["receipt", "amber"], "Dec 2026 expenses": ["receipt", "amber"], "Dec 2026 net surplus": ["trend", "green"],
  "Open issues": ["alert", "red"], "Resolved issues": ["check", "green"], "Announcements": ["mail", "navy"],
};

/** stat(label, value, sub) — label titleFix ("&" → "And"). */
export function AdStat({ label, value, sub, noCount }: { label: string; value: React.ReactNode; sub?: React.ReactNode; noCount?: boolean }) {
  // Month names in a label change with the calendar; the icon map is written with December.
  const key = label.replace(/January|February|March|April|May|June|July|August|September|October|November/, "December").replace(/\((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov)\)/, "(Dec)");
  const [ic, tone] = AD_STAT[label] ?? AD_STAT[key] ?? ["info", "blue"];
  return <Stat label={amp(label)} value={value} sub={sub} icon={ic} tone={tone} noCount={noCount} />;
}

/** `<button class="sg-stat-click">` wrapping a stat (design sgGoPage stat links). */
export function StatClick({ title, onClick, children }: { title?: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="sg-stat-click" onClick={onClick} title={title || undefined}>
      {children}
    </button>
  );
}

/** head(t, sub, actions) for school roles: "{school} / {campus} / {role}" (default School Admin). */
export function AdHead({
  school,
  campus,
  role = "School Admin",
  title,
  sub,
  actions,
  extra,
}: {
  school: string;
  campus: string;
  /** Crumb role label (design ROLES[role].label). */
  role?: string;
  title: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
  /** Extra nodes after <p> inside the left column (e.g. greet-date). */
  extra?: React.ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <div className="crumbs">
          {school}
          <span>/</span>
          {campus}
          <span>/</span>
          {role}
        </div>
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
        {extra}
      </div>
      <div className="page-actions">{actions}</div>
    </div>
  );
}

/** Design roleBadge(r). */
const ROLE_IC: Record<string, string> = { "School Admin": "shield", "Campus Admin": "shield", Accountant: "wallet", Teacher: "book" };
const ROLE_CLS: Record<string, string> = { "School Admin": "r-admin", "Campus Admin": "r-admin", Accountant: "r-acc", Teacher: "r-teach" };
export function AdRoleBadge({ role }: { role: string }) {
  return (
    <span className={`role-badge ${ROLE_CLS[role] || ""}`}>
      <Icon name={ROLE_IC[role] || "user"} size={12} />
      {role}
    </span>
  );
}

/** Card head with icon tile: `<div class="card-head"><div><h3><span class="h-ic {tone}">icon</span>title</h3><p>sub</p></div>{right}</div>`. */
export function CardHead({ icon, tone, title, sub, right }: { icon: string; tone: string; title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="card-head">
      <div>
        <h3>
          <span className={`h-ic ${tone}`}>
            <Icon name={icon} size={15} />
          </span>
          {title}
        </h3>
        {sub !== undefined ? <p>{sub}</p> : null}
      </div>
      {right}
    </div>
  );
}

/** Design headIcons() HEAD_IC: icon tile picked from a card title. */
const HEAD_IC: Array<[RegExp, string, string]> = [
  [/attendance|present/i, "check", "t-green"], [/challan|fee structure|receipt|invoice/i, "receipt", "t-blue"], [/payment|collect|defaulter|balance|fees?\b/i, "wallet", "t-amber"],
  [/diary|homework|notice/i, "book", "t-blue"], [/mark|report|grade|exam/i, "award", "t-amber"], [/complaint|feedback|submission|message/i, "message", "t-red"], [/student|child/i, "users", "t-blue"],
  [/class|section/i, "grid", "t-navy"], [/discount|fine|rule/i, "sliders", "t-navy"], [/history|timeline|month|day/i, "calendar", "t-navy"], [/school|tenant/i, "building", "t-navy"],
];
export const headIc = (t: string): [string, string] => {
  const m = HEAD_IC.find(([re]) => re.test(t));
  return m ? [m[1], m[2]] : ["layers", "t-blue"];
};

/** Design dlCSV(name, rows): download + "Report exported" toast (app CSV policy: zipped). */
export function dlCSV(name: string, rows: Array<Array<string | number>>) {
  downloadCSV(name, rows);
  designToast("Report exported", "ok", `${name} · ${rows.length - 1} row${rows.length === 2 ? "" : "s"}`);
}

/** injectExport(): the Export button prepended to .page-actions. */
export function AdExportBtn({ onClick }: { onClick: () => void }) {
  return (
    <button className="btn" onClick={onClick}>
      <Icon name="download" size={15} />
      Export
    </button>
  );
}

/** Design money(): `PKR 12,345`. */
export const money = (n: number) => `PKR ${Math.round(n).toLocaleString("en-US")}`;
