import { passPct } from "@/lib/config/passMark";
/**
 * Printable Official Student Result Card generator — supports single student
 * and bulk multi-student printing (one A4 result card per page).
 */

export interface ResultCardSubjectRow {
  subject: string;
  obtained: number | null;
  total: number;
  grade: string;
  remark: string;
}

export interface PrintableResultCard {
  schoolName: string;
  campusName: string;
  campusAddress?: string;
  campusPhone?: string;
  logoUrl?: string;
  sessionName: string;
  term: string;
  issuedDate: string;
  studentName: string;
  admissionNo: string;
  className: string;
  rollNo: string;
  guardianName: string;
  classTeacher?: string;
  subjects: ResultCardSubjectRow[];
  totalObtained: number;
  totalMax: number;
  percentage: number | null;
  overallGrade: string;
  overallRemark: string;
  passed: boolean | null;
  incomplete?: boolean;
  positionLabel: string;
}

const esc = (v: unknown): string =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function safeLogo(url?: string): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(trimmed)) {
    return `<img class="rc-logo" src="${esc(trimmed)}" alt="School Logo" />`;
  }
  return "";
}

function renderCardHtml(c: PrintableResultCard): string {
  const rowsHtml = c.subjects
    .map((s) => {
      const pct = s.obtained != null && s.total > 0 ? `${Math.round((s.obtained / s.total) * 1000) / 10}%` : "—";
      const status = s.obtained == null ? "Pending" : s.total > 0 && (s.obtained / s.total) * 100 >= passPct() ? "Pass" : "Fail";
      const stCls = status === "Pass" ? "st-pass" : status === "Fail" ? "st-fail" : "st-pend";
      return `
        <tr>
          <td class="subj">${esc(s.subject)}</td>
          <td class="num">${esc(s.total)}</td>
          <td class="num strong">${s.obtained != null ? esc(s.obtained) : "—"}</td>
          <td class="num">${esc(pct)}</td>
          <td class="ctr"><span class="grd ${stCls}">${esc(s.grade || "—")}</span></td>
          <td class="ctr"><span class="${stCls}">${esc(status)}</span></td>
          <td class="rem">${esc(s.remark || (s.obtained == null ? "Awaiting marks" : "—"))}</td>
        </tr>`;
    })
    .join("");

  const resultLabel =
    c.passed === true ? "PROMOTED / PASSED" : c.passed === false ? "NEEDS IMPROVEMENT" : c.incomplete ? "RESULT INCOMPLETE" : "RESULT PENDING";
  const resultCls = c.passed === true ? "res-pass" : c.passed === false ? "res-fail" : "res-pend";

  return `
    <section class="rc-page">
      <div class="rc-frame">
        <header class="rc-head">
          <div class="rc-brand">
            ${safeLogo(c.logoUrl)}
            <div>
              <h1>${esc(c.schoolName)}</h1>
              <div class="rc-sub">${esc(c.campusName)}${c.campusAddress ? ` · ${esc(c.campusAddress)}` : ""}${c.campusPhone ? ` · ${esc(c.campusPhone)}` : ""}</div>
            </div>
          </div>
          <div class="rc-badge-col">
            <div class="rc-pill">${esc(c.term.toUpperCase())}</div>
            <div class="rc-sess">Academic Session ${esc(c.sessionName)}</div>
          </div>
        </header>

        <div class="rc-title-bar">OFFICIAL STUDENT RESULT CARD</div>

        <div class="rc-meta">
          <div><span>Student Name</span><strong>${esc(c.studentName)}</strong></div>
          <div><span>Admission No.</span><strong class="mono">${esc(c.admissionNo)}</strong></div>
          <div><span>Class &amp; Section</span><strong>${esc(c.className)}</strong></div>
          <div><span>Roll No.</span><strong class="mono">${esc(c.rollNo)}</strong></div>
          <div><span>Father / Guardian</span><strong>${esc(c.guardianName || "—")}</strong></div>
          <div><span>Date Issued</span><strong>${esc(c.issuedDate)}</strong></div>
        </div>

        <table class="rc-tbl">
          <thead>
            <tr>
              <th>Subject</th>
              <th class="num">Total</th>
              <th class="num">Obtained</th>
              <th class="num">Percentage</th>
              <th class="ctr">Grade</th>
              <th class="ctr">Status</th>
              <th>Remarks</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || `<tr><td colspan="7" class="ctr muted">No subjects recorded for this term yet.</td></tr>`}
          </tbody>
          <tfoot>
            <tr>
              <td>Total / Overall</td>
              <td class="num">${esc(c.totalMax || "—")}</td>
              <td class="num">${c.totalMax ? esc(c.totalObtained) : "—"}</td>
              <td class="num">${c.percentage != null ? `${c.percentage.toFixed(1)}%` : "—"}</td>
              <td class="ctr">${esc(c.overallGrade)}</td>
              <td colspan="2">${esc(c.overallRemark)}</td>
            </tr>
          </tfoot>
        </table>

        <div class="rc-summary">
          <div class="rc-box">
            <span>Total Marks</span>
            <b>${c.totalMax ? `${c.totalObtained} / ${c.totalMax}` : "—"}</b>
          </div>
          <div class="rc-box">
            <span>Percentage</span>
            <b>${c.percentage != null ? `${c.percentage.toFixed(1)}%` : "—"}</b>
          </div>
          <div class="rc-box">
            <span>Overall Grade</span>
            <b>${esc(c.overallGrade)}</b>
          </div>
          <div class="rc-box">
            <span>Class Position</span>
            <b>${esc(c.positionLabel)}</b>
          </div>
          <div class="rc-box ${resultCls}">
            <span>Final Result</span>
            <b>${resultLabel}</b>
          </div>
        </div>

        <div class="rc-scale">
          <strong>Grading Scale:</strong>
          A+ (90–100%) · A (80–89%) · B (70–79%) · C (60–69%) · D (${passPct()}–59%) · F (Below ${passPct()}% — Fail)
        </div>

        <footer class="rc-signs">
          <div>
            <div class="rc-line"></div>
            <span>Class Teacher${c.classTeacher ? ` (${esc(c.classTeacher)})` : ""}</span>
          </div>
          <div>
            <div class="rc-line"></div>
            <span>Exam Controller / Admin</span>
          </div>
          <div>
            <div class="rc-line"></div>
            <span>Principal</span>
          </div>
          <div>
            <div class="rc-line"></div>
            <span>Parent / Guardian</span>
          </div>
        </footer>
      </div>
    </section>`;
}

export function printResultCards(cards: PrintableResultCard[], docTitle?: string): boolean {
  if (typeof window === "undefined" || cards.length === 0) return false;
  const w = window.open("", "_blank", "width=960,height=780");
  if (!w) return false;

  const title = docTitle || (cards.length === 1 ? `Result Card — ${cards[0]!.studentName}` : `Result Cards (${cards.length} Students)`);
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f1f5f9; }
    .rc-toolbar { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; justify-content: space-between; padding: 12px 20px; background: #0f291e; color: #ffffff; }
    .rc-toolbar button { background: #ffffff; color: #0f291e; border: 0; border-radius: 8px; padding: 8px 16px; font-weight: 600; font-size: 13px; cursor: pointer; }
    .rc-page { width: 210mm; min-height: 280mm; margin: 16px auto; padding: 14mm; background: #ffffff; box-shadow: 0 2px 12px rgba(15, 23, 42, 0.08); }
    .rc-frame { border: 2px solid #0f291e; border-radius: 10px; padding: 20px 22px; min-height: 252mm; display: flex; flex-direction: column; }
    .rc-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-bottom: 14px; border-bottom: 1.5px solid #cbd5e1; }
    .rc-brand { display: flex; align-items: center; gap: 12px; }
    .rc-logo { width: 52px; height: 52px; object-fit: contain; border-radius: 8px; border: 1px solid #e2e8f0; padding: 2px; background: #fff; }
    .rc-head h1 { margin: 0; font-size: 20px; font-weight: 800; color: #0f291e; letter-spacing: -0.01em; }
    .rc-sub { font-size: 12px; color: #475569; margin-top: 3px; }
    .rc-badge-col { text-align: right; }
    .rc-pill { display: inline-block; background: #0f291e; color: #fff; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; padding: 4px 10px; border-radius: 999px; }
    .rc-sess { font-size: 11.5px; color: #475569; margin-top: 5px; }
    .rc-title-bar { margin: 14px 0; text-align: center; font-size: 13px; font-weight: 800; letter-spacing: 0.1em; color: #0f291e; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 7px; border-radius: 6px; }
    .rc-meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px 16px; padding: 12px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 16px; }
    .rc-meta span { display: block; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; }
    .rc-meta strong { display: block; font-size: 13px; color: #0f172a; margin-top: 2px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .rc-tbl { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 16px; }
    .rc-tbl th, .rc-tbl td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    .rc-tbl thead th { background: #0f291e; color: #ffffff; font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
    .rc-tbl tbody tr:nth-child(even) { background: #f8fafc; }
    .rc-tbl tfoot td { background: #f1f5f9; font-weight: 700; color: #0f172a; }
    .rc-tbl .num { text-align: right; font-variant-numeric: tabular-nums; }
    .rc-tbl .ctr { text-align: center; }
    .rc-tbl .subj { font-weight: 600; }
    .rc-tbl .strong { font-weight: 700; }
    .rc-tbl .rem { color: #475569; font-size: 12px; }
    .muted { color: #64748b; }
    .grd { display: inline-block; padding: 2px 7px; border-radius: 999px; font-weight: 700; font-size: 11px; }
    .st-pass { color: #166534; }
    .grd.st-pass { background: #dcfce7; }
    .st-fail { color: #991b1b; }
    .grd.st-fail { background: #fee2e2; }
    .st-pend { color: #475569; }
    .grd.st-pend { background: #e2e8f0; }
    .rc-summary { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 14px; }
    .rc-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 10px; text-align: center; background: #f8fafc; }
    .rc-box span { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; }
    .rc-box b { display: block; font-size: 13.5px; margin-top: 3px; color: #0f172a; }
    .rc-box.res-pass { background: #f0fdf4; border-color: #86efac; }
    .rc-box.res-pass b { color: #166534; font-size: 11.5px; }
    .rc-box.res-fail { background: #fef2f2; border-color: #fca5a5; }
    .rc-box.res-fail b { color: #991b1b; font-size: 11.5px; }
    .rc-box.res-pend b { color: #475569; font-size: 11.5px; }
    .rc-scale { font-size: 11px; color: #475569; background: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 6px; padding: 8px 12px; margin-bottom: auto; }
    .rc-signs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; margin-top: 44px; padding-top: 12px; }
    .rc-line { border-top: 1px solid #334155; margin-bottom: 6px; }
    .rc-signs span { display: block; text-align: center; font-size: 11px; color: #475569; }
    @media print {
      body { background: #ffffff; }
      .rc-toolbar { display: none !important; }
      .rc-page { width: auto; min-height: auto; margin: 0; padding: 8mm; box-shadow: none; page-break-after: always; break-after: page; }
      .rc-page:last-child { page-break-after: auto; break-after: auto; }
      .rc-frame { min-height: 265mm; }
    }
  </style>
</head>
<body>
  <div class="rc-toolbar">
    <div><strong>${esc(title)}</strong> · ${cards.length} result card${cards.length === 1 ? "" : "s"}</div>
    <button type="button" id="rc-print">Print</button>
  </div>
  ${cards.map(renderCardHtml).join("\n")}
</body>
</html>`;

  w.document.open();
  w.document.write(html);
  w.document.close();
  // Wired from here: the window inherits the page's content security policy, which refuses inline code.
  w.document.getElementById("rc-print")?.addEventListener("click", () => w.print());
  w.setTimeout(() => w.print(), 400);
  return true;
}
