import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatPKR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `PKR ${safe.toLocaleString("en-PK")}`;
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function formatDate(iso: string): string {
  if (!iso || iso.length < 10) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, "0")} ${MONTHS[m - 1] ?? ""} ${y}`;
}

export function formatShortDate(iso: string): string {
  if (!iso || iso.length < 10) return "—";
  const [, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!m || !d) return iso;
  return `${String(d).padStart(2, "0")} ${MONTHS[m - 1] ?? ""}`;
}

export function formatMonth(ym: string): string {
  if (!ym || ym.length < 7) return "—";
  const [y, m] = ym.slice(0, 7).split("-").map(Number);
  if (!y || !m) return ym;
  return `${MONTHS[m - 1] ?? ""} ${y}`;
}

export function getGreeting(hour: number = new Date().getHours()): string {
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function downloadCSV(
  filename: string,
  rows: Array<Array<string | number>>
): void {
  const escapeCell = (val: string | number) => {
    let str = String(val ?? "");
    // Neutralize spreadsheet formula injection (CSV/Excel DDE protection)
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = rows.map((r) => r.map(escapeCell).join(",")).join("\n");

  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportPrintPDF(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  metaLine: string = "Beaconwood Academy · Session 2026–27"
): void {
  const esc = (s: string | number) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  const win = window.open("", "_blank", "width=960,height=720");
  if (!win) return;
  const thead = headers.map((h) => `<th>${esc(h)}</th>`).join("");
  const tbody = rows
    .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`)
    .join("");
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
  <style>
    body{font-family:Inter,system-ui,sans-serif;padding:28px;color:#0F172A;font-size:13px}
    .hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #162B4D;padding-bottom:12px;margin-bottom:18px}
    h1{margin:0;font-size:20px;color:#162B4D}
    p{margin:4px 0 0;color:#64748B}
    table{width:100%;border-collapse:collapse}
    th,td{border:1px solid #E2E8F0;padding:8px 10px;text-align:center}
    th{background:#F8FAFC;font-size:12px;text-transform:uppercase;color:#475569}
  </style></head><body>
  <div class="hd"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div><div style="text-align:right;color:#475569;font-size:12px">${esc(metaLine)}</div></div>
  <table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>
  <script>window.onload=function(){window.print();}</script></body></html>`);
  win.document.close();
}
