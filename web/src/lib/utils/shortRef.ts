const UUID = /^([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Database ids are shown as a short reference; readable ids (mock data) pass through. */
export function shortRef(id: string): string {
  const m = UUID.exec(id);
  return m ? `#${m[1]!.toUpperCase()}` : id;
}

const UUIDS = /\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

/** A sub-line that quotes database ids, with each shown as its short reference. */
export function shortRefs<T>(text: T): T | string {
  return typeof text === "string" ? text.replace(UUIDS, (_, head: string) => `#${head.toUpperCase()}`) : text;
}
