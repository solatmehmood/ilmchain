import { RESERVED_SLUG_LIST } from "./reservedSlugs.ts";

/** The sign-in page for a school address the person typed (or pasted), or null when it cannot be one. */
export function schoolLoginPath(input: string, search: string): string | null {
  let slug = input.trim().toLowerCase();
  if (/^https?:\/\//.test(slug)) slug = slug.replace(/^https?:\/\/[^/]+\//, "").split(/[/?#]/)[0];
  if (!/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])$/.test(slug) || RESERVED_SLUG_LIST.includes(slug)) return null;
  return `/${slug}/login${search}`;
}
