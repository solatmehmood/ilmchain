"use client";

import { uploadKeys } from "@/components/design/kit";
import React, { useEffect, useState } from "react";
import { Camera, LogOut, ShieldCheck } from "lucide-react";
import { ROLE_LABELS } from "@/lib/services/authService";
import { getInitials } from "@/lib/utils/format";
import { compressImageFile, formatBytes } from "@/lib/utils/imageCompression";
import { useAuth } from "@/components/auth/AuthProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { useToast } from "@/components/ui/ToastProvider";

export interface ProfileDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function ProfileDrawer({ open, onClose }: ProfileDrawerProps) {
  const { session, activeSchool, updateProfileSelf, signOut } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (session && open) {
      setName(session.user.name);
      setPhone(session.user.phone);
      setAvatarUrl(session.user.avatarUrl);
    }
  }, [open, session]);

  if (!session) return null;

  const assignedCampus =
    session.user.role === "superadmin"
      ? "Platform-Wide"
      : !session.user.campus_id
      ? "All Campuses"
      : activeSchool?.campuses.find((c) => c.id === session.user.campus_id)
          ?.name ?? session.user.campus_id;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const result = await compressImageFile(file, "avatar");
      setAvatarUrl(result.dataUrl);
      toast(
        `Photo compressed (${formatBytes(result.originalBytes)} → ${formatBytes(result.compressedBytes)}).`,
        "ok"
      );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not compress image.",
        "error"
      );
    }
  };

  const handleSave = () => {
    if (!name.trim()) {
      toast("Full Name is required.", "error");
      return;
    }
    updateProfileSelf({
      name,
      phone,
      avatarUrl,
    });
    onClose();
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="My Profile"
      subtitle="Update your display name, contact number, or avatar photo."
      footer={
        <>
          <Button
            variant="danger"
            onClick={() => {
              onClose();
              signOut();
            }}
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSave}>Save Profile</Button>
          </div>
        </>
      }
    >
      <div className="space-y-5">
        {/* Avatar Picker */}
        <div className="flex items-center gap-4 rounded-xl border border-line bg-fill-2 p-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={name || session.user.name}
              className="h-14 w-14 rounded-xl object-cover shadow-sg-xs"
            />
          ) : (
            <div
              className="grid h-14 w-14 shrink-0 place-items-center rounded-xl font-display text-[17px] font-extrabold text-white shadow-sg-xs"
              style={{
                backgroundColor:
                  session.user.role === "superadmin"
                    ? "var(--navy)"
                    : activeSchool?.accentColor || "var(--navy)",
              }}
            >
              {getInitials(name || session.user.name)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-[15px] font-bold text-ink">
              {name || session.user.name}
            </div>
            <div className="truncate text-[12px] text-ink-muted">
              {session.user.title}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label {...uploadKeys} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-line-2 bg-surface px-2.5 py-1 text-[12px] font-semibold text-ink transition hover:border-brand hover:text-brand">
                <Camera className="h-3.5 w-3.5" />
                <span>Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              {avatarUrl ? (
                <button
                  type="button"
                  onClick={() => setAvatarUrl(undefined)}
                  className="text-[12px] font-semibold text-ink-muted hover:text-rose-700"
                >
                  Remove
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Editable Self-Service Fields */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="sg-drawer-name"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              Full Name
            </label>
            <input
              id="sg-drawer-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sg-modal-input"
              placeholder="Your full name"
            />
          </div>
          <div>
            <label
              htmlFor="sg-drawer-phone"
              className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
            >
              Contact Phone
            </label>
            <input
              id="sg-drawer-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="sg-modal-input"
              placeholder="+92 300 000 0000"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="sg-drawer-email"
            className="mb-1.5 block text-[13px] font-medium text-[var(--btn-text)]"
          >
            Login Email (Read-Only)
          </label>
          <input
            id="sg-drawer-email"
            type="email"
            value={session.user.email}
            readOnly
            disabled
            className="sg-modal-input cursor-not-allowed opacity-70"
          />
        </div>

        {/* Locked Tenant & Role Boundary Badges */}
        <div className="rounded-xl border border-line bg-fill-2 p-4">
          <div className="mb-2 flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5 text-navy" />
            Locked Role &amp; Campus Boundaries
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="navy">Role: {ROLE_LABELS[session.user.role]}</Badge>
            <Badge tone="blue">
              School: {activeSchool?.name ?? "Ilmchain Platform"}
            </Badge>
            <Badge tone="gray">Campus: {assignedCampus}</Badge>
          </div>
        </div>
      </div>
    </Drawer>
  );
}
