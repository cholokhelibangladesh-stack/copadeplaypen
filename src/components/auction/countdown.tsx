import { useEffect, useRef } from "react";
import { useServerNow } from "@/hooks/use-auction-room";

type Props = {
  deadline: string | null;
  remainingMs: number | null;
  paused: boolean;
  total: number;
  serverOffsetMs: number;
  /** Called when the clock hits zero, then every 2.5s until the lot changes. */
  onExpire?: () => void;
  size?: "md" | "lg";
};

export function Countdown({
  deadline,
  remainingMs,
  paused,
  total,
  serverOffsetMs,
  onExpire,
  size = "lg",
}: Props) {
  const now = useServerNow(serverOffsetMs, 100);
  const running = !!deadline && !paused;
  // The deadline includes the short post-bid lock, so the clock holds at full until it ends.
  const msLeft = running
    ? Math.min(total * 1000, Math.max(0, Date.parse(deadline!) - now))
    : paused && remainingMs !== null
      ? remainingMs
      : total * 1000;
  const secs = Math.ceil(msLeft / 1000);
  const frac = Math.max(0, Math.min(1, msLeft / (total * 1000)));
  const expired = running && msLeft <= 0;
  const urgent = running && secs <= 3;

  const cb = useRef(onExpire);
  cb.current = onExpire;
  useEffect(() => {
    if (!expired) return;
    cb.current?.();
    const t = setInterval(() => cb.current?.(), 2500);
    return () => clearInterval(t);
  }, [expired, deadline]);

  const dim = size === "lg" ? "h-28 w-28 md:h-48 md:w-48" : "h-24 w-24";
  const r = 45;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col items-center">
      <div className={`relative ${dim}`}>
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="6"
          />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            stroke={urgent ? "#ffd166" : "#ffffff"}
            strokeDasharray={c}
            strokeDashoffset={c * (1 - frac)}
            style={{ transition: "stroke-dashoffset 100ms linear" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`font-anton tabular-nums leading-none ${size === "lg" ? "text-5xl md:text-8xl" : "text-4xl"} ${urgent ? "text-[#ffd166]" : "text-white"}`}
          >
            {String(secs).padStart(2, "0")}
          </span>
        </div>
      </div>
      <p className="mt-2 text-center text-[10px] font-bold uppercase tracking-[0.16em] text-white/80 md:text-xs">
        {paused
          ? "Paused"
          : !deadline
            ? "Waiting for first bid"
            : expired
              ? "Going… gone"
              : "Seconds left"}
      </p>
    </div>
  );
}
