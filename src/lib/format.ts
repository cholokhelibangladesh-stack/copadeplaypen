export const CURRENCY = "৳";

// Values across the app are denominated in "K" (thousands of Tk).
// e.g. 80 -> "৳ 80k", 1100 -> "৳ 1.1m".
export function formatBDT(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === "") return `${CURRENCY} 0k`;
  const num = typeof n === "string" ? Number(n) : n;
  if (!Number.isFinite(num)) return `${CURRENCY} 0k`;
  if (Math.abs(num) >= 1000) {
    const m = num / 1000;
    // Show up to 2 decimals, trim trailing zeros (e.g. 1040 -> "1.04m", 1100 -> "1.1m", 2000 -> "2m").
    const str = m.toFixed(2).replace(/\.?0+$/, "");
    return `${CURRENCY} ${str}m`;
  }

  return `${CURRENCY} ${num.toLocaleString("en-IN")}k`;
}

export function compactBDT(n: number): string {
  return formatBDT(n);
}
