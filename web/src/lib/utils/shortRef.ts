const UUID = /^([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Database ids are shown as a short reference; readable ids (mock data) pass through. */
export function shortRef(id: string): string {
  const m = UUID.exec(id);
  return m ? `#${m[1]!.toUpperCase()}` : id;
}
