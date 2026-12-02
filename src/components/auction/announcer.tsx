import { useEffect, useMemo, useState } from "react";
import type { Auction, LastResult } from "@/lib/auction-types";
import { Money, RollingMoney } from "./brand";

type Result = LastResult & { base?: number; big?: boolean; record?: boolean };

/**
 * Announces each result on every screen at the same moment:
 *  - big-money sales get a full-screen signing reveal
 *  - normal sales, re-auctions and skips get a broadcast lower-third
 */
export function ResultAnnouncer({
  auction,
  names,
  serverOffsetMs,
  userId,
}: {
  auction: Auction;
  names: Record<string, string>;
  serverOffsetMs: number;
  userId: string;
}) {
  const r = auction.last_result as Result | null;
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!r?.at) return;
    const age = Date.now() + serverOffsetMs - Date.parse(r.at);
    if (age > 5000) return;
    setActive(r.at);
    const big = r.result === "sold" && (r.big ?? Number(r.amount) >= Number(auction.marquee_price));
    const t = setTimeout(() => setActive(null), big ? 5600 : 3600);
    return () => clearTimeout(t);
  }, [r?.at, serverOffsetMs, auction.marquee_price]);

  if (!r || active !== r.at) return null;
  const buyer = r.buyer ? (r.buyer === userId ? "You" : (names[r.buyer] ?? "Captain")) : "";
  const big = r.result === "sold" && (r.big ?? Number(r.amount) >= Number(auction.marquee_price));
  if (big) return <BigSigning r={r} buyer={buyer} onDone={() => setActive(null)} />;
  return <LowerThird r={r} buyer={buyer} />;
}

function LowerThird({ r, buyer }: { r: Result; buyer: string }) {
  const label =
    r.result === "sold"
      ? r.how === "assigned"
        ? "Assigned"
        : "Sold"
      : r.result === "requeued"
        ? "Max price reached"
        : "Skipped";
  const tone =
    r.result === "sold" ? "bg-ink" : r.result === "requeued" ? "bg-amber" : "bg-violet-deep";
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 overflow-hidden"
      role="status"
      aria-live="polite"
    >
      <div className="strip mx-auto flex max-w-[1600px] items-stretch">
        <div
          className={`${tone} flex items-center px-6 font-mono text-xs font-semibold uppercase tracking-[0.24em] text-white md:px-10`}
        >
          {label}
        </div>
        <div className="flex flex-1 flex-wrap items-baseline gap-x-6 gap-y-1 bg-white px-6 py-5 md:px-10">
          <span className="font-anton text-4xl uppercase leading-none text-ink md:text-5xl">
            {r.player_name}
          </span>
          {r.result === "sold" && (
            <span className="text-lg font-semibold text-muted-foreground">
              to <span className="text-violet">{buyer}</span> for{" "}
              <Money value={r.amount} className="font-anton text-3xl text-ink" />
            </span>
          )}
          {r.result === "requeued" && (
            <span className="text-lg font-semibold text-muted-foreground">
              Back to the end of the queue for a re-auction
            </span>
          )}
          {r.result === "skipped" && (
            <span className="text-lg font-semibold text-muted-foreground">
              Moved to the back of the queue
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

const SHARD_COLORS = ["#ffffff", "#ffd37e", "#b4beff", "#e8e1ff", "#ffffff", "#ffd37e"];

function BigSigning({ r, buyer, onDone }: { r: Result; buyer: string; onDone: () => void }) {
  const shards = useMemo(
    () =>
      Array.from({ length: 44 }, (_, i) => {
        const angle = (i / 44) * Math.PI * 2 + (i % 3) * 0.21;
        const dist = 260 + ((i * 97) % 340);
        return {
          i,
          x: `${Math.cos(angle) * dist}px`,
          y: `${Math.sin(angle) * dist * 0.75}px`,
          r: `${((i * 53) % 540) - 270}deg`,
          w: 6 + ((i * 7) % 14),
          h: 3 + ((i * 5) % 6),
          c: SHARD_COLORS[i % SHARD_COLORS.length],
        };
      }),
    [],
  );
  const [count, setCount] = useState(Number(r.base ?? 0));
  useEffect(() => {
    const t = setTimeout(() => setCount(Number(r.amount ?? 0)), 900);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [r.amount, onDone]);

  const letters = r.player_name.split("");
  return (
    <div
      className="celebrate fixed inset-0 z-[60] cursor-pointer overflow-hidden bg-[#5a3de6] text-white"
      onClick={onDone}
      role="dialog"
      aria-label={`${r.player_name} signed by ${buyer} for ${r.amount}`}
    >
      <div className="halo pointer-events-none absolute left-1/2 top-[38%] h-[70vmin] w-[70vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(180,190,255,0.55),rgba(90,61,230,0)_65%)]" />
      {[
        { left: "8%", from: "-28deg", to: "18deg", d: "0ms" },
        { left: "50%", from: "22deg", to: "-12deg", d: "120ms" },
        { left: "88%", from: "30deg", to: "-22deg", d: "60ms" },
      ].map((b, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="beam pointer-events-none absolute -top-[10vh] h-[130vh] w-[22vmin] -translate-x-1/2 blur-xl"
          style={{
            left: b.left,
            animationDelay: b.d,
            ["--from" as string]: b.from,
            ["--to" as string]: b.to,
            background: "linear-gradient(180deg, rgba(255,255,255,0.55), rgba(255,255,255,0))",
            clipPath: "polygon(40% 0, 60% 0, 100% 100%, 0 100%)",
          }}
        />
      ))}
      {shards.map((s) => (
        <span
          key={s.i}
          aria-hidden="true"
          className="shard rounded-[1px]"
          style={{
            width: s.w,
            height: s.h,
            background: s.c,
            ["--x" as string]: s.x,
            ["--y" as string]: s.y,
            ["--r" as string]: s.r,
            ["--i" as string]: s.i,
          }}
        />
      ))}

      <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
        <p className="kicker font-mono text-sm uppercase tracking-[0.5em] text-[#ffd37e] md:text-base">
          {r.record ? "Record signing" : "Big-money signing"}
        </p>
        <h2
          className="mt-6 max-w-[16ch] font-anton text-[clamp(4rem,12vw,11rem)] uppercase leading-[0.86]"
          aria-hidden="true"
        >
          {letters.map((ch, i) => (
            <span key={i} className="letter" style={{ ["--i" as string]: i }}>
              {ch === " " ? " " : ch}
            </span>
          ))}
        </h2>
        <div className="late mt-8" style={{ ["--late" as string]: "900ms" }}>
          <RollingMoney
            value={count}
            ms={1400}
            className="font-anton text-[clamp(3.5rem,9vw,8rem)] leading-none text-[#ffd37e]"
          />
        </div>
        <div className="mt-8 flex w-full max-w-xl items-center gap-5">
          <span className="rule h-px flex-1 bg-white/50" />
          <p
            className="late whitespace-nowrap text-xl font-semibold md:text-2xl"
            style={{ ["--late" as string]: "1900ms" }}
          >
            joins{" "}
            <span className="font-anton text-3xl uppercase tracking-wide md:text-4xl">{buyer}</span>
          </p>
          <span className="rule h-px flex-1 bg-white/50" />
        </div>
      </div>
    </div>
  );
}
