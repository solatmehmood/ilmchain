/**
 * Mock ids (`sch-1`, `cmp-3`) <-> deterministic Supabase UUIDs. The seed (supabase/seed.sql) is generated with the same mapping,
 * so the UI keeps its mock ids while the DB uses uuid columns. Pure functions, safe on client and server.
 */
const PREFIX: Record<string, string> = { sch: "11111111-1111-1111-1111-1111111111", cmp: "22222222-2222-2222-2222-2222222222" };

export function toDbId(mockId: string | null | undefined): string | null {
  if (!mockId) return null;
  const m = /^(sch|cmp)-(\d+)$/.exec(mockId);
  if (!m) return mockId; // already a uuid or an unmapped id
  return PREFIX[m[1]] + m[2].padStart(2, "0");
}

export function fromDbId(dbId: string | null | undefined): string | null {
  if (!dbId) return null;
  for (const [kind, prefix] of Object.entries(PREFIX)) {
    if (dbId.startsWith(prefix)) return `${kind}-${parseInt(dbId.slice(prefix.length), 10)}`;
  }
  return dbId;
}
