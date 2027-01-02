"use client";

/*
 * Exact DOM port of design-preview/super-admin-locked.html → P['sa-schools'] (final definition),
 * saRows(), openSchool()/renderSchoolDrawer() (billing · modules · campuses tabs),
 * editForm(), 'add-school' drawer and 'delete-school' modal.
 */

import { Select } from "@/components/design/Select";
import { isValidPhone } from "@/lib/utils/phone";
import { MarkPaidForm } from "@/components/super-admin/MarkPaidForm";
import { logoutDay } from "@/lib/config/billing";
import { cycleLabel, feeText, monthlyValue } from "@/lib/config/billing";
import { RESERVED_SLUG_LIST } from "@/lib/config/reservedSlugs";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { BillingState, Campus, EnabledRoles, FeatureKey, LockoutMode, School } from "@/lib/types/domain";
import { FEATURE_CATALOG, useSuperAdmin } from "@/lib/services/superAdminStore";
import { MOCK_SCHOOLS } from "@/lib/services/mockData";
import { apiCampusUsage } from "@/lib/services/superAdminApi";
import { getAppToday } from "@/lib/services/authService";
import { useToast } from "@/components/ui/ToastProvider";
import { downloadCSV } from "@/lib/utils/format";
import { compressImageFile } from "@/lib/utils/imageCompression";
import { Icon } from "@/components/design/Icon";
import { uploadKeys, Badge, DesignDrawer, DesignModal, Field, PageHead, FormError, ModalAsDrawerContext } from "@/components/design/kit";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { enrolledOf } from "@/components/super-admin/studentCount";
import { AddSchoolDrawer, COUNTRIES, PAYMENT_METHODS, RolesSection, Segx, SlugField } from "@/components/super-admin/AddSchoolDrawer";
import { MOD_AFF, MOD_IC, affRoles } from "@/components/design/modIcons";
import { SchoolCrestCell } from "@/components/super-admin/SchoolCrest";
import { SchoolRolesPanel } from "@/components/super-admin/SchoolRolesPanel";
import { DEMO_CREST_SVG, avatarTone, initials } from "@/lib/design/markup";
import { addDays, daysBetween, fdate, monthLabel, usd } from "@/lib/design/charts";

const TODAY = getAppToday();
const DEMO_ID = MOCK_SCHOOLS[0]?.id;
const TOTAL_MODS = FEATURE_CATALOG.length;
const STATUS_LABEL: Record<BillingState, string> = {
  Trial: "15-Day Trial",
  Active: "Active",
  Grace: "Payment Overdue",
  Locked: "Locked",
};
const STATUS_TONE: Record<BillingState, string> = { Trial: "blue", Active: "green", Grace: "amber", Locked: "red" };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fshort = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${d} ${MON[+m - 1]}`;
};
const pad = (n: number) => String(n).padStart(2, "0");
const modCount = (x: School) => FEATURE_CATALOG.filter((f) => x.features[f.key]).length;
const studentsOf = enrolledOf;
const campusModCount = (x: School, c: Campus) =>
  FEATURE_CATALOG.filter((m) => m.key !== "campuses" && x.features[m.key] && c.features[m.key] !== false).length;

/** Short campus code (design c.code): MAIN for a single main campus, else from the campus name. */
function campusCode(c: Campus, i: number) {
  if (c.slug === "main") return "MAIN";
  const part = (c.name.split("—")[1] ?? c.name).trim();
  const w = part.split(/\s+/).filter((x) => /^[A-Za-z]/.test(x));
  if (!w.length) return `C${i + 1}`;
  return (w.length === 1 ? w[0].slice(0, 3) : w.map((x) => x[0]).join("")).toUpperCase().slice(0, 5);
}

type Dr = { id: string; tab: "billing" | "modules" | "campuses" | "roles"; mode: "view" | "edit" };

export function SchoolsBillingView() {
  const router = useRouter();
  const { schools, deletedSchools, editSchool, markSchoolPaid, saveCampus, deleteCampus, softDeleteSchool, restoreSchool, resendCredentials, toggleSchoolFeature } =
    useSuperAdmin();
  const { toast } = useToast();


  const billInfo = (x: School) => {
    const unpaid = (x.invoices || []).filter((i) => !i.paidOn).sort((a, c) => a.issued.localeCompare(c.issued));
    const outstanding = unpaid.reduce((a, i) => a + i.amount, 0);
    const firstDue = unpaid.length ? unpaid[0].issued : null;
    const overdue = firstDue && firstDue < TODAY ? daysBetween(firstDue, TODAY) : 0;
    return { unpaid, outstanding, firstDue, overdue };
  };

  // ---------- filters ----------
  const [saQ, setSaQ] = useState("");
  const [saFilter, setSaFilter] = useState<"all" | BillingState>("all");
  const [saCampType, setSaCampType] = useState<"all" | "single" | "multi">("all");
  const searchRef = useRef<HTMLInputElement | null>(null);

  // ---------- drawers / modals ----------
  const [dr, setDr] = useState<Dr | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  useEffect(() => {
    if (!flashId) return;
    const t = setTimeout(() => setFlashId(null), 1900);
    return () => clearTimeout(t);
  }, [flashId]);
  useEffect(() => {
    if (!highlightId) return;
    const scrollT = setTimeout(() => {
      document
        .querySelector<HTMLTableRowElement>(`tr[data-school-id="${CSS.escape(highlightId)}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
    const clearT = setTimeout(() => setHighlightId(null), 6000);
    return () => {
      clearTimeout(scrollT);
      clearTimeout(clearT);
    };
  }, [highlightId]);
  const [addOpen, setAddOpen] = useState(false);
  const [delId, setDelId] = useState<string | null>(null);
  const [delCampusAsk, setDelCampusAsk] = useState<{ sid: string; cid: string; name: string } | null>(null);
  // What the campus holds, checked before the confirm can be accepted (null = still checking).
  const [delCampusUse, setDelCampusUse] = useState<{ students: number; staff: number } | "error" | null>(null);
  const askDeleteCampus = (x: School, c: Campus) => {
    setDelCampusAsk({ sid: x.id, cid: c.id, name: c.name });
    if (!isSupabaseConfigured()) return setDelCampusUse({ students: c.studentsCount, staff: c.staffCount });
    setDelCampusUse(null);
    apiCampusUsage(x.id, c.id).then(setDelCampusUse, () => setDelCampusUse("error"));
  };
  const [statusAsk, setStatusAsk] = useState<{ id: string; v: BillingState } | null>(null);
  const [editStatusConfirm, setEditStatusConfirm] = useState<null | (() => void)>(null);
  const [statusNote, setStatusNote] = useState("");
  const [statusNotify, setStatusNotify] = useState(true);
  const [campusForm, setCampusForm] = useState<{ sid: string; cid: string | null } | null>(null);
  const openStatusAsk = (x: School, v: BillingState) => {
    setStatusNote("");
    setStatusNotify(true);
    setStatusAsk({ id: x.id, v });
  };

  useEffect(() => {
    const onOpen = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      setDr({ id, tab: "billing", mode: "view" });
      setFlashId(id);
    };
    window.addEventListener("ilm:sa-open-school", onOpen);
    return () => window.removeEventListener("ilm:sa-open-school", onOpen);
  }, []);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("new") === "1") openAdd();
    const openId = p.get("open"), editId = p.get("edit"), hlId = p.get("highlight");
    if (hlId) {
      setSaQ("");
      setSaFilter("all");
      setSaCampType("all");
      setHighlightId(hlId);
    }
    if (openId) {
      setDr({ id: openId, tab: "billing", mode: "view" });
      setFlashId(openId);
    }
    if (editId) setTimeout(() => openEdit(editId), 0);
    const st = p.get("status");
    if (st && ["Trial", "Active", "Grace", "Locked"].includes(st)) setSaFilter(st as BillingState);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target as HTMLElement).closest?.("input,textarea,select")) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const S = schools;
  const cnt = (st: BillingState) => S.filter((x) => x.status === st).length;
  const list = useMemo(() => {
    const q = saQ.trim().toLowerCase();
    return S.filter(
      (x) =>
        (saFilter === "all" || x.status === saFilter) &&
        (saCampType === "all" || (saCampType === "multi" ? x.campuses.length > 1 : x.campuses.length === 1)) &&
        (!q || `${x.name} ${x.city} ${x.country} ${x.principalEmail} ${x.slug}`.toLowerCase().includes(q))
    );
  }, [S, saQ, saFilter, saCampType]);

  const reset = () => {
    setSaQ("");
    setSaFilter("all");
    setSaCampType("all");
  };

  const exportCsv = () => {
    downloadCSV("schools.csv", [
      ["ID", "School", "City", "Country", "Address", "Amount (PKR)", "Billing", "Students", "School owner email", "School owner name", "School owner phone", "Joining date", "Next invoice", "Status", "Modules on"],
      ...list.map((x) => [x.id, x.name, x.city, x.country, x.address || "", x.monthlyFeePKR, cycleLabel(x), enrolledOf(x), x.principalEmail, x.ownerName || "", x.ownerPhone || "", x.createdAt || "", x.nextInvoiceDate, x.status, modCount(x)]),
    ]);
    toast("Report exported", "ok", `schools.csv · ${list.length} row${list.length === 1 ? "" : "s"}`);
  };
  const goFeatures = (id: string) => router.push(`/super-admin/features?school=${id}`);
  const log = (x: School, text: string) => [{ date: TODAY, text, by: "Super Admin" }, ...(x.activityLog || [])];

  function openAdd() {
    setDr(null);
    setAddOpen(true);
  }
  const slugCheck = (v: string, id: string | null) => {
    v = String(v || "").trim();
    if (!v) return "Choose a subdomain for the school portal.";
    if (!/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/.test(v))
      return "Subdomains use 3–48 lowercase letters, numbers or hyphens, and can’t start or end with a hyphen.";
    if (RESERVED_SLUG_LIST.includes(v))
      return `“${v}” is reserved by Ilmchain — choose another subdomain.`;
    if (S.some((s) => s.id !== id && s.slug === v) || deletedSchools.some((d) => d.school.slug === v))
      return `ilmchain.com/${v} is already taken.`;
    return "";
  };

  // ---------- edit school ----------
  const [ef, setEf] = useState<{
    name: string;
    slug: string;
    city: string;
    country: string;
    address: string;
    logoUrl: string;
    admin: string;
    ownerName: string;
    ownerPhone: string;
    amount: number | "";
    cycle: "monthly" | "yearly";
    status: BillingState;
    lockoutMode: LockoutMode;
    students: number | "";
    slugTouched: boolean;
    method: string;
    roles: EnabledRoles;
  } | null>(null);
  const [editErr, setEditErr] = useState("");
  const [editTouched, setEditTouched] = useState(false);
  const editSource = (x: School) => ({
    name: x.name,
    slug: x.slug,
    city: x.city,
    country: x.country,
    address: x.address || "",
    logoUrl: x.logoUrl || "",
    admin: x.principalEmail,
    ownerName: x.ownerName ?? "",
    ownerPhone: x.ownerPhone ?? "",
    amount: x.monthlyFeePKR as number | "",
    cycle: x.billingCycle ?? "monthly",
    status: x.status,
    lockoutMode: x.lockoutMode || "blur",
    // Supabase: the editable figure is the typed approximation; enrolled students are shown read-only.
    students: (isSupabaseConfigured() ? x.expectedStudents ?? "" : studentsOf(x)) as number | "",
    slugTouched: false,
    method: x.paymentMethod || "",
    roles: { ...x.enabledRoles },
  });
  const drSchool = dr ? S.find((s) => s.id === dr.id) ?? null : null;
  const editChanges = () => {
    if (!ef || !drSchool) return [] as string[];
    const src = editSource(drSchool);
    const labels: Record<string, string> = {
      name: "Name",
      slug: "Subdomain",
      city: "City",
      country: "Country",
      address: "Address",
      logoUrl: "School logo",
      admin: "School owner email",
      ownerName: "School owner name",
      ownerPhone: "School owner phone",
      amount: "Amount", cycle: "Billing",
      status: "Billing status",
      lockoutMode: "Lockout mode",
      students: "Students (approx.)",
      method: "Payment method",
    };
    const ch = Object.keys(labels).filter(
      (k) => String((ef as Record<string, unknown>)[k] ?? "").trim() !== String((src as Record<string, unknown>)[k] ?? "")
    ).map((k) => labels[k]);
    if (src.roles.group !== ef.roles.group || src.roles.accountant !== ef.roles.accountant || src.roles.parent !== ef.roles.parent)
      ch.push("Enabled roles");
    return ch;
  };
  const onEditLogoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const r = await compressImageFile(file, "school-logo");
      setEf((cur) => (cur ? { ...cur, logoUrl: r.dataUrl } : cur));
      setEditTouched(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not read that logo image.", "error");
    }
  };
  const [discardAsk, setDiscardAsk] = useState<null | (() => void)>(null);
  const openEdit = (id: string) => {
    const x = S.find((s) => s.id === id);
    if (!x) return;
    setEf(editSource(x));
    setEditErr("");
    setEditTouched(false);
    setDr((cur) => (cur && cur.id === id ? { ...cur, mode: "edit" } : { id, tab: "billing", mode: "edit" }));
  };
  useEffect(() => {
    if (dr?.mode !== "edit") return;
    const t = setTimeout(() => document.querySelector<HTMLInputElement>("#edit-school-form input[name=name]")?.focus(), 220);
    return () => clearTimeout(t);
  }, [dr?.mode]);
  const leaveEdit = (then: () => void) => {
    if (dr?.mode === "edit" && editChanges().length) setDiscardAsk(() => then);
    else then();
  };
  const [editEmailConfirm, setEditEmailConfirm] = useState<null | (() => void)>(null);
  // One source of truth for what blocks Save: shown live in the footer and again when Save is pressed.
  const editProblem = (): string => {
    const x = drSchool;
    if (!x || !ef) return "";
    if (!ef.name.trim() || !ef.city.trim()) return "School name and city are required.";
    if (ef.amount === "" || !(Number.isInteger(+ef.amount) && +ef.amount >= 0 && +ef.amount <= 100_000_000))
      return "Enter the amount the school pays, in whole rupees.";
    if (!/^\S+@\S+\.\S+$/.test(ef.admin.trim())) return "Enter a valid school owner email address.";
    // Schools created without these may stay empty; once entered they cannot be cleared.
    if (!ef.ownerName.trim() && x.ownerName) return "Enter the school owner name.";
    if ((!ef.ownerPhone.trim() && x.ownerPhone) || !isValidPhone(ef.ownerPhone.trim())) return "Enter a valid school owner phone number.";
    // Supabase: the approximation is optional (empty = not provided); mock mode keeps the required total.
    const stuEmpty = ef.students === "";
    if (stuEmpty && !isSupabaseConfigured()) return "Students (approx.) is required.";
    if (!stuEmpty && !Number.isInteger(+ef.students)) return "Students (approx.) must be a whole number.";
    if (!stuEmpty && !(+ef.students >= 0 && +ef.students <= 1_000_000))
      return "Students (approx.) must be a whole number from 0 to 1,000,000.";
    if (S.some((s) => s.id !== x.id && s.name.toLowerCase() === ef.name.trim().toLowerCase()))
      return "Another school already uses this name.";
    return slugCheck(ef.slug, x.id);
  };
  const editLive = editTouched ? editProblem() : "";
  const submitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const x = drSchool;
    if (!x || !ef) return;
    const problem = editProblem();
    if (problem) return setEditErr(problem);
    const ch = editChanges();
    if (!ch.length) {
      toast("No changes to save", "info", "Change a field first — Save becomes active as soon as something is different.");
      return;
    }
    const applyEditSave = async () => {
      const features = { ...x.features, students: true };
      const saved = editSchool(x.id, {
        name: ef.name.trim(),
        slug: ef.slug.trim(),
        city: ef.city.trim(),
        country: ef.country,
        address: ef.address.trim(), // "" clears the stored address
        logoUrl: ef.logoUrl || undefined,
        principalEmail: ef.admin.trim(),
        ...(ef.ownerName.trim() !== (x.ownerName ?? "") ? { ownerName: ef.ownerName.trim() } : {}),
        ...(ef.ownerPhone.trim() !== (x.ownerPhone ?? "") ? { ownerPhone: ef.ownerPhone.trim() } : {}),
        monthlyFeePKR: +ef.amount,
        billingCycle: ef.cycle,
        ...(isSupabaseConfigured()
          ? { expectedStudents: ef.students === "" ? undefined : +ef.students } // empty clears the stored value
          : { studentsCount: +ef.students }),
        paymentMethod: ef.method,
        enabledRoles: { ...ef.roles, admin: true, teacher: true },
        features,
        activityLog: log(x, `Details updated · ${ch.map((c) => c.toLowerCase()).join(", ")}`),
      });
      setDr({ id: x.id, tab: dr?.tab ?? "billing", mode: "view" });
      if (await saved) toast("School details saved", "ok", `${ef.name.trim()} · ${ch.join(" · ")}`);
    };
    const proceed = () => {
      if (ef.status !== x.status) setEditStatusConfirm(() => applyEditSave);
      else void applyEditSave();
    };
    // The principal login email changes with the school's admin email: confirm first (Supabase mode only).
    if (isSupabaseConfigured() && ef.admin.trim().toLowerCase() !== x.principalEmail.toLowerCase()) {
      setEditEmailConfirm(() => proceed);
      return;
    }
    proceed();
  };

  // ---------- delete ----------
  const delSchool = delId ? S.find((s) => s.id === delId) ?? null : null;
  const [delReason, setDelReason] = useState("");
  const openDelete = (id: string) => {
    if (id === DEMO_ID) return;
    setDelId(id);
    setDelReason("");
  };
  const submitDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delSchool) return;
    const gone = delSchool;
    setDelId(null);
    setDr(null);
    if (!(await softDeleteSchool(gone.id, delReason))) return;
    toast(`${gone.name} moved to Deleted Schools`, "ok", `Restorable until ${fdate(addDays(TODAY, 30))}.`, {
      label: "Undo",
      icon: "undo",
      onClick: () => {
        void restoreSchool(gone.id).then((ok) => ok && toast(`${gone.name} restored`, "ok"));
      },
    });
  };
  const savingCampus = useRef(false);
  const confirmDeleteCampus = () => {
    if (!delCampusAsk) return;
    const x = S.find((s) => s.id === delCampusAsk.sid);
    if (!x || x.campuses.length <= 1) {
      setDelCampusAsk(null);
      return;
    }
    if (!delCampusUse || delCampusUse === "error" || delCampusUse.students > 0) return;
    const gone = delCampusAsk;
    setDelCampusAsk(null);
    void deleteCampus(x.id, gone.cid).then((ok) => {
      if (!ok) return;
      editSchool(x.id, { activityLog: log(x, `Campus deleted · ${gone.name}`) });
      toast(`Campus deleted`, "ok", `${gone.name} removed from ${x.name}.`);
    });
  };

  // ---------- status ----------
  const confirmStatus = async () => {
    if (!statusAsk) return;
    const x = S.find((s) => s.id === statusAsk.id);
    if (!x) return;
    const prev = x.status, st = statusAsk.v;
    const noteClean = statusNote.trim();
    const patch: Partial<School> = {
      status: st,
      activityLog: log(
        x,
        `Billing status changed: ${STATUS_LABEL[prev]} → ${STATUS_LABEL[st]}${noteClean ? ` · ${noteClean}` : ""}`
      ),
    };
    setStatusAsk(null);
    if (!(await editSchool(x.id, patch, { statusNote: noteClean || undefined, notifyPrincipal: statusNotify }))) return;
    const T: Record<string, [string, "ok" | "warn" | "locked", string]> = {
      Active: ["School unlocked", "ok", `${x.name} can sign in again unless a payment is overdue.`],
      Grace: ["Payment overdue", "warn", `${x.name} has a payment overdue.`],
      Locked: ["School locked", "locked", `All users at ${x.name} are signed out until you unlock it.`],
      Trial: ["Trial started", "ok", `${x.name} is on a 15-day trial.`],
    };
    const t = T[st];
    toast(t[0], t[1], t[2], {
      label: "Undo",
      icon: "undo",
      onClick: () => {
        void editSchool(x.id, { status: prev }, { notifyPrincipal: statusNotify }).then((ok) => ok && toast("Change undone", "info", `${x.name} is ${STATUS_LABEL[prev]} again.`));
      },
    });
  };

  const markPaid = (x: School, invIds: string[]) => {
    const invoices = (x.invoices || []).map((i) => (invIds.includes(i.id) ? { ...i, paidOn: TODAY } : i));
    const paid = invoices.filter((i) => invIds.includes(i.id));
    const amt = paid.reduce((a, i) => a + i.amount, 0);
    const label = paid.length === 1 ? paid[0].id : `${paid.length} invoices`;
    const allPaid = invoices.every((i) => i.paidOn);
    editSchool(x.id, {
      invoices,
      status: allPaid && x.status !== "Active" ? "Active" : x.status,
      activityLog: log(x, `${label} marked paid · ${usd(amt)}`),
    });
    toast(allPaid && x.status !== "Active" ? `${label} paid — ${x.name} is Active again.` : `${label} marked paid.`, "ok");
  };

  const toggleModule = (x: School, k: FeatureKey) => {
    const m = FEATURE_CATALOG.find((f) => f.key === k)!;
    if (k === "students" && x.features[k]) return toast(`${m.name} is required`, "info", "The school needs it to add students, so it cannot be switched off.");
    const v = !x.features[k];
    toggleSchoolFeature(x.id, k);
    const n = modCount(x) + (v ? 1 : -1);
    toast(
      `${m.name} turned ${v ? "on" : "off"}`,
      v ? "ok" : "warn",
      `${x.name} · ${n} of ${TOTAL_MODS} modules on. ${v ? "Now visible" : "Now hidden"} — ${MOD_AFF[k]}.`,
      {
        label: "Undo",
        onClick: () => {
          toggleSchoolFeature(x.id, k);
          toast("Change undone", "info", `${m.name} is ${v ? "off" : "on"} again for ${x.name}.`);
        },
      }
    );
  };

  // ---------- campus form ----------
  const [cf, setCf] = useState({ name: "", code: "", area: "", head: "" });
  const [cfErr, setCfErr] = useState("");
  const openCampus = (sid: string, cid: string | null) => {
    const x = S.find((s) => s.id === sid);
    if (!x) return;
    const c = cid ? x.campuses.find((k) => k.id === cid) : null;
    setCf(
      c
        ? { name: c.name, code: (c.slug || "").toUpperCase().slice(0, 5), area: c.city, head: c.headName === "To be assigned" ? "" : c.headName }
        : { name: `Campus ${x.campuses.length + 1}`, code: `C${x.campuses.length + 1}`, area: x.city, head: "" }
    );
    setCfErr("");
    setCampusForm({ sid, cid });
  };
  const submitCampus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campusForm) return;
    const x = S.find((s) => s.id === campusForm.sid);
    if (!x) return;
    if (!cf.name.trim() || !cf.area.trim()) return setCfErr("Enter a campus name and its area or address.");
    if (!campusForm.cid && !/^[A-Za-z0-9]{2,5}$/.test(cf.code.trim())) return setCfErr("Short code must be 2–5 letters or numbers.");
    if (savingCampus.current) return;
    let saved = true;
    savingCampus.current = true;
    if (campusForm.cid) {
      const existing = x.campuses.find((c) => c.id === campusForm.cid);
      if (existing) {
        saved = await saveCampus(
          x.id,
          { ...existing, name: cf.name.trim(), city: cf.area.trim(), headName: cf.head.trim() || "To be assigned" },
          "edit"
        );
      }
    } else {
      saved = await saveCampus(
        x.id,
        {
          id: `${x.id}-C${Date.now()}`,
          school_id: x.id,
          slug: cf.code.trim().toLowerCase(),
          name: cf.name.trim(),
          city: cf.area.trim(),
          headName: cf.head.trim() || "To be assigned",
          studentsCount: 0,
          staffCount: 0,
          features: {},
        },
        "add"
      );
    }
    savingCampus.current = false;
    if (!saved) return setCfErr("The campus was not saved.");
    editSchool(x.id, {
      activityLog: log(x, campusForm.cid ? `Campus updated · ${cf.name.trim()}` : `Campus added · ${cf.name.trim()}`),
    });
    setCampusForm(null);
    toast(campusForm.cid ? "Campus saved" : "Campus added", "ok", `${cf.name.trim()} · ${x.name}.`);
  };

  // ---------- drawer tab ink ----------
  const tabsRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const on = tabsRef.current?.querySelector<HTMLElement>(".dtab.on");
    const ink = tabsRef.current?.querySelector<HTMLElement>(".dtab-ink");
    if (!on || !ink) return;
    ink.style.left = on.offsetLeft + "px";
    ink.style.width = on.offsetWidth + "px";
  });

  const total = S.reduce((a, x) => a + monthlyValue(x), 0);

  // ---------- render helpers ----------
  const [payFor, setPayFor] = useState<School | null>(null);

  const row = (x: School) => {
    const b = billInfo(x),
      locked = x.status === "Locked",
      stu = enrolledOf(x);
    const note = locked ? (
      <span className="bill-note red">
        <Icon name="lock" size={12} />
        {x.manualLock ? "Locked by you" : "Payment overdue"}
      </span>
    ) : b.overdue ? (
      <span className="bill-note amber">
        <Icon name="alert" size={12} />
        {usd(b.outstanding)} overdue {b.overdue}d
      </span>
    ) : isSupabaseConfigured() ? (
      <span className={`bill-note ${x.status === "Active" ? "ok" : "amber"}`}>
        <Icon name={x.status === "Active" ? "check-circle" : "clock"} size={12} />
        {x.status === "Grace" ? `Sign-out ${fdate(logoutDay(x.nextInvoiceDate))}` : x.status}
      </span>
    ) : (
      <span className="bill-note ok">
        <Icon name="check-circle" size={12} />
        Paid up
      </span>
    );
    return (
      <tr
        key={x.id}
        data-school-id={x.id}
        className={`clickable ${locked ? "tr-locked" : ""} ${flashId === x.id ? "tr-flash" : ""} ${highlightId === x.id ? "tr-highlight" : ""}`}
        tabIndex={0}
        aria-label={`Open ${x.name}`}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
          e.preventDefault();
          setDr({ id: x.id, tab: "billing", mode: "view" });
        }}
        onClick={(e) => {
          if (highlightId === x.id) setHighlightId(null);
          if ((e.target as Element).closest("button, a, input, select")) return;
          setDr({ id: x.id, tab: "billing", mode: "view" });
        }}
      >
        <td className="sc-school">
          <div className="person">
            <SchoolCrestCell x={x} />
            <div style={{ minWidth: 0 }}>
              <div className="cell-title">{x.name}</div>
              <div className="cell-sub mono dom-sub">
                <Icon name="globe" size={12} />
                ilmchain.com/{x.slug}
              </div>
            </div>
          </div>
        </td>
        <td className="plan-cell nw" data-label="Fee">
          <span className="num strong">{feeText(x)}</span>
        </td>
        <td className="nw" data-label="Students">
          <span className="num strong">{stu.toLocaleString("en-US")}</span>
        </td>
        <td className="nw" data-label="Campuses">
          <span className="num strong">{x.campuses.length}</span>
          <span className="cell-sub">{x.campuses.length > 1 ? "Multi-campus" : "Single campus"}</span>
        </td>
        <td className="nw sc-join" data-label="Joining Date">
          {x.createdAt ? fdate(x.createdAt) : "—"}
        </td>
        <td className="nw" data-label="Next Invoice">
          <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
            {fdate(x.nextInvoiceDate)}
          </span>
          {note}
        </td>
        <td data-label="Status">
          <Badge kind={STATUS_TONE[x.status]}>{STATUS_LABEL[x.status]}</Badge>
        </td>
        <td className="r sc-act">
          <div className="act-cell">
            <button
              className="btn btn-sm"
              onClick={() => goFeatures(x.id)}
              title="Manage modules"
              aria-label={`Manage modules for ${x.name}`}
            >
              <Icon name="toggle" size={14} />
              <span className="mod-n">
                {modCount(x)}/{TOTAL_MODS}
              </span>
            </button>
            <button className="icon-btn" onClick={() => openEdit(x.id)} title="Edit school" aria-label={`Edit ${x.name}`}>
              <Icon name="edit" />
            </button>
            {x.id === DEMO_ID ? (
              <span
                className="icon-btn danger is-disabled"
                title="The demo tenant is used by the other roles and can’t be deleted"
                aria-label="Delete unavailable for the demo tenant"
                role="img"
              >
                <Icon name="trash" />
              </span>
            ) : (
              <button
                className="icon-btn danger"
                onClick={() => openDelete(x.id)}
                title="Delete school"
                aria-label={`Delete ${x.name}`}
              >
                <Icon name="trash" />
              </button>
            )}
          </div>
        </td>
      </tr>
    );
  };

  const [resending, setResending] = useState(false);
  const resendCreds = async (x: School) => {
    setResending(true);
    try {
      const st = await resendCredentials(x.id);
      if (st === "failed") toast("Credentials email could not be sent", "error", "Check the school owner email address and try again.");
      else if (st === "queued") toast("Credentials email queued", "info", `Delivery to ${x.principalEmail} is pending.`);
      else toast("Credentials email sent", "ok", `A new temporary password was sent to ${x.principalEmail}.`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not resend the credentials email.", "error");
    } finally {
      setResending(false);
    }
  };
  const billingPanel = (x: School) => {
    const b = billInfo(x);
    const stu = enrolledOf(x);
    const inv = (x.invoices || []).slice().sort((a, c) => c.issued.localeCompare(a.issued));
    return (
      <>
        {x.credentialsBounce ? (
          <div className="drawer-banner locked">
            <Icon name="mail" size={18} />
            <div>
              <b>Credentials email bounced</b>
              The login details sent to {x.principalEmail} did not arrive{x.credentialsBounce.reason ? ` (${x.credentialsBounce.reason})` : ""}.
              Resending issues a new temporary password.
              <div className="mt-s">
                <button type="button" className="btn btn-sm" disabled={resending} onClick={() => resendCreds(x)}>
                  <Icon name="mail" size={14} />
                  Resend credentials
                </button>
              </div>
            </div>
          </div>
        ) : null}
        {x.status === "Locked" ? (
          <div className="drawer-banner locked">
            <Icon name="lock" size={18} />
            <div>
              <b>{x.manualLock ? "Locked by you" : "Signed out: payment overdue"}</b>
              Nobody at the school can sign in {x.manualLock ? "until you unlock it." : "until the payment is marked paid."}
            </div>
          </div>
        ) : x.status === "Grace" ? (
          <div className="drawer-banner grace">
            <Icon name="clock" size={18} />
            <div>
              <b>Payment overdue</b>
              Due {fdate(x.nextInvoiceDate)}. Everyone is signed out on {fdate(logoutDay(x.nextInvoiceDate))} unless it is paid.
            </div>
          </div>
        ) : null}
        <section className="dsec">
          <div className="dsec-h">
            <span className="lbl-i">
              <Icon name="shield" size={13} />
              Payment
            </span>
          </div>
          <p className="sm muted">
            {x.onTrial ? "Free trial ends" : "Next payment due"} {fdate(x.nextInvoiceDate)}. Unpaid schools are signed out on{" "}
            {fdate(logoutDay(x.nextInvoiceDate))}.
          </p>
          <div className="row mt-s" style={{ gap: 8 }}>
            <button type="button" className="btn btn-sm btn-primary" data-act="mark-paid" onClick={() => setPayFor(x)}>
              <Icon name="check-circle" size={14} />
              Mark Paid
            </button>
            <button type="button" className="btn btn-sm" onClick={() => openStatusAsk(x, x.manualLock ? "Active" : "Locked")}>
              <Icon name="lock" size={14} />
              {x.manualLock ? "Unlock School" : "Lock School"}
            </button>
          </div>
        </section>
        <section className="dsec">
          <div className="dsec-h">
            <span className="lbl-i">
              <Icon name="box" size={13} />
              Subscription
            </span>
          </div>
          <dl className="kv">
            <dt>Amount</dt>
            <dd className="row" style={{ gap: 10 }}>
              <strong>{feeText(x)}</strong>
              <button className="btn-link sm" onClick={() => openEdit(x.id)}>
                Change price
              </button>
            </dd>
            <dt>Students</dt>
            <dd>
              {stu.toLocaleString("en-US")}
            </dd>
            <dt>Billing cycle</dt>
            <dd>{cycleLabel(x)}</dd>
            <dt>Next payment due</dt>
            <dd>
              {fdate(x.nextInvoiceDate)} · {usd(x.monthlyFeePKR)}
            </dd>
            <dt>Payment method</dt>
            <dd className="row" style={{ gap: 7 }}>
              <Icon name="card" size={14} />
              {x.paymentMethod || "—"}
            </dd>
            <dt>Joining date</dt>
            <dd className="row" style={{ gap: 7 }}>
              <Icon name="calendar" size={14} />
              {x.createdAt ? fdate(x.createdAt) : "—"}
            </dd>
            {x.address ? (
              <>
                <dt>Address</dt>
                <dd className="row" style={{ gap: 7 }}>
                  <Icon name="pin" size={14} />
                  {x.address}
                </dd>
              </>
            ) : null}
            <dt>School owner</dt>
            <dd>{x.ownerName || "—"}</dd>
            <dt>School owner phone</dt>
            <dd>{x.ownerPhone || "—"}</dd>
            <dt>School owner email</dt>
            <dd className="row" style={{ gap: 7 }}>
              <Icon name="mail" size={14} />
              {x.principalEmail}
            </dd>
          </dl>
        </section>
        {isSupabaseConfigured() ? null : (
        <section className="dsec">
          <div className="dsec-h">
            <span className="lbl-i">
              <Icon name="receipt" size={13} />
              Invoices
            </span>
            <span style={{ color: b.outstanding ? "var(--red-tx)" : "var(--muted)" }}>
              {b.outstanding ? `${usd(b.outstanding)} outstanding` : "All paid"}
            </span>
          </div>
          <table className="mini-tbl">
            <tbody>
              {inv.length ? (
                inv.map((i) => {
                  const st = i.paidOn ? "Paid" : i.issued < TODAY ? "Overdue" : "Open";
                  return (
                    <tr key={i.id}>
                      <td className="mono">
                        <span className="row" style={{ gap: 7, flexWrap: "nowrap" }}>
                          <Icon name="file" size={13} />
                          {i.id}
                        </span>
                      </td>
                      <td className="nw">{monthLabel(i.period)}</td>
                      <td className="r strong">{usd(i.amount)}</td>
                      <td className="sec nw">{i.paidOn ? `Paid ${fshort(i.paidOn)}` : `Due ${fshort(i.issued)}`}</td>
                      <td>
                        <Badge kind={st === "Paid" ? "green" : st === "Overdue" ? "red" : "gray"}>{st}</Badge>
                      </td>
                      <td className="r">
                        {i.paidOn ? null : (
                          <button className="btn btn-sm" onClick={() => markPaid(x, [i.id])}>
                            <Icon name="check-circle" size={14} />
                            Mark paid
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td className="muted">First invoice will be issued on {fdate(x.nextInvoiceDate)}.</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
        )}
        <section className="dsec">
          <div className="dsec-h">
            <span className="lbl-i">
              <Icon name="activity" size={13} />
              Activity
            </span>
          </div>
          <ol className="log">
            {(x.activityLog || []).slice(0, 7).map((l, i) => (
              <li key={i}>
                {l.text}
                <span>
                  {fdate(l.date)} · {l.by}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </>
    );
  };

  const modulesPanel = (x: School) => {
    const n = modCount(x);
    return (
      <>
        <div className="row-between mb">
          <div>
            <div className="strong">
              <span>{n}</span> of {TOTAL_MODS} modules enabled
            </div>
            <div className="bar mt-s" style={{ width: 220 }}>
              <span style={{ width: `${(n / TOTAL_MODS) * 100}%` }} />
            </div>
          </div>
          <button className="btn btn-sm" onClick={() => goFeatures(x.id)}>
            Open Feature Toggles <Icon name="chevR" size={14} />
          </button>
        </div>
        <div className="card">
          {FEATURE_CATALOG.map((m) => {
            const on = !!x.features[m.key];
            return (
              <div key={m.key} className={`module-row ${on ? "" : "off"}`}>
                <span className="m-ic t-blue">
                  <Icon name={MOD_IC[m.key] || "grid"} size={17} />
                </span>
                <div className="m-txt">
                  <div className="m-name">
                    {m.name}
                  </div>
                  <div className="m-desc">{m.desc}</div>
                  <div className="m-aff" title={MOD_AFF[m.key]}>
                    <span className="aff-l">Used by</span>
                    {affRoles(MOD_AFF[m.key]).map((r) => (
                      <span key={r} className="aff-c">
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
                <span className={`sw-state ${on ? "on" : ""}`}>{on ? "ON" : "OFF"}</span>
                <button
                  className="switch"
                  role="switch"
                  aria-checked={on}
                  aria-label={`${m.name} for ${x.name}`}
                  onClick={() => toggleModule(x, m.key)}
                />
              </div>
            );
          })}
        </div>
      </>
    );
  };

  const campusPanel = (x: School) => {
    const multi = x.campuses.length > 1;
    const campusMods = FEATURE_CATALOG.length - 1;
    return (
      <section className="dsec">
        <div className="row-between">
          <span className="lbl-i">
            <Icon name={multi ? "layers" : "building"} size={13} />
            {multi ? `Multi-Campus Network · ${x.campuses.length} Campuses` : "Single-Campus School"}
          </span>
          <button className="btn btn-sm btn-primary" onClick={() => openCampus(x.id, null)}>
            <Icon name="plus" size={14} />
            Add Campus
          </button>
        </div>
        <div className="cp-list mt-s">
          {x.campuses.map((c, i) => (
            <div key={c.id} className="cp-item">
              <span className="cp-code sm t-navy">{campusCode(c, i)}</span>
              <div className="cp-i-t">
                <b>{c.name}</b>
                <span>
                  <Icon name="pin" size={11} />
                  {c.city} · <Icon name="user" size={11} />
                  {c.headName}
                </span>
              </div>
              <div className="cp-i-r">
                <div className="row">
                  <Badge kind="green">Active</Badge>
                  <span className="chip">
                    {campusModCount(x, c)}/{campusMods} Modules
                  </span>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn btn-sm" onClick={() => openCampus(x.id, c.id)}>
                    <Icon name="edit" size={13} />
                    Edit
                  </button>
                  <button
                    className={`icon-btn danger${x.campuses.length <= 1 ? " is-disabled" : ""}`}
                    disabled={x.campuses.length <= 1}
                    title={x.campuses.length <= 1 ? "A school must keep at least one campus" : `Delete ${c.name}`}
                    aria-label={`Delete ${c.name}`}
                    onClick={() => askDeleteCampus(x, c)}
                  >
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="row-between mt">
          <span className="sm muted">
            <Icon name="info" size={13} />{" "}
            {multi
              ? "Each campus can switch modules on or off on its own."
              : "Add a second campus any time — the school becomes a multi-campus network."}
          </span>
          {multi ? (
            <button className="btn btn-sm" onClick={() => goFeatures(x.id)}>
              <Icon name="toggle" size={14} />
              Campus Feature Toggles
            </button>
          ) : null}
        </div>
      </section>
    );
  };

  const drawerContent = () => {
    const x = drSchool;
    if (!x || !dr)
      return { titleNode: null as React.ReactNode, title: "", sub: null as React.ReactNode, body: null as React.ReactNode, foot: null as React.ReactNode };
    if (dr.mode === "edit" && ef) {
      const nCh = editChanges().length;
      const eIni = initials(x.name);
      return {
        titleNode: (
          <span className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
            <SchoolCrestCell x={x} />
            <span>Edit school</span>
          </span>
        ),
        title: "Edit school",
        sub: `${x.name} · changes are applied only when you save`,
        body: (
          <form id="edit-school-form" onSubmit={submitEdit} onInput={() => setEditTouched(true)} onClick={(e) => { if ((e.target as Element).closest(".rcard")) setEditTouched(true); }} noValidate>
            <input type="hidden" name="id" value={x.id} />
            <div className="form-grid">
              <div className="form-section">School</div>
              <Field label="School name" req cls="span2" ic="user">
                <input type="text" name="name" value={ef.name} maxLength={120} autoComplete="off" onChange={(e) => setEf({ ...ef, name: e.target.value })} />
              </Field>
              <SlugField
                value={ef.slug}
                onChange={(v) => setEf({ ...ef, slug: v, slugTouched: true })}
                err={slugCheck(ef.slug, x.id)}
                live={editTouched}
                note={
                  ef.slug.trim() && ef.slug.trim() !== x.slug
                    ? `Portal address changes to ilmchain.com/${ef.slug.trim()}. Existing users must use the new link.`
                    : undefined
                }
              />
              <Field label="City" req ic="pin">
                <input type="text" name="city" value={ef.city} maxLength={80} onChange={(e) => setEf({ ...ef, city: e.target.value })} />
              </Field>
              <Field label="Country">
                <Select name="country" value={ef.country} onChange={(e) => setEf({ ...ef, country: e.target.value })}>
                  {(COUNTRIES.includes(ef.country) ? COUNTRIES : [ef.country, ...COUNTRIES]).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="School Address" cls="span2" ic="pin">
                <input
                  type="text"
                  name="address"
                  placeholder="e.g. Plot 14, DHA Phase 6, Karachi"
                  maxLength={240}
                  value={ef.address}
                  onChange={(e) => setEf({ ...ef, address: e.target.value })}
                />
              </Field>
              <div className="field span2">
                <span className="lbl">School Logo</span>
                <div className="row" style={{ gap: 12, alignItems: "center" }}>
                  <span
                    className="crest"
                    style={{
                      width: 44,
                      height: 44,
                      overflow: "hidden",
                      flexShrink: 0,
                      padding: ef.logoUrl ? 3 : undefined,
                      background: ef.logoUrl ? "var(--surface)" : undefined,
                      border: ef.logoUrl ? "1px solid var(--border)" : undefined,
                    }}
                  >
                    {ef.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={ef.logoUrl} alt={ef.name} className="school-logo-img" />
                    ) : (
                      initials(ef.name || x.name)
                    )}
                  </span>
                  <div className="row" style={{ gap: 8 }}>
                    <label {...uploadKeys} className="btn btn-sm" style={{ cursor: "pointer" }}>
                      <Icon name="upload" size={13} />
                      {ef.logoUrl ? "Change Logo" : "Upload Logo"}
                      <input type="file" name="logo" accept="image/*" hidden onChange={onEditLogoPick} />
                    </label>
                    {ef.logoUrl ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          setEf({ ...ef, logoUrl: "" });
                          setEditTouched(true);
                        }}
                      >
                        <Icon name="x" size={13} />
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
              <Field label="School Owner Name" req>
                <input type="text" name="ownerName" maxLength={120} value={ef.ownerName} onChange={(e) => setEf({ ...ef, ownerName: e.target.value })} />
              </Field>
              <Field label="School Owner Phone" req>
                <input type="tel" name="ownerPhone" maxLength={20} value={ef.ownerPhone} onChange={(e) => setEf({ ...ef, ownerPhone: e.target.value })} />
              </Field>
              <Field
                label="School Owner Email"
                req
                cls="span2"
                ic="mail"
                hint="Receives invoices, payment reminders and lockout notices."
              >
                <input type="email" name="admin" value={ef.admin} maxLength={254} onChange={(e) => setEf({ ...ef, admin: e.target.value })} />
              </Field>
              <div className="form-section">Subscription</div>
              <Field label="Amount the school pays (PKR)" req>
                <input type="number" name="amount" min="0" step="1" value={ef.amount}
                  onChange={(e) => setEf({ ...ef, amount: e.target.value === "" ? "" : Number(e.target.value) })} />
              </Field>
              <Field label="Billing">
                <Select name="cycle" value={ef.cycle} onChange={(e) => setEf({ ...ef, cycle: e.target.value as "monthly" | "yearly" })}>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </Select>
              </Field>
              <Field
                label="Students (approx.)"
                req={!isSupabaseConfigured()}
                ic="users"
                hint={
                  <>
                    {isSupabaseConfigured() ? `Enrolled: ${studentsOf(x).toLocaleString("en-US")}. ` : ""}
                  </>
                }
              >
                <input
                  type="number"
                  name="students"
                  min="0"
                  max={1_000_000}
                  step="1"
                  placeholder="e.g. 800"
                  value={ef.students}
                  onChange={(e) => setEf({ ...ef, students: e.target.value === "" ? "" : Number(e.target.value) })}
                />
              </Field>
              <Field label="Payment method" ic="card">
                <Select name="method" value={ef.method} onChange={(e) => setEf({ ...ef, method: e.target.value })}>
                  {ef.method ? null : <option value="">Not set</option>}
                  {(PAYMENT_METHODS.includes(ef.method) || !ef.method ? PAYMENT_METHODS : [ef.method, ...PAYMENT_METHODS]).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
              </Field>
              <RolesSection roles={ef.roles} onChange={(r) => setEf({ ...ef, roles: r })} />
              <FormError msg={editErr} cls="span2" />
            </div>
          </form>
        ),
        foot: (
          <>
            <span className="left dirty-note" id="edit-dirty" hidden={!nCh && !editLive} role="status" style={editLive ? { color: "var(--red-tx)" } : undefined}>
              <Icon name={editLive ? "alert" : "clock"} size={14} />
              <span>{editLive || (nCh ? `${nCh} unsaved change${nCh === 1 ? "" : "s"}` : "")}</span>
            </span>
            <button
              className="btn"
              onClick={() => leaveEdit(() => setDr({ id: x.id, tab: dr.tab, mode: "view" }))}
            >
              <Icon name="x" size={15} />
              Cancel
            </button>
            <button
              className={`btn btn-primary${editTouched && (!nCh || editLive) ? " is-disabled" : ""}`}
              type="submit"
              form="edit-school-form"
              id="edit-save"
              disabled={!editTouched}
              aria-disabled={editTouched ? !nCh || Boolean(editLive) : undefined}
              title={editLive || undefined}
            >
              <Icon name="save" size={15} />
              Save changes
            </button>
          </>
        ),
      };
    }
    const b = billInfo(x), t = dr.tab;
    const vIni = initials(x.name);
    return {
      titleNode: (
        <span className="row" style={{ gap: 12, flexWrap: "nowrap" }}>
          <SchoolCrestCell x={x} />
          <span>{x.name}</span>
          <Badge kind={STATUS_TONE[x.status]}>{STATUS_LABEL[x.status]}</Badge>
        </span>
      ),
      title: x.name,
      sub: (
        <>
          <span className="mono">ilmchain.com/{x.slug}</span> · {x.city}, {x.country} · {x.campuses.length}{" "}
          campus{x.campuses.length === 1 ? "" : "es"}
        </>
      ),
      body: (
        <>
          <div className="dtabs" role="tablist" ref={tabsRef}>
            <button className={`dtab ${t === "billing" ? "on" : ""}`} onClick={() => setDr({ ...dr, tab: "billing" })} role="tab">
              <Icon name="card" size={15} />
              Billing And subscription
            </button>
            <button className={`dtab ${t === "modules" ? "on" : ""}`} onClick={() => setDr({ ...dr, tab: "modules" })} role="tab">
              <Icon name="toggle" size={15} />
              Modules{" "}
              <span className="chip">
                {modCount(x)}/{TOTAL_MODS}
              </span>
            </button>
            <button className={`dtab ${t === "campuses" ? "on" : ""}`} onClick={() => setDr({ ...dr, tab: "campuses" })} role="tab">
              <Icon name="building" size={15} />
              Campuses <span className="chip">{x.campuses.length}</span>
            </button>
            {/* Database mode only: signing in as an account needs real accounts. */}
            {isSupabaseConfigured() ? (
              <button className={`dtab ${t === "roles" ? "on" : ""}`} onClick={() => setDr({ ...dr, tab: "roles" })} role="tab">
                <Icon name="users" size={15} />
                Roles
              </button>
            ) : null}
            <span className="dtab-ink" />
          </div>
          <div id="dpanel">
            {t === "billing" ? billingPanel(x) : t === "campuses" ? campusPanel(x) : t === "roles" ? <SchoolRolesPanel schoolId={x.id} /> : modulesPanel(x)}
          </div>
        </>
      ),
      foot: (
        <>
          {x.id !== DEMO_ID ? (
            <button className="btn btn-ghost left" onClick={() => openDelete(x.id)} style={{ color: "var(--rose)" }}>
              <Icon name="trash" size={15} />
              Delete school
            </button>
          ) : null}
          <button className="btn" onClick={() => setDr(null)}>
            <Icon name="x" size={15} />
            Close
          </button>
          <button className="btn" onClick={() => openEdit(x.id)}>
            <Icon name="edit" size={15} />
            Edit details
          </button>
          {b.outstanding ? (
            <button className="btn btn-primary" onClick={() => markPaid(x, b.unpaid.map((i) => i.id))}>
              <Icon name="card" size={15} />
              Record payment · {usd(b.outstanding)}
            </button>
          ) : null}
        </>
      ),
    };
  };
  const dc = drawerContent();

  const statusSchool = statusAsk ? S.find((s) => s.id === statusAsk.id) ?? null : null;
  const campusSchool = campusForm ? S.find((s) => s.id === campusForm.sid) ?? null : null;

  return (
    <>
      <PageHead
        title="Schools And Billing"
        sub={`Manage ${S.length} registered schools, subscriptions and invoices`}
        actions={
          <>
            <button className="btn" onClick={exportCsv}>
              <Icon name="download" size={15} />
              Export
            </button>
            <button className="btn btn-primary" onClick={openAdd}>
              <Icon name="plus" />
              Add School
            </button>
          </>
        }
      />
      <div className="card">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 10 }}>
          <div className="search">
            <Icon name="search" size={15} />
            <input
              ref={searchRef}
              type="search"
              placeholder="Search schools…"
              value={saQ}
              onChange={(e) => setSaQ(e.target.value)}
              aria-label="Search schools"
            />
          </div>
          <Segx
            opts={[
              ["all", <><Icon name="layers" size={13} />All</>, S.length],
              ["Trial", <><Icon name="clock" size={13} />15-Day Trial</>, cnt("Trial")],
              ["Active", <><Icon name="check-circle" size={13} />Active</>, cnt("Active")],
              ["Grace", <><Icon name="clock" size={13} />Overdue</>, cnt("Grace")],
              ["Locked", <><Icon name="lock" size={13} />Locked</>, cnt("Locked")],
            ]}
            cur={saFilter}
            onPick={(v) => setSaFilter(v as "all" | BillingState)}
          />
          <Select
            className="input"
            style={{ width: "auto", minWidth: 140, height: 34 }}
            value={saCampType}
            onChange={(e) => setSaCampType(e.target.value as "all" | "single" | "multi")}
            aria-label="Filter by campus type"
          >
            <option value="all">All Campuses</option>
            <option value="single">Single Campus</option>
            <option value="multi">Multi-Campus</option>
          </Select>
          <span className="grow" />
          <span className="sm muted" id="sa-count">
            {list.length} of {S.length} schools
          </span>
          <button type="button" className="btn btn-sm" onClick={reset}>
            Reset
          </button>
        </div>
        <div className="table-wrap">
          <table className="table sa-table sa-schools">
            <thead>
              <tr>
                <th>School</th>
                <th>Fee</th>
                <th>Students</th>
                <th>Campuses</th>
                <th>Joining Date</th>
                <th>Next Invoice</th>
                <th>Status</th>
                <th className="r">Modules · Actions</th>
              </tr>
            </thead>
            <tbody id="sa-body">
              {list.length ? (
                list.map(row)
              ) : (
                <tr>
                  <td colSpan={8}>
                    <div className="empty-row">No schools match this search or filter.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* School drawer: view (tabs) or edit */}
      <DesignDrawer
        open={Boolean(dr && drSchool)}
        onClose={() => leaveEdit(() => setDr(null))}
        title={dc.title}
        titleNode={dc.titleNode}
        sub={dc.sub}
        foot={dc.foot}
      >
        {dc.body}
      </DesignDrawer>

      {/* Add school drawer */}
      <AddSchoolDrawer
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={(id) => {
          reset();
          setFlashId(id);
        }}
        onView={(id) => setDr({ id, tab: "billing", mode: "view" })}
      />

      {/* Delete school — centered Yes / No confirmation popup */}
      <ModalAsDrawerContext.Provider value={false}>
        {/* Delete school — compact Yes / No confirmation popup */}
        <DesignModal
          open={Boolean(delSchool)}
          onClose={() => setDelId(null)}
          title="Delete school?"
          sub={delSchool ? delSchool.name : undefined}
          width={420}
          foot={
            <>
              <button type="button" className="btn" onClick={() => setDelId(null)}>
                <Icon name="x" size={15} />
                No
              </button>
              <button
                className="btn btn-danger"
                type="submit"
                form="del-school-form"
                id="del-school-btn"
              >
                <Icon name="trash" size={15} />
                Yes, Delete
              </button>
            </>
          }
        >
          {delSchool ? (
            <form id="del-school-form" onSubmit={submitDelete} noValidate>
              <input type="hidden" name="id" value={delSchool.id} />
              <div className="danger-box">
                <Icon name="alert" size={18} />
                <div>
                  <b>Are you sure you want to delete {delSchool.name}?</b>
                  <p className="sm muted mt-s" style={{ marginBottom: 0 }}>
                    It will move to Deleted Schools and can be restored within 30 days.
                  </p>
                </div>
              </div>
              <div className="field mt">
                <span className="lbl">Reason (optional)</span>
                <Select name="reason" value={delReason} onChange={(e) => setDelReason(e.target.value)}>
                  <option value="">No reason given</option>
                  {[
                    "Contract ended",
                    "School closed",
                    "Moved to another provider",
                    "Duplicate tenant created by mistake",
                    "Non-payment",
                    "Other",
                  ].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </div>
            </form>
          ) : null}
        </DesignModal>

        {/* Delete campus — shared centered Yes / No confirmation popup */}
        {(() => {
          const use = delCampusUse && delCampusUse !== "error" ? delCampusUse : null;
          const blocked = !use || use.students > 0;
          const school = delCampusAsk ? S.find((s) => s.id === delCampusAsk.sid) : undefined;
          const staffNote =
            use && use.staff > 0
              ? ` ${use.staff.toLocaleString("en-US")} staff account${use.staff === 1 ? " is" : "s are"} linked to this campus: school admins move to another campus of ${school?.name ?? "the school"}; any other staff are unlinked and must be assigned to a campus again.`
              : "";
          return (
            <ConfirmPopup
              open={Boolean(delCampusAsk)}
              onClose={() => setDelCampusAsk(null)}
              onConfirm={confirmDeleteCampus}
              confirmDisabled={blocked}
              cancelLabel={blocked ? "Close" : "No"}
              title="Delete campus?"
              sub={delCampusAsk ? delCampusAsk.name : undefined}
              heading={
                !delCampusAsk
                  ? ""
                  : use && use.students > 0
                    ? `${delCampusAsk.name} cannot be deleted`
                    : `Are you sure you want to delete ${delCampusAsk.name}?`
              }
              description={
                delCampusUse === "error"
                  ? "Could not check what this campus holds. Close this and try again."
                  : !use
                    ? "Checking students and staff on this campus…"
                    : use.students > 0
                      ? `This campus has ${use.students.toLocaleString("en-US")} student${use.students === 1 ? "" : "s"}. Move or remove them first, then delete the campus.`
                      : `This campus has no students and will be removed from the school. Its classes, fee records, attendance, exams, expenses, payroll and other campus records will be permanently deleted with it. Any remaining campuses stay active.${staffNote}`
              }
            />
          );
        })()}
      </ModalAsDrawerContext.Provider>

      {payFor ? (
        <MarkPaidForm
          key={payFor.id}
          school={payFor}
          onClose={() => setPayFor(null)}
          onSave={async (p) => {
            const ok = await markSchoolPaid(payFor.id, p);
            if (ok) toast("Payment recorded", "ok", `${payFor.name}: ${usd(p.amount_pkr)} saved to Payment History.`);
            return ok;
          }}
        />
      ) : null}

      {/* Billing status change — compact centered Yes / No confirmation popup */}
      <ModalAsDrawerContext.Provider value={false}>
        <DesignModal
          open={Boolean(statusSchool && statusAsk)}
          onClose={() => setStatusAsk(null)}
          title="Change Billing Status?"
          sub={statusSchool ? statusSchool.name : undefined}
          width={420}
          foot={
            <>
              <button type="button" className="btn" onClick={() => setStatusAsk(null)}>
                <Icon name="x" size={15} />
                No
              </button>
              <button
                type="button"
                className={`btn ${statusAsk?.v === "Locked" ? "btn-danger" : "btn-primary"}`}
                onClick={confirmStatus}
              >
                <Icon name="check" size={15} />
                Yes
              </button>
            </>
          }
        >
          {statusAsk && statusSchool ? (
            <div className={statusAsk.v === "Locked" ? "danger-box" : "info-box"}>
              <Icon name={statusAsk.v === "Locked" ? "lock" : "info"} size={18} />
              <div>
                <b>
                  Are you sure you want to change {statusSchool.name} from {STATUS_LABEL[statusSchool.status]} to{" "}
                  {STATUS_LABEL[statusAsk.v]}?
                </b>
                <p className="sm muted mt-s" style={{ marginBottom: 0 }}>
                  The school owner ({statusSchool.principalEmail}) will be notified by email.
                </p>
              </div>
            </div>
          ) : null}
        </DesignModal>

        {/* Edit School billing status change — compact centered Yes / No confirmation popup */}
        <DesignModal
          open={Boolean(editStatusConfirm && drSchool && ef)}
          onClose={() => setEditStatusConfirm(null)}
          title="Change Billing Status?"
          sub={drSchool ? drSchool.name : undefined}
          width={420}
          foot={
            <>
              <button type="button" className="btn" onClick={() => setEditStatusConfirm(null)}>
                <Icon name="x" size={15} />
                No
              </button>
              <button
                type="button"
                className={`btn ${ef?.status === "Locked" ? "btn-danger" : "btn-primary"}`}
                onClick={() => {
                  const fn = editStatusConfirm;
                  setEditStatusConfirm(null);
                  fn?.();
                }}
              >
                <Icon name="check" size={15} />
                Yes
              </button>
            </>
          }
        >
          {drSchool && ef ? (
            <div className={ef.status === "Locked" ? "danger-box" : "info-box"}>
              <Icon name={ef.status === "Locked" ? "lock" : "info"} size={18} />
              <div>
                <b>
                  Are you sure you want to change {drSchool.name} from {STATUS_LABEL[drSchool.status]} to{" "}
                  {STATUS_LABEL[ef.status]}?
                </b>
                <p className="sm muted mt-s" style={{ marginBottom: 0 }}>
                  The school owner ({drSchool.principalEmail}) will be notified by email.
                </p>
              </div>
            </div>
          ) : null}
        </DesignModal>
      </ModalAsDrawerContext.Provider>

      {/* Principal email change confirm (login email follows) */}
      <DesignModal
        open={Boolean(editEmailConfirm && drSchool && ef)}
        onClose={() => setEditEmailConfirm(null)}
        title="Change School Owner Email?"
        sub={drSchool ? drSchool.name : undefined}
        width={420}
        foot={
          <>
            <button type="button" className="btn" onClick={() => setEditEmailConfirm(null)}>
              <Icon name="x" size={15} />
              No
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const fn = editEmailConfirm;
                setEditEmailConfirm(null);
                fn?.();
              }}
            >
              <Icon name="check" size={15} />
              Yes
            </button>
          </>
        }
      >
        {drSchool && ef ? (
          <div className="info-box">
            <Icon name="info" size={18} />
            <div>
              <b>
                The school owner sign-in email changes from {drSchool.principalEmail} to {ef.admin.trim()}.
              </b>
              <p className="sm muted mt-s" style={{ marginBottom: 0 }}>
                The school owner must sign in with the new address. No email is sent.
              </p>
            </div>
          </div>
        ) : null}
      </DesignModal>

      {/* Discard edit confirm */}
      <DesignModal
        open={Boolean(discardAsk)}
        onClose={() => setDiscardAsk(null)}
        title="Discard unsaved changes?"
        width={470}
        foot={
          <>
            <button className="btn" onClick={() => setDiscardAsk(null)}>
              <Icon name="edit" size={15} />
              Keep editing
            </button>
            <button
              className="btn btn-danger"
              onClick={() => {
                const fn = discardAsk;
                setDiscardAsk(null);
                fn?.();
                toast("Changes discarded", "info", "Nothing was saved. The school’s details are unchanged.");
              }}
            >
              <Icon name="undo" size={15} />
              Discard changes
            </button>
          </>
        }
      >
        <p className="sec">
          You changed <strong>{editChanges().map((c) => c.toLowerCase()).join(", ")}</strong>
          {drSchool ? ` for ${drSchool.name}` : ""}. If you leave now, these changes won’t be saved.
        </p>
      </DesignModal>

      {/* Campus add/edit */}
      <DesignModal
        open={Boolean(campusSchool)}
        onClose={() => setCampusForm(null)}
        title={campusForm?.cid ? "Edit Campus" : "Add Campus"}
        sub={campusSchool ? `${campusSchool.name} · ilmchain.com/${campusSchool.slug}` : undefined}
        width={560}
        foot={
          <>
            <button className="btn" onClick={() => setCampusForm(null)}>
              <Icon name="x" size={15} />
              Cancel
            </button>
            <button className="btn btn-primary" type="submit" form="campus-form">
              <Icon name={campusForm?.cid ? "save" : "plus"} size={15} />
              {campusForm?.cid ? "Save Campus" : "Add Campus"}
            </button>
          </>
        }
      >
        <form id="campus-form" onSubmit={submitCampus} noValidate>
          <div className="form-grid">
            <Field label="Campus name" req ic="user">
              <input type="text" name="name" value={cf.name} maxLength={120} placeholder="e.g. Clifton Campus" onChange={(e) => setCf({ ...cf, name: e.target.value })} />
            </Field>
            {!campusForm?.cid && <Field label="Short code" req hint="2–5 letters or numbers">
              <input
                type="text"
                name="code"
                value={cf.code}
                maxLength={5}
                placeholder="e.g. CLF"
                style={{ textTransform: "uppercase" }}
                onChange={(e) => setCf({ ...cf, code: e.target.value })}
              />
            </Field>}
            <Field label="Area or address" req cls="span2">
              <input
                type="text"
                name="area"
                value={cf.area}
                maxLength={80}
                placeholder="e.g. Block 5, Clifton, Karachi"
                onChange={(e) => setCf({ ...cf, area: e.target.value })}
              />
            </Field>
            <Field label="Campus principal" hint="Signs in as the Campus Admin for this campus.">
              <input type="text" name="head" value={cf.head} maxLength={120} placeholder="e.g. Ms. Hina Javed" onChange={(e) => setCf({ ...cf, head: e.target.value })} />
            </Field>
            <FormError msg={cfErr} cls="span2" />
          </div>
        </form>
      </DesignModal>
    </>
  );
}
