/**
 * School Owner campus view model — port of the design's cv(c) / cvRate / cvOpen /
 * cvToday / cvSpend and the performance score used by gp-overview and gp-campus
 * (design-preview/executive-principal-locked.html, "campus view model").
 *
 * Inputs are app data (executiveStore campus stats, staff, issues, AuthProvider campuses)
 * plus seeded per-campus extras for fields the app does not track yet (sections, weekly
 * attendance, results, tests, expenses, PTMs). Seeds are DATA, not design.
 */

import { passPct } from "@/lib/config/passMark";
import type { ExecutiveIssue, ExecutiveStaffMember, CampusFinanceSummary } from "@/lib/services/executiveStore";
import { addDays, tipHTML } from "@/lib/design/charts";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Seeded extras belong to the mock demo only; a live school shows its own records or an empty state. */
const seedFor = (id: string): CampusSeed | undefined => (isSupabaseConfigured() ? undefined : CAMPUS_SEEDS[id]);

export type CampusStatus = "Active" | "Setting Up";

/** Design campus record (gpCampuses()[i]). */
export interface GpCampus {
  id: string;
  code: string;
  name: string;
  area: string;
  head: string;
  email: string;
  phone: string;
  status: CampusStatus;
  opened: string;
  features: Partial<Record<string, boolean>>;
}

export interface CampusExpenseRow {
  date: string;
  type: "OpEx" | "CapEx";
  cat: string;
  desc: string;
  amount: number;
}

export interface CampusSeed {
  code: string;
  area: string;
  email: string;
  phone: string;
  opened: string;
  sections: number;
  att: { present: number; marked: number; secUn: number; weeks: number[] };
  novFees: [number, number];
  results: Array<[string, number]>;
  tests: Array<[string, string, string, string, number, number, number]>;
  upcoming: number;
  expenses: CampusExpenseRow[];
  ptms: Array<[string, string, string, string]>;
}

/** Seeded extras for the demo tenant's campuses (keyed by app campus id). */
export const CAMPUS_SEEDS: Record<string, CampusSeed> = {
  "cmp-1": {
    code: "DHA", area: "DHA Phase 6, Karachi", email: "dha@beacons.edu", phone: "+92 21 3584 7700", opened: "2014",
    sections: 14, att: { present: 389, marked: 412, secUn: 0, weeks: [95.1, 94.2, 93.8, 95.4, 94.9, 94.6] },
    novFees: [6120000, 5980000],
    results: [["English", 82], ["Mathematics", 78], ["Science", 85], ["Urdu", 74]],
    tests: [["2026-11-20", "Class One-D", "Mathematics", "Unit Test", 79, 97, 56], ["2026-11-27", "Prep-D", "English", "Quiz", 84, 100, 68], ["2026-12-03", "Class One-D", "Science", "Quiz", 81, 96, 62]],
    upcoming: 3,
    expenses: [
      { date: "2026-11-05", type: "OpEx", cat: "Electricity", desc: "K-Electric Bill — October", amount: 142000 },
      { date: "2026-11-18", type: "OpEx", cat: "Stationery", desc: "Classroom Stationery Restock", amount: 28000 },
      { date: "2026-11-22", type: "OpEx", cat: "Maintenance & Repairs", desc: "Washroom Plumbing Repairs", amount: 15000 },
      { date: "2026-12-01", type: "OpEx", cat: "Internet", desc: "Fibre Internet — December", amount: 8000 },
      { date: "2026-12-03", type: "OpEx", cat: "Kitchen & Supplies", desc: "Kitchen Supplies — December", amount: 14000 },
      { date: "2026-12-04", type: "OpEx", cat: "Electricity", desc: "K-Electric Monthly Bill", amount: 145000 },
      { date: "2026-12-05", type: "OpEx", cat: "Events", desc: "Sports Week Banners & Kits", amount: 35000 },
      { date: "2026-12-07", type: "OpEx", cat: "Maintenance & Repairs", desc: "Generator Service & Filters", amount: 18000 },
    ],
    ptms: [["2026-10-24", "Term-start orientation for families", "All classes", "Completed"], ["2026-11-21", "Progress check — Class One-D", "Class One-D", "Completed"], ["2026-12-19", "Term 2 progress meetings", "All classes", "Upcoming"]],
  },
  "cmp-2": {
    code: "CLF", area: "Block 5, Clifton, Karachi", email: "clifton@beacons.edu", phone: "+92 21 3587 2200", opened: "2018",
    sections: 11, att: { present: 291, marked: 302, secUn: 1, weeks: [92.4, 91.0, 92.8, 90.6, 91.5, 91.8] },
    novFees: [492000, 462000],
    results: [["English", 79], ["Mathematics", 72], ["Science", 81], ["Urdu", 70]],
    tests: [["2026-11-19", "Class One-C", "English", "Quiz", 76, 94, 55], ["2026-11-26", "Prep-C", "Mathematics", "Quiz", 71, 92, 48], ["2026-12-02", "Class One-C", "Science", "Unit Test", 78, 95, 57]],
    upcoming: 2,
    expenses: [
      { date: "2026-11-04", type: "OpEx", cat: "Electricity", desc: "K-Electric bill — October", amount: 118000 },
      { date: "2026-11-22", type: "CapEx", cat: "Computers & IT", desc: "Computer lab upgrade (12 PCs)", amount: 380000 },
      { date: "2026-12-02", type: "OpEx", cat: "Water", desc: "Water tanker and bottled water — December", amount: 14000 },
      { date: "2026-12-03", type: "OpEx", cat: "Maintenance & Repairs", desc: "Classroom fan repairs", amount: 22000 },
    ],
    ptms: [["2026-10-31", "Term-start orientation for families", "All classes", "Completed"], ["2026-11-28", "Science lab follow-up — Grade 6-B", "Grade 6-B", "Completed"], ["2026-12-19", "Term 2 progress meetings", "All classes", "Upcoming"]],
  },
  "cmp-3": {
    code: "PEC", area: "Block 2, PECHS, Karachi", email: "pechs@beacons.edu", phone: "+92 21 3455 9100", opened: "2021",
    sections: 10, att: { present: 268, marked: 281, secUn: 1, weeks: [93.9, 92.7, 93.5, 94.1, 92.8, 93.2] },
    novFees: [442500, 424500],
    results: [["English", 80], ["Mathematics", 75], ["Science", 77], ["Urdu", 78]],
    tests: [["2026-11-18", "Class One-P", "Urdu", "Quiz", 77, 93, 58], ["2026-11-25", "Prep-P", "Mathematics", "Unit Test", 74, 90, 51], ["2026-12-01", "Class One-P", "English", "Quiz", 82, 98, 63]],
    upcoming: 2,
    expenses: [
      { date: "2026-11-06", type: "OpEx", cat: "Electricity", desc: "K-Electric bill — October", amount: 104000 },
      { date: "2026-11-20", type: "CapEx", cat: "Lab Equipment", desc: "Science lab microscopes (10)", amount: 95000 },
      { date: "2026-12-02", type: "OpEx", cat: "Stationery", desc: "Stationery restock — December", amount: 19000 },
      { date: "2026-12-04", type: "OpEx", cat: "Transport Fuel", desc: "School van fuel — December", amount: 38000 },
    ],
    ptms: [["2026-10-30", "Term-start orientation for families", "All classes", "Completed"], ["2026-11-27", "Weekend revision review", "All classes", "Completed"], ["2026-12-19", "Term 2 progress meetings", "All classes", "Upcoming"]],
  },
};

/** Fallback seed for a campus with no records yet (design cv() `!m` branch). */
const derivedCode = (name: string, i: number) => {
  const tail = (name.split(/—|-/).pop() || "").trim().replace(/[^A-Za-z0-9]/g, "");
  return (tail.slice(0, 3) || `C${i + 1}`).toUpperCase();
};

/** Exam results of one campus from its exam_marks rows (live mode). */
export interface CampusResults {
  /** Subject averages (%) of the latest term with marks. */
  subjects: Array<{ subject: string; avg: number }>;
  /** Every term with marks: average % and pass % (entries at or above the pass mark) over its entries. */
  terms: Array<{ term: string; avg: number; passPct: number; entries: number; /** Mean of the subject averages, as the campus results card shows it. */ score: number }>;
  latestTerm: string | null;
}

const TERM_ORDER = ["First Term", "Mid-Term", "Final Term"];

export function summarizeMarks(marks: Array<{ term: string; subject: string; obtained_marks: number; total_marks: number }>): CampusResults {
  const rows = marks.filter((m) => m.total_marks > 0).map((m) => ({ term: m.term, subject: m.subject, pct: (m.obtained_marks / m.total_marks) * 100 }));
  const terms = TERM_ORDER.filter((t) => rows.some((r) => r.term === t)).map((term) => {
    const r = rows.filter((x) => x.term === term);
    return { term, avg: Math.round(avgOf(r.map((x) => x.pct))), passPct: pctOf(r.filter((x) => x.pct >= passPct()).length, r.length), entries: r.length,
      score: Math.round(avgOf([...new Set(r.map((x) => x.subject))].map((s) => Math.round(avgOf(r.filter((x) => x.subject === s).map((x) => x.pct)))))) };
  });
  const latestTerm = terms.length ? terms[terms.length - 1]!.term : null;
  const subjects = Array.from(new Set(rows.filter((r) => r.term === latestTerm).map((r) => r.subject))).map((subject) => ({
    subject,
    avg: Math.round(avgOf(rows.filter((r) => r.term === latestTerm && r.subject === subject).map((r) => r.pct))),
  }));
  return { subjects, terms, latestTerm };
}

export interface CampusView {
  empty?: boolean;
  /** Live mode: per-term average and pass rate behind `results`. */
  resultTerms?: CampusResults["terms"];
  latestTerm?: string | null;
  students: number;
  sections: number;
  staff: number;
  teachers: number;
  att: { present: number; marked: number; secUn: number; /** Students without a mark today (live: students minus marked). */ unmarked: number; term: number | null; weeks: Array<{ w: string; pct: number | null; marked?: number; present?: number }> };
  fees: { months: Array<{ m: string; billed: number; collected: number }>; billed: number; collected: number; overdue: number };
  results: Array<{ subject: string; avg: number }>;
  tests: Array<{ date: string; cls: string; subject: string; kind: string; avg: number; hi: number; lo: number }>;
  upcoming: number;
  expenses: CampusExpenseRow[];
  ptms: Array<{ date: string; title: string; cls: string; status: string }>;
  complaints: Array<{ id: string; subject: string; source: string; type: string; status: string; date: string; replied: boolean }>;
}

/** Design wkStart(): Monday of the week containing iso. */
export function wkStart(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return addDays(iso, -dow);
}
/** Design CW(): the last 6 week starts ending with the current week. */
export const CW = (today: string) => Array.from({ length: 6 }, (_, i) => wkStart(addDays(today, -7 * (5 - i))));

export interface BuildCampusInput {
  campus: { id: string; name: string; city?: string; headName: string; studentsCount: number; features: Partial<Record<string, boolean>> };
  index: number;
  stats?: CampusFinanceSummary;
  staff: ExecutiveStaffMember[];
  override?: Partial<GpCampus>;
}

export function buildGpCampus({ campus, index, staff, override }: BuildCampusInput): GpCampus {
  const seed = seedFor(campus.id);
  const admin = staff.find((s) => s.campus_id === campus.id && s.role === "School Admin");
  return {
    id: campus.id,
    code: seed?.code ?? derivedCode(campus.name, index),
    name: campus.name,
    // DB city wins so Campus Information edits survive a reload; the design seed is the fallback.
    area: campus.city || seed?.area || "",
    head: admin?.name ?? campus.headName ?? "To be assigned",
    email: seed?.email ?? "",
    phone: seed?.phone ?? "",
    status: "Active",
    opened: seed?.opened ?? "",
    features: campus.features,
    ...override,
  };
}

/** Design cv(c) applied to app data. */
export function campusView(
  c: GpCampus,
  today: string,
  stats: CampusFinanceSummary | undefined,
  staff: ExecutiveStaffMember[],
  issues: ExecutiveIssue[],
  addedExpenses: Array<CampusExpenseRow & { campus_id: string }>,
  liveResults?: CampusResults
): CampusView {
  const ppl = staff.filter((s) => s.campus_id === c.id);
  const teachers = ppl.filter((p) => p.role === "Teacher").length;
  const complaints = issues
    .filter((i) => i.campus_id === c.id)
    .map((i) => ({ id: i.id, subject: i.subject, source: i.reporterRole, type: i.type, status: i.status, date: i.date, replied: !!i.response }));
  const extra = addedExpenses.filter((x) => x.campus_id === c.id).map(({ campus_id: _cid, ...x }) => x);
  const m = seedFor(c.id);
  if (!m || !stats) {
    return {
      empty: true, students: stats?.studentsCount ?? 0, sections: stats?.classesCount ?? 0, staff: ppl.length, teachers,
      att: { present: stats?.todayPresent ?? 0, marked: stats?.todayMarked ?? 0, secUn: 0, unmarked: Math.max(0, (stats?.studentsCount ?? 0) - (stats?.todayMarked ?? 0)), term: stats?.attendanceMarked === 0 ? null : (stats?.attendancePct ?? null), weeks: stats?.weeks ?? [] },
      fees: { months: (stats?.months ?? []).filter((x) => x.billed || x.collected), billed: stats?.billedPKR ?? 0, collected: stats?.collectedPKR ?? 0, overdue: 0 },
      results: liveResults?.subjects ?? [], resultTerms: liveResults?.terms, latestTerm: liveResults?.latestTerm, tests: [], upcoming: 0, expenses: extra, ptms: [], complaints,
    };
  }
  const W = CW(today);
  const perStudent = stats.studentsCount ? stats.billedPKR / stats.studentsCount : 0;
  return {
    students: stats.studentsCount,
    sections: m.sections,
    staff: ppl.length,
    teachers,
    att: { ...m.att, unmarked: m.att.secUn, term: stats.attendancePct, weeks: m.att.weeks.map((v, i) => ({ w: W[i], pct: v })) },
    fees: {
      months: [
        { m: "2026-11", billed: m.novFees[0], collected: m.novFees[1] },
        { m: "2026-12", billed: stats.billedPKR, collected: stats.collectedPKR },
      ],
      billed: stats.billedPKR,
      collected: stats.collectedPKR,
      // Overdue students derived from the app's overdue PKR and the average monthly fee per student.
      overdue: perStudent ? Math.round(stats.overduePKR / perStudent) : 0,
    },
    results: m.results.map(([subject, avg]) => ({ subject, avg })),
    tests: m.tests.map(([date, cls, subject, kind, avg, hi, lo]) => ({ date, cls, subject, kind, avg, hi, lo })),
    upcoming: m.upcoming,
    expenses: [...extra, ...m.expenses],
    ptms: m.ptms.map(([date, title, cls, status]) => ({ date, title, cls, status })),
    complaints,
  };
}

/** a of b as a 0-100 percentage (never above 100, 0 when b is 0); dp = decimal places. */
export const pctOf = (a: number, b: number, dp = 0) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100 * 10 ** dp) / 10 ** dp)) : 0);
export const avgOf = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export const cvRate = (v: CampusView) => (v.fees.billed ? Math.max(0, Math.min(100, Math.round((v.fees.collected / v.fees.billed) * 100))) : 0);
/** Line under an "Open" figure: an issue can be replied to and still be Open. */
export const openNote = (list: Array<{ status: string; replied: boolean }>) => {
  const open = list.filter((x) => x.status === "Open");
  const waiting = open.filter((x) => !x.replied).length;
  if (!open.length || waiting === open.length) return "Awaiting a first response";
  return waiting ? `${waiting} awaiting a first response` : "Replied, not yet resolved";
};
export const cvOpen = (v: CampusView) => v.complaints.filter((x) => x.status !== "Resolved").length;
export const cvToday = (v: CampusView) => (v.att.marked ? Math.max(0, Math.min(100, Math.round((v.att.present / v.att.marked) * 1000) / 10)) : null);
export const cvSpend = (v: CampusView, t: "OpEx" | "CapEx") => v.expenses.filter((x) => x.type === t).reduce((a, x) => a + x.amount, 0);
export const gpGrade = (p: number) => (p >= 90 ? "A+" : p >= 80 ? "A" : p >= 70 ? "B" : p >= 60 ? "C" : p >= passPct() ? "D" : "E");
export const CTONE = ["t-blue", "t-amber", "t-navy", "t-green", "t-red"];

/** Design composite performance score (gp-overview perfList / gp-campus enriched). */
export function campusScore(v: CampusView) {
  // A live campus is scored only on what it has recorded; the demo keeps the design's 80% placeholders.
  const live = isSupabaseConfigured();
  const hasAtt = !live || v.att.term != null, hasFee = !live || v.fees.billed > 0;
  const att = v.att.term != null ? v.att.term : live ? 0 : 80;
  const fee = v.fees.billed ? cvRate(v) : live ? 0 : 80;
  // No marks yet: the academic share is left out instead of being invented.
  const acad = v.results.length ? Math.round(avgOf(v.results.map((r) => r.avg))) : null;
  const open = cvOpen(v);
  const parts: Array<[number, number]> = [];
  if (hasAtt) parts.push([att, 0.35]);
  if (hasFee) parts.push([fee, 0.35]);
  if (acad !== null) parts.push([acad, 0.3]);
  const weight = parts.reduce((a, [, w]) => a + w, 0);
  if (!weight) return { att, fee, acad, open, hasAtt, hasFee, noData: true, score: 0, standing: "none", standingLbl: "No data yet", standingCls: "", barColor: "var(--fill)" };
  const base = parts.reduce((a, [x, w]) => a + x * w, 0) / weight;
  const score = Math.max(0, Math.min(100, Math.round(base - open * 2)));
  const standing = score >= 82 ? "well" : score >= 70 ? "steady" : "attention";
  const standingLbl = score >= 82 ? "Performing Well" : score >= 70 ? "Steady" : "Needs Attention";
  const standingCls = score >= 82 ? "st-Active" : score >= 70 ? "st-Grace" : "st-Locked";
  const barColor = score >= 82 ? "var(--emerald)" : score >= 70 ? "var(--amber)" : "var(--rose)";
  return { att, fee, acad, open, hasAtt, hasFee, noData: false, score, standing, standingLbl, standingCls, barColor };
}

/** Hover tooltip markup explaining how a campus's 0–100 performance score is calculated. */
export function campusScoreTip(campusName: string, s: ReturnType<typeof campusScore>): string {
  if (s.noData) return tipHTML(`${campusName} · No data yet`, [["", "Score", "Appears once attendance or fees are recorded"]]);
  const total = (s.hasAtt ? 0.35 : 0) + (s.hasFee ? 0.35 : 0) + (s.acad === null ? 0 : 0.3);
  const w = 0.35 / total, aw = 0.3 / total;
  const pct = Math.round(w * 100);
  const attPts = Math.round(s.att * w * 10) / 10;
  const feePts = Math.round(s.fee * w * 10) / 10;
  const penPts = s.open * 2;
  return tipHTML(`${campusName} · Score ${s.score}/100`, [
    ["var(--blue)", s.hasAtt ? `Attendance (${pct}%)` : "Attendance", s.hasAtt ? `${s.att}% (+${attPts})` : "Not recorded yet"],
    ["var(--emerald)", s.hasFee ? `Fee Collection (${pct}%)` : "Fee Collection", s.hasFee ? `${s.fee}% (+${feePts})` : "No fees billed"],
    ["var(--navy)", s.acad === null ? "Academic Avg" : `Academic Avg (${Math.round(aw * 100)}%)`, s.acad === null ? "No results yet" : `${s.acad}% (+${Math.round(s.acad * aw * 10) / 10})`],
    ["var(--rose)", "Open Issues (−2 ea)", s.open ? `${s.open} (−${penPts})` : "0 (0)"],
    ["", "Standing", `${s.standingLbl} (82+ Well · 70+ Steady)`],
  ]);
}

/** Design OPEX_CATS / CAPEX_CATS. */
export const OPEX_CATS = ["Electricity", "Internet", "Kitchen & Supplies", "Water", "Stationery", "Maintenance & Repairs", "Transport Fuel"];
export const CAPEX_CATS = ["Furniture", "Computers & IT", "Lab Equipment", "Sports Equipment", "Vehicles", "Building Improvements"];
