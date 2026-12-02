import { INFINITY_PRICE } from "./format";

export type ParsedPlayer = {
  name: string;
  base_price: number;
  max_price: number;
  details: Record<string, string>;
};

export type CsvResult = {
  players: ParsedPlayer[];
  errors: string[];
  extraColumns: string[];
};

/** RFC-4180-ish CSV parser: quotes, escaped quotes, commas/semicolons/tabs, CRLF. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const counts = { ",": 0, ";": 0, "\t": 0 } as Record<string, number>;
  for (const ch of firstLine) if (ch in counts) counts[ch]++;
  const delim =
    Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1] > 0
      ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
      : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (inQuotes) {
      if (c === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === delim) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((v) => v.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((v) => v.trim() !== "")) rows.push(row);
  return rows;
}

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");
const NAME_KEYS = ["name", "player", "playername", "fullname", "players"];
const BASE_KEYS = [
  "base",
  "baseprice",
  "baseprize",
  "min",
  "minprice",
  "minimum",
  "startingprice",
  "start",
  "price",
  "baseamount",
];
const MAX_KEYS = [
  "max",
  "maxprice",
  "maxprize",
  "maximum",
  "maximumprice",
  "ceiling",
  "cap",
  "maxamount",
  "limit",
];

/** Turns "৳ 80k", "80,000", "80" into 80 (thousands). Blank / ∞ / none => uncapped. */
function parsePrice(raw: string, allowUncapped: boolean): number | null {
  const v = raw.trim().toLowerCase();
  if (
    allowUncapped &&
    (v === "" || ["∞", "inf", "infinity", "none", "no cap", "nocap", "unlimited", "-"].includes(v))
  ) {
    return INFINITY_PRICE;
  }
  const digits = v.replace(/[^0-9.]/g, "");
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? n : null;
}

export function playersFromCsv(text: string): CsvResult {
  const rows = parseCsv(text);
  const errors: string[] = [];
  if (rows.length < 2)
    return {
      players: [],
      errors: ["The file needs a header row and at least one player."],
      extraColumns: [],
    };

  const header = rows[0].map((h) => h.trim());
  const keys = header.map(norm);
  const nameIdx = keys.findIndex((k) => NAME_KEYS.includes(k));
  const baseIdx = keys.findIndex((k) => BASE_KEYS.includes(k));
  const maxIdx = keys.findIndex((k) => MAX_KEYS.includes(k));

  if (nameIdx < 0) errors.push('Missing a "name" column.');
  if (baseIdx < 0) errors.push('Missing a "base_price" column.');
  if (maxIdx < 0) errors.push('Missing a "max_price" column.');
  if (errors.length) return { players: [], errors, extraColumns: [] };

  const extraIdx = header
    .map((_, i) => i)
    .filter((i) => i !== nameIdx && i !== baseIdx && i !== maxIdx && header[i]);
  const players: ParsedPlayer[] = [];
  const seen = new Set<string>();

  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const name = (r[nameIdx] ?? "").trim().replace(/\s+/g, " ");
    if (!name) {
      errors.push(`Row ${line}: missing player name.`);
      return;
    }
    const base = parsePrice(r[baseIdx] ?? "", false);
    const max = parsePrice(r[maxIdx] ?? "", true);
    if (base === null) {
      errors.push(`Row ${line} (${name}): base price is not a number.`);
      return;
    }
    if (max === null) {
      errors.push(`Row ${line} (${name}): max price is not a number.`);
      return;
    }
    if (max < base) {
      errors.push(`Row ${line} (${name}): max price is lower than base price.`);
      return;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) errors.push(`Row ${line}: "${name}" appears more than once (kept both).`);
    seen.add(key);
    const details: Record<string, string> = {};
    for (const idx of extraIdx) {
      const v = (r[idx] ?? "").trim();
      if (v) details[header[idx]] = v;
    }
    players.push({ name, base_price: base, max_price: max, details });
  });

  players.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  return { players, errors, extraColumns: extraIdx.map((i) => header[i]) };
}

export const CSV_TEMPLATE =
  "name,base_price,max_price,position,category,age,photo_url\n" +
  "Arif Hossain,50,120,Goalkeeper,Boys,19,\n" +
  "Mahir Rahman,80,,Forward,Boys,20,\n" +
  "Zayan Chowdhury,30,90,Defender,Boys,18,\n";

export function downloadText(filename: string, text: string, type = "text/csv") {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const s = v === null || v === undefined ? "" : String(v);
          return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\n");
}
