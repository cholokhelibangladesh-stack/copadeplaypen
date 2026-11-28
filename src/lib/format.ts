export const CURRENCY = "৳";

// Prices at or above this are treated as "no ceiling".
export const UNCAPPED = 1_000_000;
export const INFINITY_PRICE = 9_999_999;

export function isUncapped(n: number | string | null | undefined): boolean {
  return Number(n ?? 0) >= UNCAPPED;
}

// Values across the app are denominated in "K" (thousands of Tk).
// e.g. 80 -> "৳ 80k", 1100 -> "৳ 1.1m".
export function formatBDT(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === "") return `${CURRENCY} 0k`;
  const num = typeof n === "string" ? Number(n) : n;
  if (!Number.isFinite(num)) return `${CURRENCY} 0k`;
  if (num >= UNCAPPED) return "No cap";
  if (Math.abs(num) >= 1000) {
    const m = num / 1000;
    const str = m.toFixed(2).replace(/\.?0+$/, "");
    return `${CURRENCY} ${str}m`;
  }
  return `${CURRENCY} ${num.toLocaleString("en-IN")}k`;
}

/** "80k" / "1.1m" / "No cap" — the number without the currency sign. */
export function formatAmount(n: number | string | null | undefined): string {
  return formatBDT(n).replace(`${CURRENCY} `, "");
}

export function compactBDT(n: number): string {
  return formatBDT(n);
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
