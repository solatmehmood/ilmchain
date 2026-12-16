"use client";

import React from "react";
import { DesignModal, ModalAsDrawerContext } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";

export interface ConfirmPopupProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  sub?: string;
  heading: React.ReactNode;
  description?: React.ReactNode;
  tone?: "danger" | "info";
  cancelLabel?: string;
  confirmLabel?: string;
  confirmIcon?: string;
  /** Blocks the confirm button (e.g. while a pre-check runs or when the action is not allowed). */
  confirmDisabled?: boolean;
  width?: number;
  children?: React.ReactNode;
}

/**
 * Shared centered Yes / No confirmation popup used consistently across all roles
 * (Super Admin, Executive Principal, School Admin, Accountant, Teacher, Parent).
 */
export function ConfirmPopup({
  open,
  onClose,
  onConfirm,
  title,
  sub,
  heading,
  description,
  tone = "danger",
  cancelLabel = "No",
  confirmLabel = tone === "danger" ? "Yes, Delete" : "Yes",
  confirmIcon = tone === "danger" ? "trash" : "check",
  confirmDisabled = false,
  width = 440,
  children,
}: ConfirmPopupProps) {
  return (
    <ModalAsDrawerContext.Provider value={false}>
      <DesignModal
        open={open}
        onClose={onClose}
        title={title}
        sub={sub}
        width={width}
        foot={
          <>
            <button type="button" className="btn" onClick={onClose}>
              <Icon name="x" size={15} />
              {cancelLabel}
            </button>
            <button
              type="button"
              className={`btn ${tone === "danger" ? "btn-danger" : "btn-primary"}`}
              onClick={onConfirm}
              disabled={confirmDisabled}
            >
              <Icon name={confirmIcon} size={15} />
              {confirmLabel}
            </button>
          </>
        }
      >
        <div className={tone === "danger" ? "danger-box" : "info-box"}>
          <Icon name={tone === "danger" ? "alert" : "info"} size={18} />
          <div>
            <b>{heading}</b>
            {description ? (
              <p className="sm muted mt-s" style={{ marginBottom: 0 }}>
                {description}
              </p>
            ) : null}
          </div>
        </div>
        {children}
      </DesignModal>
    </ModalAsDrawerContext.Provider>
  );
}
