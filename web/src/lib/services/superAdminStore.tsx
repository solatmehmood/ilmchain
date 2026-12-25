"use client";

import { appDate } from "@/lib/config/demoDate";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  BillingState,
  Campus,
  EnabledRoles,
  FeatureKey,
  LockoutMode,
  PlanTier,
  School,
} from "@/lib/types/domain";
import { MOCK_SCHOOLS } from "@/lib/services/mockData";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { designToast } from "@/lib/design/toasts";
import {
  apiCreateSchool,
  apiDeleteCampus,
  apiFetchBillingRules,
  apiFetchPlans,
  apiFetchSchools,
  apiPatchPlan,
  apiPatchSchool,
  apiSaveCampusFeatures,
  apiPermanentDelete,
  apiRestore,
  apiSaveBillingRules,
  apiSaveCampus,
  apiSendBillingStatusEmail,
  apiSendOnboardingEmail,
  apiResendCredentials,
  apiSoftDelete,
  type SchoolOnboarding,
} from "./superAdminApi";

export interface PlanConfig {
  tier: PlanTier;
  monthlyFeePKR: number;
  studentLimit: number | null;
  campusLimit: number | null;
  tagline: string;
  highlights: string[];
}

export interface DeletedSchoolRecord {
  school: School;
  deletedAt: string;
  daysLeftToRestore: number;
  reason: string;
  /** Who deleted it (shown as "by <name>" on Deleted Schools). */
  deletedBy?: string;
}

export interface BillingRuleConfig {
  graceDays: number;
  trialDays: number;
  defaultLockoutMode: LockoutMode;
  remindDaysBefore: [number, number, number];
  /** Move overdue schools to lockout when the grace window ends. */
  autoLock: boolean;
  /** Parents keep view access to fees and diary while a school is locked. */
  parentViewOnly: boolean;
  senderEmail: string;
  /** Copy / reply-to address ("" = none). */
  replyTo: string;
  /** Which reminder emails go out automatically. */
  triggers: { before: boolean; due: boolean; grace: boolean; lock: boolean };
  templates: {
    reminder: { subject: string; body: string };
    due?: { subject: string; body: string };
    grace: { subject: string; body: string };
    lockout: { subject: string; body: string };
  };
}

export interface RevenuePoint {
  month: string;
  short: string;
  mrrPKR: number;
  schools: number;
  churnPKR: number;
}

export interface FeatureMeta {
  key: FeatureKey;
  name: string;
  desc: string;
  minPlan: PlanTier;
}

export const FEATURE_CATALOG: FeatureMeta[] = [
  { key: "fees", name: "Fees & Challans", desc: "Fee structures, bulk challans, collections, receipts and defaulters.", minPlan: "Starter" },
  { key: "attendance", name: "Attendance", desc: "Daily class attendance marked by teachers; summaries for admins and parents.", minPlan: "Starter" },
  { key: "diary", name: "Daily Diary & Notices", desc: "Homework, class diary entries and school-wide notices.", minPlan: "Starter" },
  { key: "exams", name: "Examinations", desc: "Marks entry, automatic grading and term report cards.", minPlan: "Starter" },
  { key: "expenses", name: "Expenses & Assets", desc: "Operational expenses (OpEx) and capital asset purchases (CapEx).", minPlan: "Growth" },
  { key: "complaints", name: "Complaints & Feedback", desc: "Complaints and feedback from parents and teachers, with responses.", minPlan: "Starter" },
  { key: "siblings", name: "Sibling Linking", desc: "Link brothers and sisters under one parent account with a single portal login.", minPlan: "Starter" },
  { key: "online", name: "Online Classes & Auto-Attendance", desc: "Zoom / Google Meet classes with host monitoring and attendance taken from join logs.", minPlan: "Growth" },
  { key: "testsched", name: "Tests And Exams", desc: "Master schedule of tests and quizzes with clash and heavy-week warnings.", minPlan: "Growth" },
  { key: "testreports", name: "Test Reports", desc: "Test-by-test, subject-wise and student-trend score reports.", minPlan: "Growth" },
  { key: "ptm", name: "Parent-Teacher Meetings", desc: "Schedule PTMs for classes, students or siblings and track their outcome.", minPlan: "Growth" },
  { key: "guides", name: "How to Use Guides", desc: "Role-specific video walkthroughs on a How to Use page in every panel.", minPlan: "Starter" },
  { key: "campuses", name: "Multi-Campus Oversight", desc: "All Campuses overview, side-by-side comparison and a Campus Selector for the group leadership.", minPlan: "Enterprise" },
  { key: "syllabus", name: "Syllabus Tracking", desc: "Units and topics per class subject; teachers tick topics covered and admins see completion.", minPlan: "Starter" },
  { key: "timetable", name: "Timetable", desc: "Weekly class timetable with teacher clash detection, a teacher day view and a parent week view.", minPlan: "Starter" },
  { key: "students", name: "Students & Admissions", desc: "Student directory, class enrollments, and admission records.", minPlan: "Starter" },
];

export const REVENUE_SERIES: RevenuePoint[] = [
  { month: "2026-07", short: "Jul", mrrPKR: 186000, schools: 6, churnPKR: 0 },
  { month: "2026-08", short: "Aug", mrrPKR: 214000, schools: 7, churnPKR: 14000 },
  { month: "2026-09", short: "Sep", mrrPKR: 242000, schools: 8, churnPKR: 0 },
  { month: "2026-10", short: "Oct", mrrPKR: 270000, schools: 9, churnPKR: 0 },
  { month: "2026-11", short: "Nov", mrrPKR: 298000, schools: 10, churnPKR: 14000 },
  { month: "2026-12", short: "Dec", mrrPKR: 346000, schools: 11, churnPKR: 0 },
];

const INITIAL_PLANS: PlanConfig[] = [
  {
    tier: "Starter",
    monthlyFeePKR: 15000,
    studentLimit: 300,
    campusLimit: 1,
    tagline: "Single-campus schools getting started with core academics & fees.",
    highlights: [
      "Up to 300 active students",
      "1 campus · Core Attendance, Diary & Fees",
      "School Admin, Teacher & Parent portals",
    ],
  },
  {
    tier: "Growth",
    monthlyFeePKR: 30000,
    studentLimit: 800,
    campusLimit: 2,
    tagline: "Growing schools needing Online Classes, Expenses & Test Reports.",
    highlights: [
      "Up to 800 active students",
      "Up to 2 campuses · Sibling Discounts & Expenses",
      "Dedicated Accountant & Online Classes",
    ],
  },
  {
    tier: "Enterprise",
    monthlyFeePKR: 60000,
    studentLimit: null,
    campusLimit: null,
    tagline: "Multi-campus school networks with School Owner oversight.",
    highlights: [
      "Unlimited students & unlimited campuses",
      "School Owner 3-level Campus Selector",
      "Custom branded login URLs & priority SLA",
    ],
  },
];

const INITIAL_DELETED: DeletedSchoolRecord[] = [
  {
    school: {
      ...MOCK_SCHOOLS[2],
      id: "sch-del-1",
      slug: "meridian-prep",
      name: "Meridian Prep School",
      city: "Rawalpindi",
      principalEmail: "principal@meridianprep.edu",
      plan: "Starter",
      monthlyFeePKR: 15000,
      studentLimit: 300,
      status: "Locked",
    },
    deletedAt: "2026-11-28",
    deletedBy: "Zainab Farooq",
    daysLeftToRestore: 5,
    reason: "Requested seasonal pause before Term 2 renewal",
  },
  {
    school: {
      ...MOCK_SCHOOLS[1],
      id: "sch-del-2",
      slug: "horizon-academy",
      name: "Horizon City Academy",
      city: "Faisalabad",
      principalEmail: "director@horizoncity.edu",
      plan: "Growth",
      monthlyFeePKR: 30000,
      studentLimit: 800,
      status: "Locked",
    },
    deletedAt: "2026-12-02",
    deletedBy: "Zainab Farooq",
    daysLeftToRestore: 24,
    reason: "Merged into another campus group",
  },
  {
    school: {
      ...MOCK_SCHOOLS[0],
      id: "sch-del-3",
      slug: "harbor-view-school",
      name: "Harbor View School",
      city: "Gwadar",
      principalEmail: "admin@harborview.edu",
      plan: "Enterprise",
      monthlyFeePKR: 60000,
      studentLimit: null,
      status: "Locked",
    },
    deletedAt: "2026-12-06",
    deletedBy: "Zainab Farooq",
    daysLeftToRestore: 27,
    reason: "Consolidating into a single multi-campus tenant",
  },
];

const INITIAL_BILLING_RULES: BillingRuleConfig = {
  graceDays: 7,
  trialDays: 15,
  defaultLockoutMode: "blur",
  remindDaysBefore: [7, 3, 1],
  autoLock: true,
  parentViewOnly: true,
  senderEmail: "billing@ilmchain.com",
  replyTo: "owner@ilmchain.com",
  triggers: { before: true, due: true, grace: true, lock: true },
  templates: {
    reminder: {
      subject: "Ilmchain Renewal Reminder — {{school_name}} ({{amount_pkr}})",
      body: "Hello {{principal_name}}, your First-Payment Anniversary renewal for {{school_name}} is due on {{due_date}}. Please settle {{amount_pkr}} to keep all campuses active without interruption.",
    },
    grace: {
      subject: "Action Needed: {{school_name}} Entered {{grace_days}}-Day Grace Period",
      body: "Hello {{principal_name}}, your Ilmchain invoice of {{amount_pkr}} is past due. Your school has {{grace_days}} days of Grace Period before automatic lockout takes effect.",
    },
    lockout: {
      subject: "Subscription Suspended — {{school_name}}",
      body: "Hello {{principal_name}}, {{school_name}} has reached the end of its Grace Period and is now in Lockout Mode ({{lockout_mode}}). Contact Ilmchain billing to restore access immediately.",
    },
  },
};

export interface NewSchoolInput {
  name: string;
  slug: string;
  city: string;
  principalEmail: string;
  plan: PlanTier;
  monthlyFeePKR: number;
  startTrial: boolean;
  enabledRoles: EnabledRoles;
  /** Extra fields applied on creation (country, campuses, invoices, log…). */
  extra?: Partial<School>;
}

interface SuperAdminContextValue {
  /** False in Supabase mode until the first load from the database finished (no demo data is shown meanwhile). */
  schoolsLoaded: boolean;
  loadFailed: boolean;
  schools: School[];
  plans: PlanConfig[];
  deletedSchools: DeletedSchoolRecord[];
  billingRules: BillingRuleConfig;
  /** Credentials of the school principal that was just created (shown once, then cleared). */
  lastOnboarding: (SchoolOnboarding & { schoolName: string }) | null;
  clearOnboarding: () => void;
  /** Resolves with the created school; in Supabase mode it rejects with the server message and leaves no local row. */
  addSchool: (input: NewSchoolInput) => Promise<School>;
  /** Persist a campus add/rename through the API (falls back to local state in mock mode). */
  saveCampus: (schoolId: string, campus: Campus, mode: "add" | "edit") => void;
  /** Delete a campus from a school (must keep at least 1 campus). */
  deleteCampus: (schoolId: string, campusId: string) => Promise<boolean>;
  editSchool: (
    schoolId: string,
    patch: Partial<School>,
    opts?: { statusNote?: string; notifyPrincipal?: boolean }
  ) => Promise<boolean>;
  /** Supabase mode: re-send the principal's credentials email after a bounce; throws with the server message on failure. */
  resendCredentials: (schoolId: string) => Promise<"sent" | "queued" | "failed">;
  softDeleteSchool: (schoolId: string, reason?: string) => void;
  restoreSchool: (schoolId: string) => void;
  permanentlyDeleteSchool: (schoolId: string) => void;
  toggleSchoolFeature: (schoolId: string, feature: FeatureKey) => void;
  /** Campus override: a module must be ON for the school first; false = off at this campus only. */
  toggleCampusFeature: (schoolId: string, campusId: string, feature: FeatureKey) => void;
  /** Resolves true once the server accepted the change (false: it was rolled back and the error is on screen). */
  updatePlanConfig: (tier: PlanTier, patch: Partial<PlanConfig>) => Promise<boolean>;
  updateBillingRules: (patch: Partial<BillingRuleConfig>) => Promise<boolean>;
}

const SA_SCHOOLS_KEY = "ilmchain_sa_extra_schools_v1";
const SA_DELETED_KEY = "ilmchain_sa_deleted_v1";
const SA_PLANS_KEY = "ilmchain_sa_plans_v1";
const SA_RULES_KEY = "ilmchain_sa_rules_v1";

const SuperAdminContext = createContext<SuperAdminContextValue | null>(null);

export function SuperAdminProvider({ children }: { children: React.ReactNode }) {
  const { schools: authSchools, updateSchoolState, session } = useAuth();
  const [localSchools, setLocalSchools] = useState<School[]>(isSupabaseConfigured() ? [] : authSchools);
  // Supabase mode, Super Admin: nothing but database rows is ever shown, also when loading fails.
  const [dbSynced, setDbSynced] = useState(false);
  const [plans, setPlans] = useState<PlanConfig[]>(INITIAL_PLANS);
  const [deletedSchools, setDeletedSchools] =
    useState<DeletedSchoolRecord[]>(isSupabaseConfigured() ? [] : INITIAL_DELETED);
  const [billingRules, setBillingRules] =
    useState<BillingRuleConfig>(INITIAL_BILLING_RULES);
  const [lastOnboarding, setLastOnboarding] =
    useState<(SchoolOnboarding & { schoolName: string }) | null>(null);

  const backend = isSupabaseConfigured();
  const [schoolsLoaded, setSchoolsLoaded] = useState(!backend);

  // Supabase mode: the database is the source of truth. Reload everything from the API (also used to roll back a failed write).
  const syncFromDb = useCallback(async (quiet = false) => {
    try {
      const [{ schools, deleted }, dbPlans, dbRules] = await Promise.all([
        apiFetchSchools(),
        apiFetchPlans(),
        apiFetchBillingRules(),
      ]);
      schoolsRef.current = schools;
      deletedRef.current = deleted;
      setLocalSchools(schools);
      setDbSynced(true);
      setDeletedSchools(deleted);
      if (dbPlans.length > 0) setPlans(dbPlans);
      if (dbRules && Object.keys(dbRules).length > 0) {
        setBillingRules((prev) => ({ ...prev, ...dbRules }));
      }
    } catch (err) {
      // After a failed write the write error is already on screen; do not stack a second toast for the reload.
      if (!quiet) designToast(err instanceof Error ? err.message : "Could not load data from the server.", "error");
    } finally {
      setSchoolsLoaded(true);
    }
  }, []);

  // Write-through: run the API call after the optimistic local update; on failure show the real error and reload the truth.
  const writeThrough = useCallback(
    async (task: () => Promise<unknown>): Promise<boolean> => {
      if (!backend) return true;
      try {
        await task();
        return true;
      } catch (err) {
        designToast(err instanceof Error ? err.message : "Could not save to the server.", "error");
        void syncFromDb(true);
        return false;
      }
    },
    [backend, syncFromDb]
  );

  // Hydrate persisted Super Admin mutations
  useEffect(() => {
    if (backend) {
      // only the Super Admin may call /api/super-admin/*; other roles keep the auth-provided school list
      // (and not while a password change is forced: every data call would answer 403)
      if (session?.user.role === "superadmin" && !session.mustChangePassword && new URLSearchParams(window.location.search).get("forcePasswordChange") !== "1")
        void syncFromDb();
      return;
    }
    try {
      const sRaw = window.localStorage.getItem(SA_SCHOOLS_KEY);
      if (sRaw) {
        const parsed = JSON.parse(sRaw) as School[];
        if (Array.isArray(parsed) && parsed.length > 0) setLocalSchools(parsed);
      }
      const dRaw = window.localStorage.getItem(SA_DELETED_KEY);
      if (dRaw) {
        const parsed = JSON.parse(dRaw) as DeletedSchoolRecord[];
        if (Array.isArray(parsed)) setDeletedSchools(parsed);
      }
      const pRaw = window.localStorage.getItem(SA_PLANS_KEY);
      if (pRaw) {
        const parsed = JSON.parse(pRaw) as PlanConfig[];
        if (Array.isArray(parsed) && parsed.length > 0) setPlans(parsed);
      }
      const rRaw = window.localStorage.getItem(SA_RULES_KEY);
      if (rRaw) {
        setBillingRules({ ...INITIAL_BILLING_RULES, ...(JSON.parse(rRaw) as Partial<BillingRuleConfig>) });
      }
    } catch {
      // Ignore malformed storage
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, session?.user.role, session?.mustChangePassword]);

  // Callbacks read the latest lists through refs so actions fired later (e.g. a toast's Undo) never use stale state.
  const schoolsRef = useRef(localSchools);
  schoolsRef.current = localSchools;
  const deletedRef = useRef(deletedSchools);
  deletedRef.current = deletedSchools;
  const billingRulesRef = useRef(billingRules);
  billingRulesRef.current = billingRules;
  const plansRef = useRef(plans);
  plansRef.current = plans;

  const persistSchools = useCallback((next: School[]) => {
    schoolsRef.current = next;
    setLocalSchools(next);
    try {
      window.localStorage.setItem(SA_SCHOOLS_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }, []);

  const persistDeleted = useCallback((next: DeletedSchoolRecord[]) => {
    deletedRef.current = next;
    setDeletedSchools(next);
    try {
      window.localStorage.setItem(SA_DELETED_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }, []);

  const addSchool = useCallback(
    async (input: NewSchoolInput): Promise<School> => {
      const planDef = plans.find((p) => p.tier === input.plan);
      const id = `sch-${Date.now()}`;
      const cleanSlug = input.slug
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-|-$/g, "");
      const created: School = {
        id,
        slug: cleanSlug || `school-${Date.now()}`,
        name: input.name.trim(),
        city: input.city.trim() || "Lahore",
        country: "Pakistan",
        principalEmail: input.principalEmail.trim().toLowerCase(),
        plan: input.plan,
        monthlyFeePKR: input.monthlyFeePKR,
        studentLimit: planDef ? planDef.studentLimit : 300,
        status: input.startTrial ? "Trial" : "Active",
        lockoutMode: billingRules.defaultLockoutMode,
        accentColor: "#162B4D",
        enabledRoles: {
          ...input.enabledRoles,
          admin: true,
          teacher: true,
        },
        features: {
          campuses: true,
          students: true,
          siblings: input.plan !== "Starter",
          attendance: true,
          online: input.plan !== "Starter",
          diary: true,
          testsched: true,
          testreports: input.plan !== "Starter",
          exams: true,
          fees: true,
          expenses: input.plan !== "Starter",
          ptm: input.plan !== "Starter",
          complaints: true,
          guides: true,
          syllabus: true,
          timetable: true,
        },
        createdAt: appDate(),
        nextInvoiceDate: input.startTrial ? "2026-12-23" : "2027-01-08",
        trialEndsAt: input.startTrial ? "2026-12-23" : undefined,
        campuses: [
          {
            id: `cmp-${Date.now()}`,
            school_id: id,
            slug: "main",
            name: "Main Campus",
            city: input.city.trim() || "Lahore",
            headName: input.principalEmail.split("@")[0] || "Principal",
            studentsCount: 0,
            staffCount: 1,
            features: {},
          },
        ],
      };
      const full: School = input.extra
        ? {
            ...created,
            ...input.extra,
            id,
            // Supabase: enrolled students come from the DB (0 for a new school); the typed figure is only an estimate.
            ...(backend ? { studentsCount: 0 } : {}),
            campuses: (input.extra.campuses ?? created.campuses).map((c, i) => ({
              ...c,
              id: `${id}-C${i + 1}`,
              school_id: id,
            })),
          }
        : created;
      if (backend) {
        // No optimistic row: the school exists only once the server accepted it (a rejection reaches the drawer).
        const onboarding = await apiCreateSchool(input, full);
        if (onboarding?.emailStatus?.status === "failed") {
          designToast(
            `Onboarding email failed for ${full.principalEmail}`,
            "error",
            onboarding.emailStatus.error
          );
        }
        await syncFromDb();
        return schoolsRef.current.find((s) => s.slug === full.slug) ?? full;
      } else {
        persistSchools([full, ...schoolsRef.current]);
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
        let rand = "";
        for (let i = 0; i < 6; i++) rand += chars[Math.floor(Math.random() * chars.length)];
        const tempPassword = `Ilm@${rand}!9`;
        const origin = typeof window !== "undefined" ? window.location.origin : "https://ilmchain.com";
        const loginUrl = `${origin}/${full.slug}/login`;
        void apiSendOnboardingEmail({
          schoolName: full.name,
          recipientName: `${full.name} Principal`,
          roleLabel: "Principal / School Admin",
          loginUrl,
          email: full.principalEmail,
          tempPassword,
        })
          .then((emailStatus) => {
            if (emailStatus.status === "failed") {
              designToast(
                `Onboarding email failed for ${full.principalEmail}`,
                "error",
                emailStatus.error
              );
            }
          })
          .catch((err) => {
            designToast(
              `Onboarding email failed for ${full.principalEmail}`,
              "error",
              err instanceof Error ? err.message : "Could not send email."
            );
          });
      }
      return full;
    },
    [backend, billingRules.defaultLockoutMode, localSchools, persistSchools, plans, syncFromDb]
  );

  const editSchool = useCallback(
    (
      schoolId: string,
      patch: Partial<School>,
      opts?: { statusNote?: string; notifyPrincipal?: boolean }
    ) => {
      const prevSchool = schoolsRef.current.find((s) => s.id === schoolId);
      const next = schoolsRef.current.map((s) =>
        s.id === schoolId ? { ...s, ...patch } : s
      );
      persistSchools(next);
      // A failed write (e.g. offline, so the reload cannot run) must not leave the unsaved values on screen.
      const saved = writeThrough(() => apiPatchSchool(schoolId, patch)).then((ok) => {
        if (!ok && prevSchool) persistSchools(schoolsRef.current.map((s) => (s.id === schoolId ? prevSchool : s)));
        return ok;
      });
      if (patch.status || patch.lockoutMode) {
        updateSchoolState(schoolId, {
          status: patch.status,
          lockoutMode: patch.lockoutMode,
        });
      }
      const shouldNotify = opts?.notifyPrincipal !== false;
      if (shouldNotify && prevSchool && patch.status && patch.status !== prevSchool.status) {
        const statusLabel: Record<BillingState, string> = {
          Trial: "15-Day Trial",
          Active: "Active",
          Grace: "Grace Period",
          Locked: "Read-Only Lockout",
        };
        const graceDays = prevSchool.graceOverride?.days ?? billingRulesRef.current.graceDays;
        const lockoutMode = patch.lockoutMode ?? prevSchool.lockoutMode ?? billingRulesRef.current.defaultLockoutMode;
        const summaryByStatus: Record<BillingState, string> = {
          Trial: "Your school is on a 15-day free trial with full access to enabled modules.",
          Active: "Full access has been restored across all enabled modules for your school.",
          Grace: `Your school keeps full access with a renewal warning banner for up to ${graceDays} days.`,
          Locked:
            lockoutMode === "blur"
              ? "Your school is in Read-Only Lockout mode until billing is restored."
              : "Sign-in is suspended for school users until billing is restored.",
        };
        const noteText = opts?.statusNote?.trim();
        const summary = noteText
          ? `${summaryByStatus[patch.status]} Note: ${noteText}`
          : summaryByStatus[patch.status];
        const recipient = (patch.principalEmail ?? prevSchool.principalEmail).trim();
        const schoolName = (patch.name ?? prevSchool.name).trim();
        const slug = (patch.slug ?? prevSchool.slug).trim();
        const origin = typeof window !== "undefined" ? window.location.origin : "https://ilmchain.com";
        if (recipient) {
          void apiSendBillingStatusEmail({
            schoolId,
            schoolName,
            email: recipient,
            previousStatus: statusLabel[prevSchool.status],
            newStatus: statusLabel[patch.status],
            summary,
            loginUrl: `${origin}/${slug}/login`,
          })
            .then((emailStatus) => {
              if (emailStatus.status === "failed") {
                designToast(
                  `Billing status email failed for ${recipient}`,
                  "error",
                  emailStatus.error
                );
              }
            })
            .catch((err) => {
              designToast(
                `Billing status email failed for ${recipient}`,
                "error",
                err instanceof Error ? err.message : "Could not send email."
              );
            });
        }
      }
      return saved;
    },
    [localSchools, persistSchools, updateSchoolState, writeThrough]
  );

  const resendCredentials = useCallback(
    async (schoolId: string) => {
      const status = await apiResendCredentials(schoolId);
      await syncFromDb(true);
      return status;
    },
    [syncFromDb]
  );

  /** Campus add/rename: optimistic local update, then the API write + re-sync (so DB ids replace temp ids). */
  const saveCampus = useCallback(
    (schoolId: string, campus: Campus, mode: "add" | "edit") => {
      const school = schoolsRef.current.find((s) => s.id === schoolId);
      if (!school) return;
      const campuses =
        mode === "add"
          ? [...school.campuses, campus]
          : school.campuses.map((c) =>
              c.id === campus.id ? { ...c, name: campus.name, city: campus.city, headName: campus.headName } : c
            );
      persistSchools(schoolsRef.current.map((s) => (s.id === schoolId ? { ...s, campuses } : s)));
      writeThrough(async () => {
        await apiSaveCampus(schoolId, campus, mode);
        await syncFromDb();
      });
    },
    [persistSchools, syncFromDb, writeThrough]
  );

  const deleteCampus = useCallback(
    async (schoolId: string, campusId: string) => {
      const school = schoolsRef.current.find((s) => s.id === schoolId);
      if (!school || school.campuses.length <= 1) return false;
      const campuses = school.campuses.filter((c) => c.id !== campusId);
      persistSchools(schoolsRef.current.map((s) => (s.id === schoolId ? { ...s, campuses } : s)));
      return writeThrough(async () => {
        await apiDeleteCampus(schoolId, campusId);
        await syncFromDb();
      });
    },
    [persistSchools, syncFromDb, writeThrough]
  );

  const softDeleteSchool = useCallback(
    (schoolId: string, reason = "Archived by Super Admin") => {
      const target = schoolsRef.current.find((s) => s.id === schoolId);
      if (!target) return;
      persistSchools(schoolsRef.current.filter((s) => s.id !== schoolId));
      const record: DeletedSchoolRecord = {
        school: target,
        deletedAt: "2026-12-08",
        daysLeftToRestore: 30,
        reason: reason || "No reason given",
        deletedBy: session?.user.name ?? "Super Admin",
      };
      persistDeleted([record, ...deletedRef.current]);
      writeThrough(() => apiSoftDelete(schoolId, target.name, reason));
    },
    [deletedSchools, localSchools, persistDeleted, persistSchools, session, writeThrough]
  );

  const restoreSchool = useCallback(
    (schoolId: string) => {
      const rec = deletedRef.current.find((d) => d.school.id === schoolId);
      if (!rec) return;
      persistDeleted(deletedRef.current.filter((d) => d.school.id !== schoolId));
      persistSchools([{ ...rec.school, status: "Active" }, ...schoolsRef.current]);
      writeThrough(() => apiRestore(schoolId));
    },
    [deletedSchools, localSchools, persistDeleted, persistSchools, writeThrough]
  );

  const permanentlyDeleteSchool = useCallback(
    (schoolId: string) => {
      const rec = deletedRef.current.find((d) => d.school.id === schoolId);
      persistDeleted(deletedRef.current.filter((d) => d.school.id !== schoolId));
      if (rec) writeThrough(() => apiPermanentDelete(schoolId, rec.school.name));
    },
    [deletedSchools, persistDeleted, writeThrough]
  );

  const toggleSchoolFeature = useCallback(
    (schoolId: string, feature: FeatureKey) => {
      const next = schoolsRef.current.map((s) => {
        if (s.id !== schoolId) return s;
        return {
          ...s,
          features: {
            ...s.features,
            [feature]: !s.features[feature],
          },
        };
      });
      persistSchools(next);
      const updated = next.find((s) => s.id === schoolId);
      if (updated) writeThrough(() => apiPatchSchool(schoolId, { features: updated.features }));
    },
    [localSchools, persistSchools, writeThrough]
  );

  const toggleCampusFeature = useCallback(
    (schoolId: string, campusId: string, feature: FeatureKey) => {
      const next = schoolsRef.current.map((s) => {
        if (s.id !== schoolId) return s;
        return {
          ...s,
          campuses: s.campuses.map((c) => {
            if (c.id !== campusId) return c;
            const features = { ...c.features };
            if (features[feature] === false) delete features[feature];
            else features[feature] = false;
            return { ...c, features };
          }),
        };
      });
      persistSchools(next);
      const campus = next.find((s) => s.id === schoolId)?.campuses.find((c) => c.id === campusId);
      if (campus) writeThrough(() => apiSaveCampusFeatures(schoolId, campusId, campus.features));
    },
    [localSchools, persistSchools, writeThrough]
  );

  const updatePlanConfig = useCallback(
    async (tier: PlanTier, patch: Partial<PlanConfig>) => {
      const before = plansRef.current;
      const store = (next: PlanConfig[]) => {
        plansRef.current = next;
        setPlans(next);
        try {
          window.localStorage.setItem(SA_PLANS_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
      };
      store(before.map((p) => (p.tier === tier ? { ...p, ...patch } : p)));
      const ok = await writeThrough(() => apiPatchPlan(tier, patch));
      if (!ok) store(before);
      return ok;
    },
    [writeThrough]
  );

  const updateBillingRules = useCallback(
    async (patch: Partial<BillingRuleConfig>) => {
      const before = billingRulesRef.current;
      const store = (next: BillingRuleConfig) => {
        billingRulesRef.current = next;
        setBillingRules(next);
        try {
          window.localStorage.setItem(SA_RULES_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
      };
      const next = { ...before, ...patch };
      store(next);
      // Platform policy must reach the server, not just this browser; a failed write puts the saved values back.
      const ok = await writeThrough(() => apiSaveBillingRules(next));
      if (!ok) store(before);
      return ok;
    },
    [writeThrough]
  );

  const value = useMemo<SuperAdminContextValue>(
    () => ({
      schoolsLoaded,
      // Never loaded from the database: pages must not show figures or save over the real settings.
      loadFailed: backend && session?.user.role === "superadmin" && !session.mustChangePassword && schoolsLoaded && !dbSynced,
      schools: !backend ? localSchools : !session || session.user.role === "superadmin" ? (dbSynced ? localSchools : []) : authSchools,
      plans,
      deletedSchools,
      billingRules,
      lastOnboarding,
      clearOnboarding: () => setLastOnboarding(null),
      addSchool,
      saveCampus,
      deleteCampus,
      editSchool,
      softDeleteSchool,
      restoreSchool,
      permanentlyDeleteSchool,
      resendCredentials,
      toggleSchoolFeature,
      toggleCampusFeature,
      updatePlanConfig,
      updateBillingRules,
    }),
    [
      addSchool,
      authSchools,
      backend,
      dbSynced,
      schoolsLoaded,
      session,
      billingRules,
      deleteCampus,
      deletedSchools,
      editSchool,
      lastOnboarding,
      localSchools,
      permanentlyDeleteSchool,
      plans,
      restoreSchool,
      resendCredentials,
      saveCampus,
      schoolsLoaded,
      session?.user.role,
      softDeleteSchool,
      toggleSchoolFeature,
      toggleCampusFeature,
      updateBillingRules,
      updatePlanConfig,
    ]
  );

  return (
    <SuperAdminContext.Provider value={value}>
      {children}
    </SuperAdminContext.Provider>
  );
}

export function useSuperAdmin() {
  const ctx = useContext(SuperAdminContext);
  if (!ctx) {
    throw new Error("useSuperAdmin must be used inside <SuperAdminProvider>");
  }
  return ctx;
}
