import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { EVENT_TYPES, type CalendarEvent } from "@/lib/calendar/offDays";

export type { CalendarEvent };

const TYPES = new Set<string>(EVENT_TYPES);

/**
 * The campus calendar the School Admin keeps (stored with their screen data). Only the dated entries leave this
 * function: the rest of that record is private. The JSON is client-written, so every field is checked.
 */
export async function campusEvents(schoolId: string, campusId: string): Promise<CalendarEvent[]> {
  const { data } = await createSupabaseAdminClient().from("platform_settings").select("value").eq("key", `ui:admin:${schoolId}:${campusId}`).maybeSingle();
  const admin = (data?.value as { admin?: { events?: unknown; delEvents?: unknown } } | null)?.admin;
  const gone = new Set(Array.isArray(admin?.delEvents) ? admin.delEvents : []);
  return (Array.isArray(admin?.events) ? (admin.events as Array<Partial<CalendarEvent> | null>) : [])
    .filter((e): e is CalendarEvent => !!e && typeof e.id === "string" && !gone.has(e.id) && typeof e.title === "string" && typeof e.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && TYPES.has(e.type ?? ""))
    .slice(-500)
    .map((e) => ({ id: e.id, date: e.date, title: e.title.slice(0, 120), who: typeof e.who === "string" ? e.who.slice(0, 200) : "", type: e.type, classes: Array.isArray(e.classes) ? e.classes.filter((c): c is string => typeof c === "string").slice(0, 100) : [] }));
}
