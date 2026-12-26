/** A class cannot sit two papers at the same time. Missing time or length falls back to the form defaults. */
export function sameTime(a: { time?: string | null; dur?: number | null }, b: { time?: string | null; dur?: number | null }): boolean {
  const span = (x: typeof a) => {
    const [h, m] = (x.time || "09:00").split(":").map(Number);
    const start = h! * 60 + m!;
    return [start, start + (x.dur || 20)] as const;
  };
  const [s1, e1] = span(a), [s2, e2] = span(b);
  return s1 < e2 && s2 < e1;
}
