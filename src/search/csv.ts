import type { Company } from "./types";

/** Minimal RFC 4180 parser: handles quoted fields, escaped quotes and CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

const REQUIRED = [
  "company_number",
  "name",
  "old_name",
  "state",
  "incorporated",
  "status",
  "paid_up_capital_inr",
] as const;

/** Turns the CSV text into companies. Values are trimmed, never altered or filled in. */
export function parseCompanies(text: string): Company[] {
  const rows = parseCsv(text);
  const header = rows[0];
  if (!header) throw new Error("The company file is empty.");
  const names = header.map((h) => h.trim().toLowerCase());
  const col = {} as Record<(typeof REQUIRED)[number], number>;
  for (const key of REQUIRED) {
    const at = names.indexOf(key);
    if (at === -1) throw new Error(`The company file is missing the "${key}" column.`);
    col[key] = at;
  }
  const cell = (row: string[], key: (typeof REQUIRED)[number]) => (row[col[key]] ?? "").trim();

  return rows.slice(1).map((row) => {
    const rawCapital = cell(row, "paid_up_capital_inr");
    const capital = rawCapital === "" ? NaN : Number(rawCapital);
    return {
      companyNumber: cell(row, "company_number"),
      name: cell(row, "name"),
      oldName: cell(row, "old_name"),
      state: cell(row, "state"),
      incorporated: cell(row, "incorporated"),
      status: cell(row, "status"),
      paidUpCapitalInr: Number.isFinite(capital) ? capital : null,
    };
  });
}
