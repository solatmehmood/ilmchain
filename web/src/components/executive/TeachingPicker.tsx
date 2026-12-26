"use client";

/** Database mode: pick a class, then tick every subject the teacher takes in it (owner, 2026-12-25). */

import { Select } from "@/components/design/Select";
import React, { useEffect, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { Field } from "@/components/design/kit";
import { formatTeachingAssignment, parseTeachingFromAssignment } from "@/lib/services/teaching";
import { toDbId } from "@/lib/supabase/idMap";

const get = async (url: string) => {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error();
  return res.json();
};

export function TeachingPicker({ campusId, value, onChange }: { campusId: string; value: string; onChange: (assignment: string) => void }) {
  const [list, setList] = useState<{ classes: string[]; subjects: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [cls, setCls] = useState("");

  useEffect(() => {
    let live = true;
    setList(null);
    setFailed(false);
    const id = encodeURIComponent(toDbId(campusId) ?? "");
    Promise.all([get(`/api/schedule?campusId=${id}`), get(`/api/admin/subjects?campusId=${id}`)])
      .then(([schedule, subjects]) => {
        if (!live) return;
        const classes = (schedule.classes as Array<{ label: string }>).map((c) => c.label).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        setList({ classes, subjects: subjects.subjects as string[] });
        setCls(classes[0] ?? "");
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [campusId]);

  const picked = list ? parseTeachingFromAssignment(value, list.classes, list.subjects) : [];
  const toggle = (key: string) => onChange(formatTeachingAssignment(picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key].sort()));

  return (
    <div className="span2 sg-field" style={{ margin: 0 }}>
      <label>Classes And Subjects</label>
      {failed ? (
        <p className="sm muted">Could not load classes. Close and try again.</p>
      ) : !list ? (
        <p className="sm muted">Loading…</p>
      ) : !list.classes.length ? (
        <p className="sm muted">This campus has no classes yet. The School Admin adds them under Classes And Sections.</p>
      ) : (
        <>
          <Field label="Class">
            <Select name="teachClass" id="sg-tp-class" value={cls} onChange={(e) => setCls(e.target.value)}>
              {list.classes.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }} role="group" aria-label={`Subjects in ${cls}`}>
            {list.subjects.map((sub) => {
              const on = picked.includes(`${cls}|${sub}`);
              return (
                <button key={sub} type="button" className={`btn btn-sm ${on ? "btn-primary" : ""}`} aria-pressed={on} onClick={() => toggle(`${cls}|${sub}`)}>
                  {on ? <Icon name="check" size={13} /> : null}
                  {sub}
                </button>
              );
            })}
          </div>
          <p className="sm muted" style={{ marginTop: 8 }}>
            {picked.length ? formatTeachingAssignment(picked) : value || "Nothing selected yet."}
          </p>
        </>
      )}
    </div>
  );
}
