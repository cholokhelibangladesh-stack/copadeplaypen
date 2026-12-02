import { COPA_LOGO_URL } from "@/lib/brand-assets";
import type { AuctionStatus } from "@/lib/auction-types";
import { CURRENCY, formatAmount, isUncapped } from "@/lib/format";

/** Copa logo on a violet chip so the white mark stays visible on the light theme. */
export function Wordmark({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const h = size === "lg" ? "h-14 px-5" : size === "sm" ? "h-9 px-3" : "h-11 px-4";
  const img = size === "lg" ? "h-9" : size === "sm" ? "h-5" : "h-7";
  return (
    <span
      className={`inline-flex items-center rounded-2xl stage-gradient shadow-[0_8px_24px_-12px_rgba(75,47,214,0.7)] ${h}`}
    >
      <img src={COPA_LOGO_URL} alt="Copa De Playpen" className={`${img} w-auto object-contain`} />
    </span>
  );
}

export function StatusPill({
  status,
  paused,
}: {
  status: AuctionStatus | string;
  paused?: boolean;
}) {
  if (paused) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-amber">
        Paused
      </span>
    );
  }
  const map: Record<string, string> = {
    lobby: "bg-lilac text-violet-deep",
    live: "bg-sold/12 text-sold",
    ended: "bg-muted text-muted-foreground",
  };
  const label: Record<string, string> = { lobby: "Lobby", live: "Live", ended: "Complete" };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] ${map[status] ?? ""}`}
    >
      {status === "live" && <span className="h-2 w-2 animate-pulse rounded-full bg-current" />}
      {label[status] ?? status}
    </span>
  );
}

export function ConnectionDot({ connected }: { connected: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-semibold ${connected ? "text-sold" : "text-destructive"}`}
      title={connected ? "Live connection" : "Reconnecting…"}
    >
      <span
        className={`h-2 w-2 rounded-full ${connected ? "bg-sold" : "animate-pulse bg-destructive"}`}
      />
      {connected ? "Synced" : "Reconnecting"}
    </span>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="label-caps">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-[15px] text-ink outline-none transition placeholder:text-silver-dim focus:border-violet focus:ring-4 focus:ring-violet/15";

export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-violet px-5 py-3 text-sm font-bold text-white shadow-[0_10px_24px_-12px_rgba(109,74,255,0.9)] transition hover:bg-violet-deep disabled:cursor-not-allowed disabled:opacity-40";
export const btnSoft =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-lilac px-4 py-2.5 text-sm font-semibold text-violet-deep transition hover:bg-[#ddd4ff] disabled:cursor-not-allowed disabled:opacity-40";
export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 py-2.5 text-sm font-semibold text-ink transition hover:border-violet/40 hover:bg-lilac-soft disabled:cursor-not-allowed disabled:opacity-40";

/** Big money figure: small taka sign in the body font, number in the display font. */
export function Money({
  value,
  className = "",
}: {
  value: number | string | null | undefined;
  className?: string;
}) {
  if (isUncapped(value)) return <span className={className}>No cap</span>;
  return (
    <span className={`whitespace-nowrap ${className}`}>
      <span className="mr-[0.06em] align-[0.42em] font-sans text-[0.42em] font-bold">
        {CURRENCY}
      </span>
      {formatAmount(value)}
    </span>
  );
}
