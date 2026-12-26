import { downloadCSV } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";

/**
 * The one rule for every Export / CSV button (owner, 2026-12-26): export what the screen shows.
 * Pass the same filtered array the table renders; never filter again here.
 */
export function exportList<T>(file: string, header: string[], list: readonly T[], toRow: (item: T) => Array<string | number>) {
  if (!list.length) return designToast("Nothing to export", "warn", "No records match these filters.");
  downloadCSV(file, [header, ...list.map(toRow)]);
  designToast("Report exported", "ok", `${file} · ${list.length} row${list.length === 1 ? "" : "s"}`);
}
