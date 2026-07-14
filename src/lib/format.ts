export const CURRENCY = "৳";

export function formatBDT(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === "") return `${CURRENCY} 0`;
  const num = typeof n === "string" ? Number(n) : n;
  if (!Number.isFinite(num)) return `${CURRENCY} 0`;
  return `${CURRENCY} ${num.toLocaleString("en-IN")}`;
}

export function compactBDT(n: number): string {
  if (n >= 1_00_00_000) return `${CURRENCY} ${(n / 1_00_00_000).toFixed(2)} Cr`;
  if (n >= 1_00_000) return `${CURRENCY} ${(n / 1_00_000).toFixed(2)} L`;
  if (n >= 1_000) return `${CURRENCY} ${(n / 1_000).toFixed(1)}K`;
  return `${CURRENCY} ${n.toLocaleString("en-IN")}`;
}
