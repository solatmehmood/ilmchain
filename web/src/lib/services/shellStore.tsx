"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BACKGROUND_PRESETS,
  type NotificationItem,
  type Role,
} from "@/lib/types/domain";
import { MOCK_NOTIFICATIONS } from "@/lib/services/mockData";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";
import {
  apiCreateGuide,
  apiDeleteGuide,
  apiFetchGuides,
  apiSeedGuides,
  apiUpdateGuide,
} from "@/lib/services/guidesApi";

export interface VideoGuide {
  id: string;
  role: Role;
  title: string;
  summary: string;
  duration: string;
  category: string;
  /** Navigation item id this guide explains (design-preview guide "module"). */
  module?: string;
  /** Key steps — shown as chapters in the player. */
  steps?: string[];
  /** Pinned as the role's "Start here" guide. */
  featured?: boolean;
  videoUrl?: string;
  /** Supabase mode: object path of an uploaded video; the API turns it into a short-lived videoUrl. */
  videoPath?: string;
  fileName?: string;
  updatedAt: string;
}

const DEFAULT_VIDEO_GUIDES: VideoGuide[] = [
  {
    id: "vg-101",
    role: "superadmin",
    module: "sa-schools",
    category: "sa-schools",
    title: "Add a school and set its price",
    summary: "Create a school, set what it pays and its admin login.",
    duration: "03:20",
    steps: ["Open Overview & Subscriptions", "Click + Add School", "Fill school, city and admin email", "Enter the amount, Monthly or Yearly, and save"],
    featured: true,
    updatedAt: "21 Nov 2026",
  },
  {
    id: "vg-102",
    role: "superadmin",
    module: "sa-billing",
    category: "sa-billing",
    title: "Payments, billing emails and lockout",
    summary: "Record a payment, set up billing emails and see when a school is signed out.",
    duration: "04:05",
    steps: ["Open Billing And Lockout Rules and set up the emails", "A school is signed out after 5 full days unpaid", "Record the money with Mark Paid on Schools And Billing", "Check it on Payment History"],
    updatedAt: "22 Nov 2026",
  },
  {
    id: "vg-103",
    role: "superadmin",
    module: "sa-features",
    category: "sa-features",
    title: "Turn modules on or off per school",
    summary: "Enable only the modules a school pays for; changes apply instantly to every role.",
    duration: "02:40",
    steps: ["Pick a school on the left", "Switch modules on or off", "Use Enable all / Disable all", "Undo from the notification"],
    updatedAt: "23 Nov 2026",
  },
  {
    id: "vg-104",
    role: "superadmin",
    module: "sa-deleted",
    category: "sa-deleted",
    title: "Restore a deleted school",
    summary: "Deleted schools are kept for 30 days and can be restored with all their data.",
    duration: "01:50",
    steps: ["Open Deleted Schools", "Check days left", "Click Restore"],
    updatedAt: "24 Nov 2026",
  },
  {
    id: "vg-151",
    role: "group",
    module: "gp-overview",
    category: "gp-overview",
    title: "Read the All Campuses dashboard",
    summary: "Compare every campus at a glance — attendance, fees, spending and open issues.",
    duration: "02:30",
    steps: ["Open All Campuses", "Scan the campus cards", "Switch the comparison between Academics, Finance and Operations", "Export the campus summary"],
    featured: true,
    updatedAt: "17 Nov 2026",
  },
  {
    id: "vg-152",
    role: "group",
    module: "gp-campus",
    category: "gp-campus",
    title: "Inspect one campus in depth",
    summary: "Use the Campus Selector to see results, attendance, fees, expenses, test reports, PTMs and complaints for any campus.",
    duration: "03:05",
    steps: ["Open Campus Selector", "Pick a campus", "Move between the tabs", "Open the Campus Admin panel for the demo campus"],
    updatedAt: "18 Nov 2026",
  },
  {
    id: "vg-153",
    role: "group",
    module: "gp-campus",
    category: "gp-campus",
    title: "Spot campuses that need attention",
    summary: "Use notifications and the comparison table to find low attendance, overdue fees and open complaints.",
    duration: "01:55",
    steps: ["Open the bell menu", "Jump to the flagged campus", "Review the tab it opens", "Follow up with the campus principal"],
    updatedAt: "19 Nov 2026",
  },
  {
    id: "vg-201",
    role: "admin",
    module: "ad-students",
    category: "ad-students",
    title: "Add a new student",
    summary: "Add a student with class, guardian and discount — the right fees follow automatically.",
    duration: "03:45",
    steps: ["Open Students & Admissions", "Click + Add Student", "Fill student and guardian details", "Choose class and discount, then save"],
    featured: true,
    updatedAt: "13 Nov 2026",
  },
  {
    id: "vg-202",
    role: "admin",
    module: "ad-siblings",
    category: "ad-siblings",
    title: "Link siblings to one parent login",
    summary: "Put brothers and sisters under one parent account and apply the sibling discount.",
    duration: "02:55",
    steps: ["Open Sibling Links", "Review suggested links", "Pick the children and the parent account", "Save — the family shares one login"],
    updatedAt: "14 Nov 2026",
  },
  {
    id: "vg-203",
    role: "admin",
    module: "ad-expenses",
    category: "ad-expenses",
    title: "Record expenses: OpEx vs CapEx",
    summary: "Log running costs (OpEx) separately from furniture and computers (CapEx) with asset tags.",
    duration: "03:30",
    steps: ["Click Record Expense / Asset", "Choose Operating expense or Asset purchase", "Add vendor, amount and invoice", "Filter by month to review spending"],
    updatedAt: "15 Nov 2026",
  },
  {
    id: "vg-206",
    role: "admin",
    module: "ad-online",
    category: "ad-online",
    title: "Monitor online classes",
    summary: "See live Zoom / Meet classes, remind late hosts and check auto-attendance.",
    duration: "02:10",
    steps: ["Open Online Classes", "Check live cards for host status", "Open a class to see the join log", "Schedule a new online class"],
    updatedAt: "18 Nov 2026",
  },
  {
    id: "vg-208",
    role: "admin",
    module: "ad-ptm",
    category: "ad-ptm",
    title: "Schedule a parent-teacher meeting",
    summary: "Book a PTM for a class, a student or siblings and record the outcome.",
    duration: "02:15",
    steps: ["Click + Schedule PTM", "Pick date, time and class", "Add students (siblings are included)", "Mark it Completed afterwards"],
    updatedAt: "20 Nov 2026",
  },
  {
    id: "vg-301",
    role: "accountant",
    module: "ac-challans",
    category: "ac-challans",
    title: "Set fee structures and discounts",
    summary: "Monthly fees per class plus sibling, merit and staff discounts and the late fine.",
    duration: "03:10",
    steps: ["Open Fees & Challans", "Edit a class fee", "Edit discounts & fines", "Check the monthly total"],
    featured: true,
    updatedAt: "23 Nov 2026",
  },
  {
    id: "vg-302",
    role: "accountant",
    module: "ac-challans",
    category: "ac-challans",
    title: "Generate bulk challans",
    summary: "Issue a month of fee vouchers for every student in one step.",
    duration: "02:30",
    steps: ["Click Generate Bulk Challans", "Choose the month and due date", "Confirm — discounts apply automatically", "Find challans in the register"],
    updatedAt: "24 Nov 2026",
  },
  {
    id: "vg-303",
    role: "accountant",
    module: "ac-collections",
    category: "ac-collections",
    title: "Record a payment and print a receipt",
    summary: "Take full or partial payments and print or share the receipt.",
    duration: "02:50",
    steps: ["Open Collections & Receipts", "Find the student or challan", "Enter amount and method", "Print the receipt"],
    updatedAt: "25 Nov 2026",
  },
  {
    id: "vg-305",
    role: "accountant",
    module: "ac-class-fees",
    category: "ac-class-fees",
    title: "Class Fees: vouchers and collections by class",
    summary: "Pick a class, see every student’s fee status, generate missing vouchers and collect payments.",
    duration: "02:40",
    steps: ["Open Class Fees", "Choose a class and month", "Generate missing vouchers", "Collect or remind from each row"],
    updatedAt: "27 Nov 2026",
  },
  {
    id: "vg-304",
    role: "accountant",
    module: "ac-defaulters",
    category: "ac-defaulters",
    title: "Follow up with defaulters",
    summary: "See who is overdue, by how much, and send reminders.",
    duration: "02:05",
    steps: ["Open Defaulters List", "Filter by class", "Send a reminder", "Record the payment when it arrives"],
    updatedAt: "26 Nov 2026",
  },
  {
    id: "vg-406",
    role: "teacher",
    module: "t-overview",
    category: "t-overview",
    title: "Start your day from the Overview",
    summary: "Today’s plan, your to-do list, class attendance and what’s coming up.",
    duration: "01:40",
    steps: ["Open Overview", "Check Today and To do", "Look at Students to watch", "Open upcoming tests and meetings"],
    updatedAt: "20 Nov 2026",
  },
  {
    id: "vg-401",
    role: "teacher",
    module: "t-attendance",
    category: "t-attendance",
    title: "Mark daily attendance",
    summary: "Mark Present, Absent, Late or Leave for your class in under a minute.",
    duration: "02:15",
    steps: ["Open Daily Attendance", "Click Mark all present", "Change the exceptions", "Save attendance"],
    featured: true,
    updatedAt: "15 Nov 2026",
  },
  {
    id: "vg-402",
    role: "teacher",
    module: "t-diary",
    category: "t-diary",
    title: "Post homework and diary notes",
    summary: "Share homework, class diary entries and notices with parents.",
    duration: "02:25",
    steps: ["Open Daily Diary & Notices", "Click + New entry", "Choose Homework, Diary or Notice", "Publish to parents"],
    updatedAt: "16 Nov 2026",
  },
  {
    id: "vg-404",
    role: "teacher",
    module: "t-exams",
    category: "t-exams",
    title: "Check the test schedule and enter marks",
    summary: "See upcoming tests for your class, then enter written and practical marks.",
    duration: "03:05",
    steps: ["Open Exam Marks", "Pick term, class and subject", "Enter marks — totals and grades update", "Save marks"],
    updatedAt: "18 Nov 2026",
  },
  {
    id: "vg-405",
    role: "teacher",
    module: "t-ptm",
    category: "t-ptm",
    title: "Schedule and record parent meetings",
    summary: "Book meetings with families and mark them completed with notes.",
    duration: "02:20",
    steps: ["Open Parent Meetings", "Click + Schedule PTM", "Pick students — siblings are included", "Mark Completed after the meeting"],
    updatedAt: "19 Nov 2026",
  },
  {
    id: "vg-501",
    role: "parent",
    module: "p-diary",
    category: "p-diary",
    title: "Check homework and the daily diary",
    summary: "See today’s homework, class diary and school notices.",
    duration: "01:45",
    steps: ["Open Daily Diary & Notices", "Filter by Homework", "Note the due dates"],
    featured: true,
    updatedAt: "25 Nov 2026",
  },
  {
    id: "vg-502",
    role: "parent",
    module: "p-fees",
    category: "p-fees",
    title: "Pay fees and get receipts",
    summary: "Understand your challan, pay at the bank or online, and download receipts.",
    duration: "02:10",
    steps: ["Open Fees & Receipts", "Check the balance due", "Pay by the due date", "Download the receipt"],
    updatedAt: "26 Nov 2026",
  },
  {
    id: "vg-503",
    role: "parent",
    module: "p-ptm",
    category: "p-ptm",
    title: "See your parent-teacher meetings",
    summary: "Upcoming and past meetings for each of your children, with online join links.",
    duration: "01:30",
    steps: ["Open Parent Meetings", "Choose a child", "Join online meetings from the card"],
    updatedAt: "27 Nov 2026",
  },
  {
    id: "vg-504",
    role: "parent",
    module: "p-complaints",
    category: "p-complaints",
    title: "Send a complaint or feedback",
    summary: "Raise a concern or share feedback and follow the school’s reply.",
    duration: "01:40",
    steps: ["Open Complaints & Feedback", "Click + New message", "Choose complaint or feedback", "Track the reply and status"],
    updatedAt: "10 Nov 2026",
  },
];

const BG_STORAGE_KEY = "ilmchain_bg_color_v1";
const GUIDES_STORAGE_KEY = "ilmchain_video_guides_v2";

interface ShellContextValue {
  bgColor: string;
  setBgColor: (hex: string) => void;
  resetBgColor: () => void;
  notifications: NotificationItem[];
  unreadCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  guides: VideoGuide[];
  addGuide: (guide: Omit<VideoGuide, "id" | "updatedAt">) => Promise<boolean>;
  deleteGuide: (id: string) => Promise<boolean>;
  updateGuide: (id: string, patch: Partial<Omit<VideoGuide, "id">>) => Promise<boolean>;
}

const ShellContext = createContext<ShellContextValue | null>(null);

export function ShellProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const backend = isSupabaseConfigured();
  const [bgColor, setBgColorState] = useState<string>(BACKGROUND_PRESETS[0].hex);
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(isSupabaseConfigured() ? [] : MOCK_NOTIFICATIONS);
  const [guides, setGuides] = useState<VideoGuide[]>(DEFAULT_VIDEO_GUIDES);
  const guidesRef = useRef(guides);
  guidesRef.current = guides;

  useEffect(() => {
    try {
      const savedBg = window.localStorage.getItem(BG_STORAGE_KEY);
      if (savedBg && /^#[0-9a-fA-F]{6}$/.test(savedBg)) {
        setBgColorState(savedBg);
        document.documentElement.style.setProperty("--bg", savedBg);
      }
      // Supabase mode: guides come from the platform settings API, not this browser.
      if (!backend) {
        const savedGuides = window.localStorage.getItem(GUIDES_STORAGE_KEY);
        if (savedGuides) {
          const parsed = JSON.parse(savedGuides) as VideoGuide[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setGuides(parsed);
          }
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }, [backend]);

  const syncGuidesFromDb = useCallback(async () => {
    try {
      const { guides: dbGuides, migrationRequired } = await apiFetchGuides();
      if (!migrationRequired) {
        guidesRef.current = dbGuides;
        setGuides(dbGuides);
      }
    } catch {
      // Keep the current list; the write-through already surfaced the error.
    }
  }, []);

  /** Supabase mode: DB is the source of truth. Bootstraps the built-in guides once, then reads them. */
  useEffect(() => {
    // Auth pages render the shell too; never call the API without a session.
    if (!backend || !session?.user) return;
    // A forced password change blocks every data call (403): the guides load after the new password is set.
    // The session flag is set at sign-in (before the URL changes); the query covers a hard reload of the forced page.
    if (session.mustChangePassword || new URLSearchParams(window.location.search).get("forcePasswordChange") === "1") return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetchGuides();
        if (cancelled || res.migrationRequired) return; // table not applied yet: keep built-in guides
        if (res.guides.length > 0) {
          guidesRef.current = res.guides;
          setGuides(res.guides);
          return;
        }
        if (session?.user.role === "superadmin") {
          const seeded = await apiSeedGuides(DEFAULT_VIDEO_GUIDES);
          if (!cancelled && seeded.length > 0) {
            guidesRef.current = seeded;
            setGuides(seeded);
          }
        }
      } catch {
        // Keep the built-in guides when the platform settings store is unavailable.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [backend, session?.user?.id, session?.user.role, session?.mustChangePassword]);

  const writeGuidesThrough = useCallback(
    (task: () => Promise<unknown>, before: VideoGuide[]): Promise<boolean> => {
      if (!backend) return Promise.resolve(true);
      return task()
        .then(() => true)
        .catch((err) => {
          designToast(err instanceof Error ? err.message : "Could not save the guide.", "error");
          // Offline the re-read below fails too, so put the unsaved change back here.
          guidesRef.current = before;
          setGuides(before);
          return false;
        })
        .finally(() => {
          void syncGuidesFromDb();
        });
    },
    [backend, syncGuidesFromDb]
  );

  const setBgColor = useCallback((hex: string) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    setBgColorState(hex);
    document.documentElement.style.setProperty("--bg", hex);
    try {
      window.localStorage.setItem(BG_STORAGE_KEY, hex);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const resetBgColor = useCallback(() => {
    setBgColor(BACKGROUND_PRESETS[0].hex);
  }, [setBgColor]);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const persistGuidesLocally = useCallback((updated: VideoGuide[]) => {
    if (backend) return; // DB is the source of truth
    try {
      // Persist metadata only (blob URLs are session-scoped)
      window.localStorage.setItem(GUIDES_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore quota errors
    }
  }, [backend]);

  const addGuide = useCallback(
    (guide: Omit<VideoGuide, "id" | "updatedAt">) => {
      const nextGuide: VideoGuide = {
        ...guide,
        id: `vg-${Date.now()}`,
        updatedAt: "08 Dec 2026",
      };
      const before = guidesRef.current;
      const updated = [nextGuide, ...guidesRef.current];
      guidesRef.current = updated;
      setGuides(updated);
      persistGuidesLocally(updated);
      return writeGuidesThrough(() => apiCreateGuide(nextGuide), before);
    },
    [persistGuidesLocally, writeGuidesThrough]
  );

  const updateGuide = useCallback(
    (id: string, patch: Partial<Omit<VideoGuide, "id">>) => {
      const before = guidesRef.current;
      const updated = guidesRef.current.map((g) => (g.id === id ? { ...g, ...patch } : g));
      guidesRef.current = updated;
      setGuides(updated);
      persistGuidesLocally(updated);
      return writeGuidesThrough(() => apiUpdateGuide(id, patch), before);
    },
    [persistGuidesLocally, writeGuidesThrough]
  );

  const deleteGuide = useCallback(
    (id: string) => {
      const before = guidesRef.current;
      const updated = guidesRef.current.filter((g) => g.id !== id);
      guidesRef.current = updated;
      setGuides(updated);
      persistGuidesLocally(updated);
      return writeGuidesThrough(() => apiDeleteGuide(id), before);
    },
    [persistGuidesLocally, writeGuidesThrough]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const value = useMemo<ShellContextValue>(
    () => ({
      bgColor,
      setBgColor,
      resetBgColor,
      notifications,
      unreadCount,
      markNotificationRead,
      markAllNotificationsRead,
      guides,
      addGuide,
      deleteGuide,
      updateGuide,
    }),
    [
      addGuide,
      updateGuide,
      bgColor,
      deleteGuide,
      guides,
      markAllNotificationsRead,
      markNotificationRead,
      notifications,
      resetBgColor,
      setBgColor,
      unreadCount,
    ]
  );

  return (
    <ShellContext.Provider value={value}>{children}</ShellContext.Provider>
  );
}

export function useShell() {
  const ctx = useContext(ShellContext);
  if (!ctx) {
    throw new Error("useShell must be used inside <ShellProvider>");
  }
  return ctx;
}
