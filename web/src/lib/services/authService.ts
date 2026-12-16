import type {
  BillingState,
  LockoutMode,
  Role,
  School,
  UserProfile,
} from "@/lib/types/domain";
import { MOCK_PROFILES, MOCK_SCHOOLS } from "./mockData";

import { DEMO_TODAY, getAppToday } from "@/lib/config/demoDate";

export { DEMO_TODAY, getAppToday };

export const ROLE_LABELS: Record<Role, string> = {
  superadmin: "Super Admin",
  group: "Executive Principal",
  admin: "School Admin",
  accountant: "Accountant",
  teacher: "Teacher",
  parent: "Parent / Student",
};

export const ROLE_HOME_ROUTE: Record<Role, string> = {
  superadmin: "/super-admin",
  group: "/executive",
  admin: "/admin",
  accountant: "/accountant",
  teacher: "/teacher",
  parent: "/parent",
};

export interface AuthDirectoryEntry extends UserProfile {
  passwordHint: string;
}

// Demo accounts exist only in mock builds. The env check is written inline so Supabase builds strip the passwords.
export const AUTH_USERS: AuthDirectoryEntry[] = process.env.NEXT_PUBLIC_BACKEND === "supabase" ? [] : [
  { ...MOCK_PROFILES.superadmin, passwordHint: "Ilmchain@2026" },
  { ...MOCK_PROFILES.group, passwordHint: "Beacons@2026" },
  { ...MOCK_PROFILES.admin, passwordHint: "Beacons@2026" },
  {
    id: "usr-ad-c2",
    name: "Mr. Tariq Mahmood",
    email: "admin.c2@beacons.edu",
    phone: "+92 300 662 8899",
    role: "admin",
    school_id: "sch-1",
    campus_id: "cmp-2",
    title: "School Admin · Campus 2 — Clifton",
    passwordHint: "Beacons@2026",
  },
  { ...MOCK_PROFILES.accountant, passwordHint: "Beacons@2026" },
  { ...MOCK_PROFILES.teacher, passwordHint: "Beacons@2026" },
  { ...MOCK_PROFILES.parent, passwordHint: "Beacons@2026" },
  {
    id: "usr-northfield-ad",
    name: "Mrs. Rabia Salman",
    email: "it@northfield.edu.pk",
    phone: "+92 300 711 3344",
    role: "admin",
    school_id: "sch-2",
    campus_id: "cmp-4",
    title: "School Admin · Main Campus",
    passwordHint: "Northfield@2026",
  },
  {
    id: "usr-cedarhill-ad",
    name: "Mr. Kamran Javed",
    email: "ops@cedarhill.ae",
    phone: "+92 300 822 9900",
    role: "admin",
    school_id: "sch-3",
    campus_id: "cmp-5",
    title: "School Admin · Main Campus",
    passwordHint: "CedarHill@2026",
  },
];

export interface AuthSession {
  user: UserProfile;
  loginOriginPath: string;
  keepSignedIn: boolean;
  signedInAt: string;
  /** Supabase mode: the account must set a new password first, so every data API answers 403 until then. */
  mustChangePassword?: boolean;
}

export type AuthResult =
  | { ok: true; session: AuthSession; redirectTo: string; mustChangePassword?: boolean }
  | { ok: false; error: string };

const EMAIL_RE = /^\S+@\S+\.\S+$/;

export function validateCredentialsFormat(
  rawEmail: string,
  rawPass: string
): { ok: true; email: string; pass: string } | { ok: false; error: string } {
  const email = rawEmail.trim();
  const pass = rawPass.trim();
  if (!email) {
    return { ok: false, error: "Email address is required." };
  }
  if (!EMAIL_RE.test(email)) {
    return { ok: false, error: "Enter a valid email address." };
  }
  if (!pass) {
    return { ok: false, error: "Password is required." };
  }
  return { ok: true, email: email.toLowerCase(), pass };
}

export function isSchoolTrialExpired(
  school: School,
  today: string = DEMO_TODAY
): boolean {
  return (
    school.status === "Trial" &&
    Boolean(school.trialEndsAt && school.trialEndsAt < today)
  );
}

export function isSchoolForceLockedOut(
  school: School,
  today: string = DEMO_TODAY
): boolean {
  if (isSchoolTrialExpired(school, today)) return true;
  return school.status === "Locked" && school.lockoutMode === "force_signout";
}

export function isRoleEnabledForSchool(school: School, role: Role): boolean {
  if (role === "superadmin") return false;
  if (role === "admin" || role === "teacher") return true;
  if (role === "group") return school.enabledRoles.group;
  if (role === "accountant") return school.enabledRoles.accountant;
  if (role === "parent") return school.enabledRoles.parent;
  return false;
}

export function authenticateSuperAdmin(
  rawEmail: string,
  rawPass: string,
  keepSignedIn: boolean
): AuthResult {
  const v = validateCredentialsFormat(rawEmail, rawPass);
  if (!v.ok) return v;

  const found = AUTH_USERS.find((u) => u.email.toLowerCase() === v.email);
  if (found && found.role !== "superadmin") {
    const sch = MOCK_SCHOOLS.find((s) => s.id === found.school_id);
    const slugHint = sch ? `/${sch.slug}/login` : "/[schoolSlug]/login";
    return {
      ok: false,
      error: `School accounts must sign in at ilmchain.com${slugHint}.`,
    };
  }
  if (!found || found.role !== "superadmin" || v.pass !== found.passwordHint) {
    return { ok: false, error: "Invalid Super Admin email or password." };
  }

  const session: AuthSession = {
    user: {
      id: found.id,
      name: found.name,
      email: found.email,
      phone: found.phone,
      role: found.role,
      school_id: null,
      campus_id: null,
      title: found.title,
    },
    loginOriginPath: "/login",
    keepSignedIn,
    signedInAt: new Date().toISOString(),
  };

  return {
    ok: true,
    session,
    redirectTo: ROLE_HOME_ROUTE.superadmin,
  };
}

export function authenticateSchoolUser(params: {
  rawEmail: string;
  rawPass: string;
  keepSignedIn: boolean;
  school: School;
  campusSlug?: string;
  today?: string;
}): AuthResult {
  const {
    rawEmail,
    rawPass,
    keepSignedIn,
    school,
    campusSlug,
    today = DEMO_TODAY,
  } = params;

  const v = validateCredentialsFormat(rawEmail, rawPass);
  if (!v.ok) return v;

  // 1. Check 15-Day Free Trial expiry & Post-Grace Force Sign-Out gate first
  if (isSchoolTrialExpired(school, today)) {
    return {
      ok: false,
      error: `The 15-Day Free Trial for ${school.name} has ended. Please activate a paid subscription to sign in.`,
    };
  }
  if (school.status === "Locked" && school.lockoutMode === "force_signout") {
    return {
      ok: false,
      error: `${school.name} subscription is suspended. Sign-in is blocked until payment is restored.`,
    };
  }

  const found = AUTH_USERS.find((u) => u.email.toLowerCase() === v.email);
  if (found && found.role === "superadmin") {
    return {
      ok: false,
      error: "Platform owners must sign in at ilmchain.com/login.",
    };
  }
  if (!found || found.school_id !== school.id || v.pass !== found.passwordHint) {
    return {
      ok: false,
      error: `Invalid email or password for ${school.name}.`,
    };
  }

  // 2. Per-school Enabled Roles guard (e.g. Parent / Accountant / Executive OFF)
  if (!isRoleEnabledForSchool(school, found.role)) {
    return {
      ok: false,
      error: `The ${ROLE_LABELS[found.role]} portal is not enabled for ${school.name}.`,
    };
  }

  // 3. Campus-specific route isolation (/beacons/campus-1/login)
  if (campusSlug) {
    const campus = school.campuses.find(
      (c) => c.slug.toLowerCase() === campusSlug.toLowerCase()
    );
    if (!campus) {
      return {
        ok: false,
        error: `Campus "${campusSlug}" does not exist under ${school.name}.`,
      };
    }
    if (found.campus_id && found.campus_id !== campus.id) {
      return {
        ok: false,
        error: `This account is not assigned to ${campus.name}. Please use your assigned campus login URL.`,
      };
    }
  }

  const originPath = campusSlug
    ? `/${school.slug}/${campusSlug}/login`
    : `/${school.slug}/login`;

  const session: AuthSession = {
    user: {
      id: found.id,
      name: found.name,
      email: found.email,
      phone: found.phone,
      role: found.role,
      school_id: found.school_id,
      campus_id: found.campus_id,
      title: found.title,
    },
    loginOriginPath: originPath,
    keepSignedIn,
    signedInAt: new Date().toISOString(),
  };

  return {
    ok: true,
    session,
    redirectTo: ROLE_HOME_ROUTE[found.role],
  };
}

export function applySchoolBillingOverride(
  schools: School[],
  schoolId: string,
  patch: {
    name?: string;
    status?: BillingState;
    lockoutMode?: LockoutMode;
    trialEndsAt?: string;
    accentColor?: string;
    logoUrl?: string;
  }
): School[] {
  return schools.map((s) => (s.id === schoolId ? { ...s, ...patch } : s));
}
