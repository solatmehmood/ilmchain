import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { FeatureKey, Role } from "@/lib/types/domain";

// Icon names follow the design-preview sidebar glyph set (design-preview/*-locked.html NAV[role].icon).
export type NavIconName =
  | "home"
  | "trend"
  | "chart"
  | "grid"
  | "box"
  | "toggle"
  | "sliders"
  | "trash"
  | "receipt"
  | "help"
  | "settings"
  | "building"
  | "users"
  | "wallet"
  | "alert"
  | "mail"
  | "message"
  | "link"
  | "video"
  | "clip"
  | "calendar"
  | "file"
  | "briefcase"
  | "inbox"
  | "check"
  | "book"
  | "award"
  | "card"
  | "graduation";

export type NavBadgeTone = "neutral" | "red" | "amber";

export interface NavBadge {
  text: string;
  tone: NavBadgeTone;
}

export interface NavItem {
  id: string;
  label: string;
  shortLabel: string;
  href: string;
  icon: NavIconName;
  featureKey?: FeatureKey;
  /** Sidebar section heading (design-preview .nav-grp). */
  group?: string;
  /** Optional sidebar count pill (design-preview .nav-count). */
  badge?: NavBadge;
}

// Labels, order, icons and groups mirror design-preview/*-locked.html.
// Pages that exist only in the web app (Account Settings, Admin Attendance,
// Teacher My Students, Parent Attendance, Executive Complaints) are kept and
// placed next to their closest design neighbour.
export const ROLE_NAV_ITEMS: Record<Role, NavItem[]> = {
  superadmin: [
    { id: "sa-overview", label: "Overview", shortLabel: "Overview", href: "/super-admin", icon: "home", group: "Super Admin" },
    { id: "sa-revenue", label: "Revenue And Growth", shortLabel: "Revenue", href: "/super-admin/revenue", icon: "chart", group: "Super Admin" },
    { id: "sa-schools", label: "Schools And Billing", shortLabel: "Schools", href: "/super-admin/schools", icon: "grid", group: "Super Admin" },
    { id: "sa-features", label: "Feature Toggles", shortLabel: "Features", href: "/super-admin/features", icon: "toggle", group: "Super Admin" },
    { id: "sa-payments", label: "Payment History", shortLabel: "Payments", href: "/super-admin/payments", icon: "receipt", group: "Super Admin" },
    { id: "sa-billing", label: "Billing And Lockout Rules", shortLabel: "Lockout", href: "/super-admin/billing", icon: "sliders", group: "Super Admin" },
    { id: "sa-deleted", label: "Deleted Schools", shortLabel: "Deleted", href: "/super-admin/deleted", icon: "trash", group: "Super Admin" },
    { id: "sa-guides", label: "How To Use", shortLabel: "Guides", href: "/super-admin/guides", icon: "help", group: "Super Admin" },
    { id: "sa-settings", label: "Account Settings", shortLabel: "Settings", href: "/super-admin/settings", icon: "settings", group: "Super Admin" },
  ],
  group: [
    { id: "gp-overview", label: "Overview", shortLabel: "Overview", href: "/owner", icon: "home", group: "School Owner" },
    { id: "gp-campus", label: "Campus Selector", shortLabel: "Campuses", href: "/owner/campuses", icon: "building", featureKey: "campuses", group: "School Owner" },
    { id: "gp-students", label: "Students", shortLabel: "Students", href: "/owner/students", icon: "book", featureKey: "students", group: "School Owner" },
    { id: "gp-results", label: "Results", shortLabel: "Results", href: "/owner/results", icon: "chart", featureKey: "campuses", group: "School Owner" },
    { id: "gp-staff", label: "Staff Directory", shortLabel: "Staff", href: "/owner/staff", icon: "users", group: "School Owner" },
    { id: "gp-finance", label: "Fees And Expenses", shortLabel: "Finance", href: "/owner/finance", icon: "wallet", featureKey: "fees", group: "School Owner" },
    { id: "gp-ops", label: isSupabaseConfigured() ? "Attendance" : "Attendance And Issues", shortLabel: isSupabaseConfigured() ? "Attendance" : "Issues", href: "/owner/ops", icon: isSupabaseConfigured() ? "check" : "alert", featureKey: "attendance", group: "School Owner" },
    { id: "gp-complaints", label: "Complaints And Feedback", shortLabel: "Feedback", href: "/owner/complaints", icon: "message", featureKey: "complaints", group: "School Owner" },
    { id: "gp-alumni", label: "Alumni", shortLabel: "Alumni", href: "/owner/alumni", icon: "award", featureKey: "campuses", group: "School Owner" },
    { id: "gp-notices", label: "Announcements", shortLabel: "Notices", href: "/owner/notices", icon: "mail", featureKey: "ptm", group: "School Owner" },
    { id: "gp-guides", label: "How To Use", shortLabel: "Guides", href: "/owner/guides", icon: "help", featureKey: "guides", group: "School Owner" },
    { id: "gp-settings", label: "Account Settings", shortLabel: "Settings", href: "/owner/settings", icon: "settings", group: "School Owner" },
  ],
  admin: [
    { id: "ad-overview", label: "Overview And Session", shortLabel: "Overview", href: "/admin", icon: "home", group: "School" },
    { id: "ad-setup", label: "School Setup", shortLabel: "Setup", href: "/admin/setup", icon: "building", group: "School" },
    { id: "ad-staff", label: "Staff", shortLabel: "Staff", href: "/admin/staff", icon: "briefcase", group: "School" },
    { id: "ad-students", label: "Students And Admissions", shortLabel: "Students", href: "/admin/students", icon: "users", featureKey: "students", group: "School" },
    { id: "ad-promotion", label: "Promotion", shortLabel: "Promotion", href: "/admin/promotion", icon: "trend", featureKey: "students", group: "School" },
    { id: "ad-alumni", label: "Alumni", shortLabel: "Alumni", href: "/admin/alumni", icon: "award", featureKey: "students", group: "School" },
    { id: "ad-siblings", label: "Sibling Links", shortLabel: "Siblings", href: "/admin/siblings", icon: "link", featureKey: "siblings", group: "School" },
    { id: "ad-attendance", label: "Attendance", shortLabel: "Attendance", href: "/admin/attendance", icon: "check", featureKey: "attendance", group: "School" },
    { id: "ad-timetable", label: "Timetable", shortLabel: "Timetable", href: "/admin/timetable", icon: "calendar", featureKey: "timetable", group: "Academics" },
    { id: "ad-syllabus", label: "Syllabus", shortLabel: "Syllabus", href: "/admin/syllabus", icon: "book", featureKey: "syllabus", group: "Academics" },
    { id: "ad-online", label: "Online Classes", shortLabel: "Online", href: "/admin/online", icon: "video", featureKey: "online", group: "Academics", badge: { text: "2 live", tone: "red" } },
    { id: "ad-tests", label: "Tests And Exams", shortLabel: "Tests", href: "/admin/test-schedule", icon: "clip", featureKey: "testsched", group: "Academics" },
    { id: "ad-test-reports", label: "Test Reports", shortLabel: "Reports", href: "/admin/test-reports", icon: "chart", featureKey: "testreports", group: "Academics" },
    { id: "ad-exams", label: "Results", shortLabel: "Results", href: "/admin/exams", icon: "award", featureKey: "exams", group: "Academics" },
    { id: "ad-ptm", label: "Parent Meetings (PTM)", shortLabel: "PTM", href: "/admin/ptm", icon: "calendar", featureKey: "ptm", group: "Academics" },
    { id: "ad-reports", label: "School Reports", shortLabel: "Ops", href: "/admin/reports", icon: "file", group: "Operations" },
    { id: "ad-expenses", label: "Expenses And Assets", shortLabel: "Expenses", href: "/admin/expenses", icon: "briefcase", featureKey: "expenses", group: "Operations" },
    { id: "ad-complaints", label: "Complaints And Feedback", shortLabel: "Issues", href: "/admin/complaints", icon: "inbox", featureKey: "complaints", group: "Operations", badge: { text: "1", tone: "red" } },
    { id: "ad-guides", label: "How To Use", shortLabel: "Guides", href: "/admin/guides", icon: "help", featureKey: "guides", group: "Help" },
    { id: "ad-settings", label: "Account Settings", shortLabel: "Settings", href: "/admin/settings", icon: "settings", group: "Help" },
  ],
  accountant: [
    { id: "ac-overview", label: "Overview", shortLabel: "Overview", href: "/accountant", icon: "home", group: "Accountant" },
    { id: "ac-class-fees", label: "Class Fees", shortLabel: "Class Fees", href: "/accountant/class-fees", icon: "grid", featureKey: "fees", group: "Accountant" },
    { id: "ac-challans", label: "Fees And Challans", shortLabel: "Challans", href: "/accountant/challans", icon: "file", featureKey: "fees", group: "Accountant" },
    { id: "ac-collections", label: "Collections And Receipts", shortLabel: "Collected", href: "/accountant/collections", icon: "card", featureKey: "fees", group: "Accountant" },
    { id: "ac-defaulters", label: "Defaulters List", shortLabel: "Defaulters", href: "/accountant/defaulters", icon: "alert", featureKey: "fees", group: "Accountant", badge: { text: "3", tone: "red" } },
    { id: "ac-payroll", label: "Staff Payroll", shortLabel: "Payroll", href: "/accountant/payroll", icon: "briefcase", featureKey: "fees", group: "Accountant" },
    { id: "ac-guides", label: "How To Use", shortLabel: "Guides", href: "/accountant/guides", icon: "help", featureKey: "guides", group: "Accountant" },
    { id: "ac-settings", label: "Account Settings", shortLabel: "Settings", href: "/accountant/settings", icon: "settings", group: "Accountant" },
  ],
  teacher: [
    { id: "t-overview", label: "Overview", shortLabel: "Overview", href: "/teacher", icon: "home", group: "Teacher" },
    { id: "t-attendance", label: "Daily Attendance", shortLabel: "Attendance", href: "/teacher/attendance", icon: "check", featureKey: "attendance", group: "Teacher", badge: { text: "Due", tone: "amber" } },
    { id: "t-diary", label: "Daily Diary And Notices", shortLabel: "Diary", href: "/teacher/diary", icon: "book", featureKey: "diary", group: "Teacher" },
    { id: "t-timetable", label: "Timetable", shortLabel: "Timetable", href: "/teacher/timetable", icon: "calendar", featureKey: "timetable", group: "Teacher" },
    { id: "t-syllabus", label: "Syllabus", shortLabel: "Syllabus", href: "/teacher/syllabus", icon: "book", featureKey: "syllabus", group: "Teacher" },
    { id: "t-online", label: "Online Classes", shortLabel: "Online", href: "/teacher/online", icon: "video", featureKey: "online", group: "Teacher" },
    { id: "t-tests", label: "Tests And Exams", shortLabel: "Tests", href: "/teacher/tests", icon: "clip", featureKey: "testsched", group: "Teacher" },
    { id: "t-exams", label: "Exam Marks", shortLabel: "Exams", href: "/teacher/exams", icon: "award", featureKey: "exams", group: "Teacher" },
    { id: "t-promotion", label: "Promotion", shortLabel: "Promotion", href: "/teacher/promotion", icon: "trend", featureKey: "students", group: "Teacher" },
    { id: "t-students", label: "My Students", shortLabel: "Students", href: "/teacher/students", icon: "graduation", featureKey: "students", group: "Teacher" },
    { id: "t-feedback", label: "Feedback", shortLabel: "Feedback", href: "/teacher/feedback", icon: "message", featureKey: "complaints", group: "Teacher" },
    { id: "t-ptm", label: "Parent Meetings", shortLabel: "Meetings", href: "/teacher/ptm", icon: "calendar", featureKey: "ptm", group: "Teacher" },
    { id: "t-guides", label: "How To Use", shortLabel: "Guides", href: "/teacher/guides", icon: "help", featureKey: "guides", group: "Teacher" },
    { id: "t-settings", label: "Account Settings", shortLabel: "Settings", href: "/teacher/settings", icon: "settings", group: "Teacher" },
  ],
  parent: [
    // Design NAV.parent (parent-locked.html): same order; p-settings is the profile-menu route (not a design NAV item).
    { id: "p-overview", label: "Overview", shortLabel: "Overview", href: "/parent", icon: "home", group: "Parent / Student" },
    { id: "p-fees", label: "Fees And Payments", shortLabel: "Fees", href: "/parent/fees", icon: "card", featureKey: "fees", group: "Parent / Student" },
    { id: "p-diary", label: "Homework And Notices", shortLabel: "Diary", href: "/parent/diary", icon: "book", featureKey: "diary", group: "Parent / Student" },
    { id: "p-timetable", label: "Timetable", shortLabel: "Timetable", href: "/parent/timetable", icon: "calendar", featureKey: "timetable", group: "Parent / Student" },
    { id: "p-syllabus", label: "Syllabus", shortLabel: "Syllabus", href: "/parent/syllabus", icon: "book", featureKey: "syllabus", group: "Parent / Student" },
    { id: "p-online", label: "Online Classes", shortLabel: "Online", href: "/parent/online", icon: "video", featureKey: "online", group: "Parent / Student" },
    { id: "p-tests", label: "Tests And Exams", shortLabel: "Tests", href: "/parent/tests", icon: "clip", featureKey: "testsched", group: "Parent / Student" },
    { id: "p-report", label: "Report Card", shortLabel: "Report", href: "/parent/report-card", icon: "award", featureKey: "exams", group: "Parent / Student" },
    { id: "p-remarks", label: "Teacher Feedback", shortLabel: "Teacher", href: "/parent/remarks", icon: "message", featureKey: "complaints", group: "Parent / Student" },
    { id: "p-complaints", label: "Complaints And Feedback", shortLabel: "Feedback", href: "/parent/complaints", icon: "message", featureKey: "complaints", group: "Parent / Student" },
    { id: "p-ptm", label: "Parent Meetings", shortLabel: "Meetings", href: "/parent/ptm", icon: "calendar", featureKey: "ptm", group: "Parent / Student" },
    { id: "p-guides", label: "How To Use", shortLabel: "Guides", href: "/parent/guides", icon: "help", featureKey: "guides", group: "Parent / Student" },
    { id: "p-settings", label: "Account Settings", shortLabel: "Settings", href: "/parent/settings", icon: "settings", group: "Parent / Student" },
  ],
};

export const MOBILE_BOTTOM_NAV_IDS: Record<Role, [string, string, string]> = {
  superadmin: ["sa-overview", "sa-revenue", "sa-schools"],
  group: ["gp-overview", "gp-campus", "gp-finance"],
  admin: ["ad-overview", "ad-students", "ad-attendance"],
  accountant: ["ac-overview", "ac-challans", "ac-collections"],
  teacher: ["t-overview", "t-attendance", "t-diary"],
  parent: ["p-overview", "p-fees", "p-diary"],
};

export type TickerIcon = "award" | "users" | "book" | "sun" | "bell";

export interface TickerEvent {
  date: string;
  title: string;
  who: string;
  icon: TickerIcon;
}

// School calendar strip shown under the topbar for school roles (design-preview .ticker).
export const SCHOOL_TICKER_EVENTS: TickerEvent[] = [
  { date: "Tue 08 Dec", title: "Science practical examinations", who: "Class One", icon: "award" },
  { date: "Wed 09 Dec", title: "Computer Science practicals", who: "Class One", icon: "award" },
  { date: "Sat 12 Dec", title: "Parent–Teacher Meeting", who: "All grades · 9:00 am – 12:30 pm", icon: "users" },
  { date: "Fri 18 Dec", title: "Last day before winter break", who: "Early dismissal at 12:00 pm", icon: "book" },
  { date: "Mon 21 Dec", title: "Winter break (until 01 Jan)", who: "School closed", icon: "sun" },
  { date: "Notice", title: "Winter uniform from 07 December", who: "all classes", icon: "bell" },
  { date: "Notice", title: "Parent–Teacher Meeting · Saturday 12 December", who: "all classes", icon: "bell" },
];
