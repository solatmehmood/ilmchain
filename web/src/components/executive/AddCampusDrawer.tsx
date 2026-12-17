"use client";

/** App-only (database mode): the Principal adds a campus from Campuses Directory. */

import React, { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { DesignDrawer, Field, FormError } from "@/components/design/kit";
import { designToast } from "@/lib/design/toasts";

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);

export function AddCampusDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [err, setErr] = useState("");
  const saving = useRef(false);
  useEffect(() => {
    if (!open) return;
    setName("");
    setCity("");
    setErr("");
  }, [open]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving.current) return;
    if (!name.trim() || !city.trim()) return setErr("Add a campus name and a city.");
    const slug = slugify(name);
    if (slug.length < 3) return setErr("Use at least 3 English letters or numbers in the campus name.");
    saving.current = true;
    try {
      const res = await fetch("/api/executive/campuses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ name: name.trim(), city: city.trim(), slug }),
      });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) return setErr(res.status === 409 ? "A campus with this name already exists." : json?.error ?? "Could not add the campus.");
    } catch {
      return setErr("Could not reach the server. Campus not added.");
    } finally {
      saving.current = false;
    }
    onClose();
    designToast("Campus added", "ok", `${name.trim()}. Assign its School Admin from Staff Directory.`);
    // Full reload: campuses are read with the session by every Executive page.
    setTimeout(() => window.location.reload(), 1500);
  };
  return (
    <DesignDrawer
      open={open}
      onClose={onClose}
      title="Add Campus"
      sub="Create a new campus for your school"
      foot={
        <>
          <button type="button" className="btn" onClick={onClose}>
            <Icon name="x" size={15} />
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" form="gp-add-campus">
            <Icon name="plus" size={15} />
            Add Campus
          </button>
        </>
      }
    >
      <form id="gp-add-campus" noValidate onSubmit={submit}>
        <div className="form-grid">
          <Field label="Campus name" req cls="span2" ic="building">
            <input type="text" value={name} placeholder="e.g. Johar Town Campus" onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="City" req cls="span2">
            <input type="text" value={city} placeholder="e.g. Lahore" onChange={(e) => setCity(e.target.value)} />
          </Field>
          <FormError msg={err} cls="span2" />
        </div>
      </form>
    </DesignDrawer>
  );
}
