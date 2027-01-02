export type SupportEntry = { name: string; role: string; startedAt: string; state: "Active" | "Ended" | "Expired" };

export function supportState(s: { ended_at: string | null; expires_at: string | null }, now = new Date()): SupportEntry["state"] {
  if (s.ended_at) return "Ended";
  return s.expires_at && new Date(s.expires_at) <= now ? "Expired" : "Active";
}
