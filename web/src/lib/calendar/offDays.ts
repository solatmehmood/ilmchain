/** School calendar rules shared by the server and the screens (user, 2026-12-28). */

export const EVENT_TYPES = ["Holiday", "Event", "Exam", "Academic"] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** `classes` empty or missing means every class. */
export interface CalendarEvent { id: string; date: string; title: string; who: string; type: EventType; classes?: string[] }

/** No attendance on a holiday. */
export const isOffType = (type: string) => type === "Holiday";

export const forClass = (e: { classes?: string[] }, cls: string) => !e.classes?.length || e.classes.includes(cls);

/** The entry that closes this class on this date, if any. */
export const offDay = <E extends { date: string; type: string; classes?: string[] }>(events: E[], date: string, cls: string) =>
  events.find((e) => e.date === date && isOffType(e.type) && forClass(e, cls));
