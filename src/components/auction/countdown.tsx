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
};

/**
 * Every screen counts down to the same server deadline, corrected for its
 * own clock drift, so all captains see the same second at the same time.
 */
export function Countdown({
  deadline,
  remainingMs,
  paused,
  total,
  serverOffsetMs,
  onExpire,
}: Props) {
  const now = useServerNow(serverOffsetMs, 100);
  const running = !!deadline && !paused;
  // The deadline includes the short pause after a bid, so the clock holds at full until it ends.
  const msLeft = running
    ? Math.min(total * 1000, Math.max(0, Date.parse(deadline!) - now))
    : paused && remainingMs !== null
      ? Math.min(total * 1000, remainingMs)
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

  const r = 46;
  const c = 2 * Math.PI * r;
  const caption = paused
    ? "Paused"
    : !deadline
      ? "Waiting for the first bid"
      : expired
        ? "Going, gone"
        : "Seconds";
  return (
    <div
      className="flex flex-col items-center"
      data-testid="countdown"
      data-ms={Math.round(msLeft)}
      data-secs={secs}
      role="timer"
      aria-live="off"
      aria-label={`${secs} seconds left`}
    >
      <div className="relative h-28 w-28 md:h-44 md:w-44">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="1.5"
          />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            stroke={urgent ? "#ffd37e" : "#ffffff"}
            strokeDasharray={c}
            strokeDashoffset={c * (1 - frac)}
            style={{ transition: "stroke-dashoffset 100ms linear, stroke 300ms ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
          <span
            key={secs}
            className={`digit-in font-anton text-5xl leading-none tabular-nums md:text-8xl ${urgent ? "text-[#ffd37e]" : "text-white"}`}
          >
            {String(secs).padStart(2, "0")}
          </span>
        </div>
      </div>
      <p
        key={caption}
        className="digit-in mt-3 text-center font-mono text-[10px] uppercase tracking-[0.22em] text-white/75 md:text-[11px]"
      >
        {caption}
      </p>
    </div>
  );
}
