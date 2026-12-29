"use client";

/**
 * School Owner building blocks — design head() for role group, stat() with the
 * group STAT_META icons, badge(), person(), segx() and the PKR formatters.
 */

import { shortRefs } from "@/lib/utils/shortRef";
import { curMonth, curMonYear } from "@/lib/config/months";
import { useAuth } from "@/components/auth/AuthProvider";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { Stat } from "@/components/design/kit";
import { initials } from "@/lib/design/markup";
import { avatarTone } from "@/lib/design/markup";

/** Design STAT_META entries used by the group pages (taken from the rendered design DOM). */
const GP_STAT: Record<string, [string, string]> = {
  "Total campuses": ["building", "navy"], "Total students": ["users", "blue"], "Total staff": ["users", "blue"],
  "Dec 2026 fee revenue": ["wallet", "green"], "Dec 2026 expenses": ["receipt", "amber"], "Dec 2026 net surplus": ["trend", "green"],
  "Attendance today": ["check", "blue"], "Staff attendance": ["users", "navy"], "Open issues": ["alert", "red"], "Performing well": ["award", "green"],
  "Needs attention": ["alert", "red"], "Students & classes": ["users", "blue"], "Campus staff": ["shield", "navy"],
  "Attendance & online": ["check", "blue"], "Results & open issues": ["award", "amber"], "Term attendance": ["check", "green"],
  "Sections not marked": ["clock", "amber"], "December billed": ["receipt", "navy"], "Collected in December": ["calendar", "blue"],
  "Outstanding": ["alert", "red"], "Overdue students": ["alert", "red"], "Running costs": ["bolt", "amber"],
  "One-time purchases": ["box", "blue"], "Total spend": ["wallet", "navy"], "Tests completed": ["tick", "green"],
  "Average test score": ["chart", "blue"], "Upcoming tests": ["calendar", "blue"], "PTMs completed": ["tick", "green"],
  "Upcoming PTMs": ["calendar", "blue"], "Open": ["alert", "red"], "In review": ["clock", "amber"], "Resolved": ["tick", "green"],
  "Campus admins": ["shield", "navy"], "Teachers": ["book", "blue"], "Accountants": ["wallet", "green"],
  "Resolved issues": ["check", "green"], "Announcements": ["mail", "navy"],
};

/** stat(label, value, sub) — label "&" rendered as "And" (design titleFix on .stat-label). */
export function GpStat({ label, value, sub, noCount }: { label: string; value: React.ReactNode; sub?: React.ReactNode; noCount?: boolean }) {
  // Icons are keyed on the design's December labels; match them whatever the current month is.
  const key = label.replace(curMonYear(), "Dec 2026").replace(`Collected in ${curMonth()}`, "Collected in December").replace(`${curMonth()} billed`, "December billed");
  const [ic, tone] = GP_STAT[key] ?? ["info", "blue"];
  return <Stat label={label.replace(/ & /g, " And ")} value={value} sub={sub} icon={ic} tone={tone} noCount={noCount} />;
}

/** head(t, sub, actions) for role group. */
export function GpHead({ title, sub, actions }: { title: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode }) {
  const { activeSchool } = useAuth();
  return (
    <div className="page-head">
      <div>
        <div className="crumbs">
          {activeSchool?.name}<span>/</span>All Campuses<span>/</span>School Owner
        </div>
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      <div className="page-actions">{actions}</div>
    </div>
  );
}

/** injectExport(): the Export button prepended to .page-actions. */
export function ExportBtn({ onClick }: { onClick: () => void }) {
  return (
    <button className="btn" onClick={onClick}>
      <Icon name="download" size={15} />
      Export
    </button>
  );
}

const BADGE_KIND: Record<string, string> = {
  Active: "green", Paid: "green", Resolved: "green", Present: "green", Saved: "green",
  Grace: "amber", "Grace Period": "amber", Partial: "amber", "In Review": "amber", Late: "amber",
  Leave: "blue", Homework: "blue", Locked: "red", "Read-Only Lockout": "red", Overdue: "red", Open: "red", Absent: "red",
  Due: "gray", Diary: "gray", Notice: "gray",
};
/** badge(t, kind) with titleFix ("&" → "And"). */
export function GpBadge({ t, kind }: { t: string; kind?: string }) {
  return <span className={`badge b-${kind || BADGE_KIND[t] || "gray"}`}>{t.replace(/ & /g, " And ")}</span>;
}

/** person(name, sub) with toneAvatars(). */
export function Person({ name, sub }: { name: string; sub?: React.ReactNode }) {
  const ini = initials(name);
  return (
    <div className="person">
      <span className="avatar" data-tone={avatarTone(ini)}>
        {ini}
      </span>
      <div style={{ minWidth: 0 }}>
        <div className="cell-title">{name}</div>
        {sub ? <div className="cell-sub">{shortRefs(sub)}</div> : null}
      </div>
    </div>
  );
}

export { Segx } from "@/components/super-admin/AddSchoolDrawer";

export const tblEmpty = (n: number, t: string) => (
  <tr>
    <td colSpan={n}>
      <div className="empty-row">{t}</div>
    </td>
  </tr>
);

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Design fshort(): "04 Dec". */
export const fshort = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${d} ${MON[+m! - 1]}`;
};
export const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};
export const kTick = (v: number) => (v >= 1000 ? Math.round(v / 1000) + "k" : String(Math.round(v)));

/** Design pluralFix() on a text node: "1 records" → "1 record" (not after a digit, "." or ","). */
const SING: Record<string, string> = { students: "student", payments: "payment", vouchers: "voucher", records: "record", families: "family", tests: "test", classes: "class", subjects: "subject", children: "child", meetings: "meeting", days: "day", items: "item", challans: "challan", receipts: "receipt", complaints: "complaint", messages: "message", teachers: "teacher", sections: "section", entries: "entry", schools: "school", videos: "video", reminders: "reminder", expenses: "expense", assets: "asset", Students: "Student", Payments: "Payment", Vouchers: "Voucher", Records: "Record", Families: "Family", Tests: "Test", Classes: "Class", Subjects: "Subject", Children: "Child", Meetings: "Meeting", Days: "Day", Items: "Item", Challans: "Challan", Schools: "School", Videos: "Video", Teachers: "Teacher", Sections: "Section", Entries: "Entry" };
const SING_RX = new RegExp("(^|[^\\d.,])1 (" + Object.keys(SING).join("|") + ")\\b", "g");
export const pf = (s: string) => s.replace(SING_RX, (_m, pre: string, word: string) => pre + "1 " + SING[word]);
/** Design titleFix() for TC_SEL text. */
export const amp = (s: string) => s.replace(/ & /g, " And ");

/** Design roleBadge(r). The app stores the campus head as "School Admin"; the design badge text is "Campus Admin". */
const ROLE_IC: Record<string, string> = { "School Admin": "shield", Accountant: "wallet", Teacher: "book" };
const ROLE_CLS: Record<string, string> = { "School Admin": "r-admin", Accountant: "r-acc", Teacher: "r-teach" };
export function RoleBadge({ role }: { role: string }) {
  return (
    <span className={`role-badge ${ROLE_CLS[role] || ""}`}>
      <Icon name={ROLE_IC[role] || "user"} size={12} />
      {role === "School Admin" ? "Campus Admin" : role}
    </span>
  );
}

