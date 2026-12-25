// Raw markup copied verbatim from design-preview/super-admin-locked.html.
// Lives outside src/components because it carries the design's literal colors.
import { isSupabaseConfigured } from "@/lib/supabase/env";

/** Platform logo — edit this one constant to update every role shell and login. */
export const BRAND_MARK_SVG =
  '<svg width="24" height="24" viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M47 17 A21 21 0 1 0 47 47" fill="none" stroke="#F5F1E8" stroke-width="7" stroke-linecap="round"/><path d="M32 29 V45" stroke="#C9A24B" stroke-width="7" stroke-linecap="round"/><circle cx="32" cy="19.5" r="4.5" fill="#C9A24B"/></svg>';

/** Platform wordmark shown next to the logo. */
export const BRAND_NAME = "Ilmchain";

/** Design `toneAvatars()`: stable 0–5 tone from the avatar text. */
export function avatarTone(text: string): number {
  let h = 7;
  for (const ch of text.trim()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 6;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Design date chip format, e.g. "Fri, 04 Dec 2026". */
export function dateChipLabel(d: Date = new Date()): string {
  return `${WEEKDAYS[d.getDay()]}, ${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Demo tenant crest (design schoolLogo(32)). */
export const DEMO_CREST_SVG = `<svg class="crest-svg" width="32" height="35" viewBox="0 0 40 44" role="img" aria-label="Beaconwood Academy crest">
    <defs><linearGradient id="bwCrestG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1E3A8A"></stop><stop offset="1" stop-color="#0F172A"></stop></linearGradient></defs>
    <path d="M20 1.5 L37.5 6.5 V20.5 C37.5 31.5 29.5 38.8 20 42.5 C10.5 38.8 2.5 31.5 2.5 20.5 V6.5 Z" fill="url(#bwCrestG)" stroke="#D97706" stroke-width="1.6"></path>
    <path d="M20 8.5 C23.2 12.4 25 14.6 25 17.4 a5 5 0 0 1 -10 0 C15 14.6 16.8 12.4 20 8.5 Z" fill="#FBBF24"></path>
    <path d="M20 12.5 C21.4 14.3 22.2 15.6 22.2 17.1 a2.2 2.2 0 0 1 -4.4 0 C17.8 15.6 18.6 14.3 20 12.5 Z" fill="#FFF3C4"></path>
    <path d="M15.5 22.5 h9 l-1.6 3 h-5.8 Z" fill="#D97706"></path><path d="M18 25.5 h4 l-0.9 9 h-2.2 Z" fill="#D97706"></path>
    <path d="M8.5 30.8 C14 28 26 28 31.5 30.8" fill="none" stroke="#D97706" stroke-width="1.3" stroke-linecap="round"></path></svg>`;

/** Design initials(): drops honorifics, first letters of the first two words. */
export const initials = (n: string) =>
  n
    .replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Prof\.)\s*/, "")
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

/** Real schools without an uploaded logo: the same shield with an open book, not the demo tenant's crest. */
const PLAIN_CREST_SVG = `<svg class="crest-svg" width="32" height="35" viewBox="0 0 40 44" role="img" aria-label="School crest">
    <path d="M20 1.5 L37.5 6.5 V20.5 C37.5 31.5 29.5 38.8 20 42.5 C10.5 38.8 2.5 31.5 2.5 20.5 V6.5 Z" fill="#103C2E" stroke="#C9A24B" stroke-width="1.6"></path>
    <path d="M9 15 C13 13.5 17 14 20 16.5 C23 14 27 13.5 31 15 V28 C27 26.8 23 27.2 20 29.5 C17 27.2 13 26.8 9 28 Z M20 16.5 V29.5" fill="none" stroke="#F5F1E8" stroke-width="1.8" stroke-linejoin="round"></path></svg>`;

/** Design crestSVG(size): default school crest at any size (height = size × 1.1). */
export const crestSVG = (size = 36) =>
  (isSupabaseConfigured() ? PLAIN_CREST_SVG : DEMO_CREST_SVG).replace('width="32" height="35"', `width="${size}" height="${Math.round(size * 1.1)}"`);

/** The school's uploaded logo, else the default crest. */
export const schoolLogoHTML = (size: number, logoUrl?: string) =>
  logoUrl
    ? `<img src="${logoUrl.replace(/"/g, "&quot;")}" alt="School logo" style="width:${size}px;height:${size}px;object-fit:contain;border-radius:8px;display:block">`
    : crestSVG(size).replace("Beaconwood Academy crest", "School crest");

/** Design account-settings accent presets (hex kept here: no raw hex in src/components). */
export const ACCENT_PRESETS: Array<[string, string]> = [
  ["#162B4D", "Classic Navy"],
  ["#065F46", "Royal Emerald"],
  ["#7F1D1D", "Oxford Crimson"],
  ["#312E81", "Deep Indigo"],
];
export const DEFAULT_ACCENT = "#162B4D";
