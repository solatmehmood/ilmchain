/** True only for `<schoolId>/<campusId>/<file>.(webp|jpg|png|pdf)`: one flat file name, no traversal, exact ids. */
export function validateProofPath(path: string, schoolId: string, campusId: string): boolean {
  if (typeof path !== "string" || path.length > 300) return false;
  const prefix = `${schoolId}/${campusId}/`;
  if (!path.startsWith(prefix)) return false;
  return /^[A-Za-z0-9_-]{1,80}\.(webp|jpg|png|pdf)$/.test(path.slice(prefix.length));
}
