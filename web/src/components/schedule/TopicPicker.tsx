"use client";

import React from "react";
import { useSchedule } from "@/lib/services/scheduleStore";

/** Under the test form's "Syllabus topics" box: lists the syllabus topics of the chosen class and subject; a click adds or removes
 *  the topic title in the text. Renders nothing when that class subject has no syllabus, so the free-text box works as before. */
export function TopicPicker({ className, subject, value, onChange }: { className: string; subject: string; value: string; onChange: (next: string) => void }) {
  const S = useSchedule();
  const cls = S.classes.find((c) => c.label === className);
  const cs = cls ? S.classSubjects.find((s) => s.classId === cls.id && s.subject.toLowerCase() === subject.toLowerCase()) : undefined;
  const topics = cs ? S.topics.filter((t) => t.classSubjectId === cs.id).sort((a, b) => a.position - b.position) : [];
  if (!topics.length) return null;
  const chosen = value.split(",").map((x) => x.trim()).filter(Boolean);
  const toggle = (title: string) => {
    const has = chosen.includes(title);
    onChange((has ? chosen.filter((x) => x !== title) : [...chosen, title]).join(", "));
  };
  return (
    <div className="mt-s" role="group" aria-label="Pick topics from the syllabus">
      <div className="sm muted" style={{ marginBottom: 6 }}>Pick from the {subject} syllabus</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {topics.map((t) => {
          const on = chosen.includes(t.title);
          return (
            <button key={t.id} type="button" className={`btn btn-sm${on ? " btn-primary" : ""}`} aria-pressed={on} onClick={() => toggle(t.title)}>
              {t.title}
            </button>
          );
        })}
      </div>
    </div>
  );
}
