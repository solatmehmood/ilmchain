import { PHONE_ERROR, isValidPhone } from "@/lib/utils/phone";
import type { FeeDiscountType } from "@/lib/types/domain";

export const NAME_ERROR = "Names can be at most 120 characters.";

export interface BulkStudentRowInput {
  full_name: string;
  class_name: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_email?: string;
  gender?: "Male" | "Female" | "";
  admitted_month?: string;
  concession_type: FeeDiscountType;
  concession_value: number;
  concession_unit: "pct" | "pkr";
  concession_note?: string;
}

export interface ParsedStudentCsvRow {
  rowNum: number;
  data: BulkStudentRowInput;
  errors: string[];
}

export interface ParsedStudentCsvResult {
  rows: ParsedStudentCsvRow[];
  validCount: number;
  errorCount: number;
  fatalError?: string;
}

const VALID_CONCESSIONS: Record<string, FeeDiscountType> = {
  none: "None",
  "": "None",
  sibling: "Sibling",
  merit: "Merit",
  "teacher child": "Teacher Child",
  teacher: "Teacher Child",
  reference: "Reference",
  custom: "Custom",
};

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** RFC-4180 CSV parser supporting quoted fields, embedded commas/newlines, and escaped quotes. */
export function parseCsvMatrix(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, ""); // strip UTF-8 BOM
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

function findCol(headers: string[], aliases: string[]): number {
  for (const a of aliases) {
    const idx = headers.indexOf(a);
    if (idx >= 0) return idx;
  }
  return -1;
}

function matchClassLabel(input: string, validClasses: string[]): string | null {
  const clean = input.trim();
  if (!clean) return null;
  const low = clean.toLowerCase();
  const exact = validClasses.find((c) => c.toLowerCase() === low);
  if (exact) return exact;
  // Allow matching grade prefix if unambiguous (e.g., "Nursery" -> "Nursery-A")
  const byGrade = validClasses.filter((c) => c.toLowerCase().startsWith(`${low}-`));
  if (byGrade.length === 1) return byGrade[0]!;
  return null;
}

export function parseStudentsCsv(
  csvText: string,
  validClasses: string[],
  defaultMonth: string,
  defaultDiscountPct: (type: FeeDiscountType) => number
): ParsedStudentCsvResult {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return {
      rows: [],
      validCount: 0,
      errorCount: 0,
      fatalError: "CSV must include a header row and at least one student row.",
    };
  }

  const headers = matrix[0]!.map(normHeader);
  const iName = findCol(headers, ["name", "full_name", "student_name", "student"]);
  const iClass = findCol(headers, ["class", "class_name", "grade_section", "section", "grade"]);
  const iGuardian = findCol(headers, ["guardian", "guardian_name", "parent", "parent_name", "father_name"]);
  const iPhone = findCol(headers, ["phone", "guardian_phone", "parent_phone", "mobile", "contact"]);
  const iEmail = findCol(headers, ["email", "guardian_email", "parent_email"]);
  const iGender = findCol(headers, ["gender", "sex"]);
  const iAdmitted = findCol(headers, ["admitted_on", "admitted_month", "admission_date", "admitted"]);
  const iConcType = findCol(headers, ["concession_type", "discount_type", "scholarship", "discount"]);
  const iConcVal = findCol(headers, ["concession_value", "discount_value", "discount_pct", "discount_amount"]);
  const iConcUnit = findCol(headers, ["concession_unit", "discount_unit", "unit"]);
  const iConcNote = findCol(headers, ["concession_note", "discount_reason", "discount_note", "reason", "note"]);

  if (iName < 0 || iClass < 0 || iGuardian < 0) {
    return {
      rows: [],
      validCount: 0,
      errorCount: 0,
      fatalError:
        'Missing required column(s). Expected headers: "Name", "Class", and "Guardian" (download the template for an example).',
    };
  }

  const get = (r: string[], idx: number) => (idx >= 0 ? (r[idx] ?? "").trim() : "");
  const rows: ParsedStudentCsvRow[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const r = matrix[i]!;
    const rowNum = i + 1;
    const errors: string[] = [];

    const full_name = get(r, iName);
    const rawClass = get(r, iClass);
    const guardian_name = get(r, iGuardian);
    const guardian_phone = get(r, iPhone);
    const guardian_email = get(r, iEmail).toLowerCase();
    const rawGender = get(r, iGender).toLowerCase();
    const rawAdmitted = get(r, iAdmitted);
    const rawConcType = get(r, iConcType).toLowerCase();
    const rawConcVal = get(r, iConcVal);
    const rawConcUnit = get(r, iConcUnit).toLowerCase();
    const concession_note = get(r, iConcNote);

    if (!full_name) errors.push("Student name is required.");
    if (!guardian_name) errors.push("Guardian name is required.");
    if (full_name.length > 120 || guardian_name.length > 120) errors.push(NAME_ERROR);

    const matchedClass = matchClassLabel(rawClass, validClasses);
    if (!rawClass) {
      errors.push("Class is required.");
    } else if (!matchedClass) {
      errors.push(validClasses.length ? `Unknown class "${rawClass}".` : `Unknown class "${rawClass}" (this campus has no classes yet).`);
    }

    if (guardian_email && !EMAIL_RX.test(guardian_email)) {
      errors.push("Invalid guardian email.");
    }

    let gender: "Male" | "Female" | "" = "";
    if (rawGender === "female" || rawGender === "f" || rawGender === "girl") gender = "Female";
    else if (rawGender === "male" || rawGender === "m" || rawGender === "boy") gender = "Male";
    else if (rawGender) errors.push(`Gender must be Male or Female (got "${get(r, iGender)}").`);

    let admitted_month = defaultMonth;
    if (rawAdmitted) {
      if (/^\d{4}-\d{2}(-\d{2})?$/.test(rawAdmitted)) {
        admitted_month = rawAdmitted.slice(0, 7);
      } else {
        errors.push(`Admitted date must be YYYY-MM or YYYY-MM-DD (got "${rawAdmitted}").`);
      }
    }

    const concession_type = VALID_CONCESSIONS[rawConcType];
    if (!concession_type) {
      errors.push(`Invalid discount type "${get(r, iConcType)}".`);
    }
    const resolvedType: FeeDiscountType = concession_type ?? "None";

    const concession_unit: "pct" | "pkr" = rawConcUnit === "pkr" ? "pkr" : "pct";
    let concession_value = 0;
    if (resolvedType !== "None") {
      if (rawConcVal) {
        const parsed = Number(rawConcVal.replace(/%$/, ""));
        if (!Number.isFinite(parsed) || parsed < 0) {
          errors.push("Discount value must be a non-negative number.");
        } else if (concession_unit === "pct" && parsed > 100) {
          errors.push("Discount % cannot exceed 100.");
        } else {
          concession_value = parsed;
        }
      } else {
        concession_value = defaultDiscountPct(resolvedType);
      }
      if ((resolvedType === "Reference" || resolvedType === "Custom") && !concession_note) {
        errors.push(`Reason/note is required for ${resolvedType} discount.`);
      }
    }

    if (guardian_phone && !isValidPhone(guardian_phone)) errors.push(PHONE_ERROR);

    rows.push({
      rowNum,
      data: {
        full_name,
        class_name: matchedClass ?? rawClass,
        guardian_name,
        guardian_phone,
        guardian_email: guardian_email || undefined,
        gender,
        admitted_month,
        concession_type: resolvedType,
        concession_value,
        concession_unit,
        concession_note: concession_note || undefined,
      },
      errors,
    });
  }

  const validCount = rows.filter((x) => x.errors.length === 0).length;
  return {
    rows,
    validCount,
    errorCount: rows.length - validCount,
  };
}

export function buildStudentCsvTemplate(classLabels: string[], defaultMonth: string): Array<Array<string>> {
  const c1 = classLabels[0] || "Nursery-A";
  const c2 = classLabels[1] || c1;
  return [
    [
      "Name",
      "Class",
      "Gender",
      "Guardian",
      "Phone",
      "Email",
      "Admitted On",
      "Discount Type",
      "Discount Value",
      "Discount Unit",
      "Discount Note",
    ],
    [
      "Ayesha Kamran",
      c1,
      "Female",
      "Kamran Siddiqui",
      "+92 300 123 4567",
      "kamran.siddiqui@example.com",
      defaultMonth,
      "None",
      "0",
      "pct",
      "",
    ],
    [
      "Zainab Tariq",
      c2,
      "Female",
      "Tariq Mehmood",
      "+92 321 987 6543",
      "",
      defaultMonth,
      "Merit",
      "15",
      "pct",
      "Scholarship test topper",
    ],
  ];
}
