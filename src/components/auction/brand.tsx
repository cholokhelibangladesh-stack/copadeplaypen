import { useEffect, useRef, useState } from "react";
import { COPA_LOGO_URL } from "@/lib/brand-assets";
import type { AuctionStatus } from "@/lib/auction-types";
import { CURRENCY, formatAmount, isUncapped } from "@/lib/format";

/** Copa logo on a violet tile so the white mark stays visible on the light theme. */
export function Wordmark({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const h = size === "lg" ? "h-14 px-5" : size === "sm" ? "h-10 px-3" : "h-11 px-4";
  const img = size === "lg" ? "h-9" : size === "sm" ? "h-6" : "h-7";
  return (
    <span className={`inline-flex items-center rounded-xl bg-violet ${h}`}>
      <img src={COPA_LOGO_URL} alt="Copa De Playpen" className={`${img} w-auto object-contain`} />
    </span>
  );
}

/** Plain-text status: no dots, no badges. */
export function StatusText({
  status,
  paused,
}: {
  status: AuctionStatus | string;
  paused?: boolean;
}) {
  const label = paused
    ? "Paused"
    : (({ lobby: "Lobby", live: "Live", ended: "Complete" } as Record<string, string>)[status] ??
      status);
  const tone = paused ? "text-amber" : status === "live" ? "text-violet" : "text-muted-foreground";
  return (
    <span
      key={label}
      className={`digit-in font-mono text-[11px] font-semibold uppercase tracking-[0.22em] ${tone}`}
    >
      {label}
    </span>
  );
}

export function SyncText({ connected }: { connected: boolean }) {
  return (
    <span
      key={String(connected)}
      className={`digit-in font-mono text-[11px] uppercase tracking-[0.18em] ${connected ? "text-muted-foreground" : "text-destructive"}`}
    >
      {connected ? "In sync" : "Reconnecting"}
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
      <div className="mt-2">{children}</div>
      {hint && (
        <span className="mt-2 block text-[13px] leading-relaxed text-muted-foreground">{hint}</span>
      )}
    </label>
  );
}

export function SectionHead({
  n,
  title,
  aside,
}: {
  n?: string;
  title: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-4 pb-5">
      <div className="flex items-baseline gap-4">
        {n && <span className="font-mono text-xs text-silver-dim">{n}</span>}
        <h3 className="font-anton text-3xl uppercase leading-none text-ink md:text-4xl">{title}</h3>
      </div>
      {aside}
    </div>
  );
}

export const inputCls =
  "w-full rounded-none border-0 border-b-2 border-[#ddd5fb] bg-transparent px-0 py-2.5 text-[17px] font-medium text-ink outline-none transition-colors placeholder:text-silver-dim focus:border-violet";

export const btnPrimary =
  "press inline-flex items-center justify-center gap-2 rounded-xl bg-violet px-6 py-3.5 text-sm font-bold tracking-wide text-white hover:bg-violet-deep disabled:cursor-not-allowed disabled:bg-[#cfc6f5]";
export const btnSoft =
  "press inline-flex items-center justify-center gap-2 rounded-xl bg-lilac px-5 py-3 text-sm font-bold text-violet-deep hover:bg-[#ddd4ff] disabled:cursor-not-allowed disabled:opacity-40";
export const btnGhost =
  "press inline-flex items-center justify-center gap-2 rounded-xl border border-[#ddd5fb] px-5 py-3 text-sm font-semibold text-ink hover:border-violet hover:text-violet disabled:cursor-not-allowed disabled:opacity-40";
export const btnText =
  "press inline-flex items-center gap-1 text-sm font-semibold text-violet underline decoration-[#cfc3ff] decoration-2 underline-offset-4 hover:decoration-violet disabled:opacity-40";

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

/** Money that rolls from its previous value to the new one. */
export function RollingMoney({
  value,
  className = "",
  ms = 450,
  testId,
}: {
  value: number;
  className?: string;
  ms?: number;
  testId?: string;
}) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const b = value;
    if (a === b) return;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(a + (b - a) * e));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = b;
    };
  }, [value, ms]);
  return (
    <span data-testid={testId} data-value={value} className="contents">
      <Money value={shown} className={className} />
    </span>
  );
}

/** Player name that rises word by word out of a mask. */
export function RevealName({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={className} aria-label={text}>
      {text.split(/\s+/).map((w, i) => (
        <span key={`${text}-${i}`} className="mask-word" aria-hidden="true">
          <span style={{ ["--i" as string]: i }}>{w}</span>
          {" "}
        </span>
      ))}
    </span>
  );
}
