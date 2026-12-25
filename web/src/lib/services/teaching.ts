/** A teacher's classes and subjects as stored in `profiles.assignment`: "5-A (English, Urdu) · 6-B (Science)". */

export function parseTeachingFromAssignment(assignment: string, classLabels: string[], subjects: string[]): string[] {
  if (!assignment || assignment === "—") return [];
  const picked: string[] = [];
  const parts = assignment.split("·").map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    const m = part.match(/^(.+?)\s*\((.+)\)$/);
    if (!m) continue;
    const cls = m[1]!.trim();
    if (!classLabels.includes(cls)) continue;
    const subs = m[2]!.split(",").map((x) => x.trim()).filter(Boolean);
    for (const sub of subs) {
      if (subjects.includes(sub)) picked.push(`${cls}|${sub}`);
    }
  }
  return [...new Set(picked)].sort();
}

export function formatTeachingAssignment(teaching: string[]): string {
  if (!teaching.length) return "";
  const byCls = new Map<string, string[]>();
  for (const key of teaching) {
    const [cls, sub] = key.split("|");
    if (!cls || !sub) continue;
    const arr = byCls.get(cls) ?? [];
    arr.push(sub);
    byCls.set(cls, arr);
  }
  return Array.from(byCls.entries())
    .map(([cls, subs]) => `${cls} (${subs.join(", ")})`)
    .join(" · ");
}
