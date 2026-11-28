import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ChevronDown,
  FileUp,
  Gavel,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  SkipForward,
  Undo2,
  UserMinus,
  Wallet,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { formatBDT, isUncapped, ordinal } from "@/lib/format";
import {
  buildTeams,
  errMsg,
  nextBidAmount,
  playerFacts,
  playerPhoto,
  type Auction,
  type Bid,
  type Participant,
  type Player,
  type Team,
} from "@/lib/auction-types";
import { useServerNow } from "@/hooks/use-auction-room";
import { Countdown } from "./countdown";
import { PlayerDialog } from "./player-dialog";
import { PlayersCard } from "./host-lobby";
import { Money, btnGhost, btnPrimary, btnSoft } from "./brand";

type Props = {
  auction: Auction;
  players: Player[];
  participants: Participant[];
  bids: Bid[];
  names: Record<string, string>;
  isHost: boolean;
  userId: string;
  serverOffsetMs: number;
};

export function LiveRoom({
  auction,
  players,
  participants,
  bids,
  names,
  isHost,
  userId,
  serverOffsetMs,
}: Props) {
  const player = players.find((p) => p.id === auction.current_player_id) ?? null;
  const teams = useMemo(
    () => buildTeams(participants, players, names),
    [participants, players, names],
  );
  const myTeam = teams.find((t) => t.participant.user_id === userId) ?? null;
  const [editing, setEditing] = useState<Player | null>(null);
  const wide = useMediaQuery("(min-width: 1280px)");

  // Any screen may close the lot once the clock reaches zero; the server
  // accepts only the first call. Host fires at once, captains a moment later.
  const lotKey = `${auction.lot_round}:${auction.lot_deadline}`;
  const finalize = useCallback(() => {
    const round = auction.lot_round;
    const delay = isHost ? 0 : 400 + Math.random() * 700;
    setTimeout(() => {
      supabase
        .rpc("finalize_lot", { _auction_id: auction.id, _lot_round: round })
        .then(({ error }) => {
          if (error) console.warn("finalize_lot", error.message);
        });
    }, delay);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auction.id, lotKey, isHost]);

  const total = players.length;
  const sold = players.filter((p) => p.status === "sold").length;
  const waiting = players.filter((p) => p.status === "pending").length;

  if (!player) {
    return (
      <div className="panel p-12 text-center text-muted-foreground">Loading the next player…</div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Stage
            auction={auction}
            player={player}
            names={names}
            serverOffsetMs={serverOffsetMs}
            onExpire={finalize}
            sold={sold}
            total={total}
            waiting={waiting}
            onEdit={isHost && auction.current_bid === null ? () => setEditing(player) : undefined}
          />
          {myTeam && !isHost && !wide && (
            <CaptainPanel
              auction={auction}
              player={player}
              team={myTeam}
              serverOffsetMs={serverOffsetMs}
            />
          )}
          <BidLadder bids={bids} names={names} userId={userId} />
          {myTeam && !isHost && <MySquad team={myTeam} />}
          {isHost && <HostControls auction={auction} player={player} />}
        </div>

        <aside className="min-w-0 space-y-6">
          {myTeam && !isHost && wide && (
            <CaptainPanel
              auction={auction}
              player={player}
              team={myTeam}
              serverOffsetMs={serverOffsetMs}
              side
            />
          )}
          <TeamsBoard teams={teams} auction={auction} userId={userId} isHost={isHost} />
          <QueuePanel auction={auction} players={players} isHost={isHost} onEdit={setEditing} />
        </aside>
      </div>
      <ResultOverlay
        auction={auction}
        names={names}
        serverOffsetMs={serverOffsetMs}
        userId={userId}
      />
      <PlayerDialog
        player={editing}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
      />
    </div>
  );
}

/* ---------------- The stage: everything about the player on the block ---------------- */
function Stage({
  auction,
  player,
  names,
  serverOffsetMs,
  onExpire,
  sold,
  total,
  waiting,
  onEdit,
}: {
  auction: Auction;
  player: Player;
  names: Record<string, string>;
  serverOffsetMs: number;
  onExpire: () => void;
  sold: number;
  total: number;
  waiting: number;
  onEdit?: () => void;
}) {
  const facts = playerFacts(player);
  const photo = playerPhoto(player);
  const leader = auction.current_bidder ? (names[auction.current_bidder] ?? "Captain") : null;
  const price = auction.current_bid ?? player.base_price;
  const backTimes = player.reschedule_count + player.skip_count;
  const capped = !isUncapped(player.max_price);
  const toMax = capped ? Math.min(1, Number(price) / Number(player.max_price)) : 0;

  return (
    <section className="stage-gradient relative overflow-hidden rounded-[2rem] p-6 text-white shadow-[0_40px_80px_-40px_rgba(75,47,214,0.8)] md:p-10">
      <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-white/18 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em]">
            On the block
          </span>
          <span className="rounded-full bg-white/12 px-3 py-1 text-xs font-semibold">
            Sold {sold}/{total} · {waiting} to go
          </span>
          {player.appearances > 1 && (
            <span className="rounded-full bg-[#ffd166] px-3 py-1 text-xs font-bold uppercase tracking-[0.12em] text-[#3d2a00]">
              {ordinal(player.appearances)} time up{backTimes > 0 ? ` · re-auction` : ""}
            </span>
          )}
          {onEdit && player.needs_reprice && (
            <span className="rounded-full bg-[#ffd166] px-3 py-1 text-xs font-bold text-[#3d2a00]">
              Max price not raised since last time
            </span>
          )}
          {onEdit && (
            <button
              onClick={onEdit}
              className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-violet-deep hover:bg-lilac"
            >
              <Pencil size={12} /> Edit prices
            </button>
          )}
        </div>

        <div className="mt-6 flex items-start gap-6">
          {photo && (
            <img
              src={photo}
              alt={player.name}
              className="hidden h-40 w-32 shrink-0 rounded-2xl object-cover ring-4 ring-white/25 md:block"
            />
          )}
          <div className="min-w-0 flex-1">
            <h2
              key={player.id}
              className="animate-pop-in break-words font-anton text-6xl uppercase leading-[0.9] tracking-tight md:text-8xl 2xl:text-9xl"
            >
              {player.name}
            </h2>
            {facts.length > 0 && (
              <dl className="mt-5 flex flex-wrap gap-2">
                {facts.map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-white/14 px-3 py-2">
                    <dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/70">
                      {k}
                    </dt>
                    <dd className="text-base font-semibold leading-tight">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-2 md:max-w-xl">
          <Mini label="Base price" value={<Money value={player.base_price} />} />
          <Mini label="Max price" value={<Money value={player.max_price} />} />
          <Mini
            label="Raise"
            value={
              <>
                +<Money value={auction.bid_increment} />
              </>
            }
          />
        </div>

        <div className="mt-6 grid grid-cols-[1fr_auto] items-end gap-4 border-t border-white/20 pt-6 md:mt-8 md:gap-8 md:pt-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/75">
              {auction.current_bid === null ? "Opening price" : "Current bid"}
            </p>
            <p
              key={`${auction.current_bid}`}
              className="animate-pop-in font-anton text-6xl leading-none tabular-nums md:text-9xl"
            >
              <Money value={price} />
            </p>
            <p className="mt-3 text-xl font-semibold md:text-2xl">
              {leader ? (
                <>
                  Leading:{" "}
                  <span className="inline-block whitespace-nowrap rounded-lg bg-white px-2 py-0.5 text-violet-deep">
                    {leader}
                  </span>
                </>
              ) : (
                <span className="text-white/75">No bids yet</span>
              )}
            </p>
            {capped && (
              <div className="mt-4 max-w-md">
                <div className="h-2 overflow-hidden rounded-full bg-white/20">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-300"
                    style={{ width: `${toMax * 100}%` }}
                  />
                </div>
                <p className="mt-1 text-xs text-white/75">
                  Reaching the max price sends him to the back of the queue for a re-auction
                </p>
              </div>
            )}
          </div>
          <Countdown
            deadline={auction.lot_deadline}
            remainingMs={auction.lot_remaining_ms}
            paused={auction.paused}
            total={auction.countdown_seconds}
            serverOffsetMs={serverOffsetMs}
            onExpire={onExpire}
          />
        </div>
      </div>
    </section>
  );
}

function Mini({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white/12 px-4 py-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/70">{label}</p>
      <p className="mt-0.5 font-anton text-2xl leading-tight md:text-3xl">{value}</p>
    </div>
  );
}

/* ---------------- Bid ladder ---------------- */
function BidLadder({
  bids,
  names,
  userId,
}: {
  bids: Bid[];
  names: Record<string, string>;
  userId: string;
}) {
  const sorted = [...bids].sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 12);
  return (
    <section className="panel px-5 py-4">
      <div className="flex items-center justify-between">
        <p className="label-caps">Bids on this player</p>
        <span className="text-xs text-muted-foreground">
          {bids.length} bid{bids.length === 1 ? "" : "s"}
        </span>
      </div>
      {sorted.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">
          No bids yet. Opening bid is the base price.
        </p>
      ) : (
        <ol className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {sorted.map((b, i) => (
            <li
              key={b.id}
              className={`shrink-0 rounded-xl px-3 py-2 ${i === 0 ? "animate-pop-in bg-violet text-white" : "bg-lilac-soft text-ink"}`}
            >
              <p className="font-anton text-xl leading-none">
                <Money value={b.amount} />
              </p>
              <p
                className={`mt-1 max-w-[9rem] truncate text-xs font-semibold ${i === 0 ? "text-white/85" : "text-muted-foreground"}`}
              >
                {b.user_id === userId ? "You" : (names[b.user_id] ?? "Captain")}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* ---------------- Captain bid panel ---------------- */
function useMediaQuery(q: string) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [q]);
  return match;
}

function CaptainPanel({
  auction,
  player,
  team,
  serverOffsetMs,
  side = false,
}: {
  auction: Auction;
  player: Player;
  team: Team;
  serverOffsetMs: number;
  side?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const amount = nextBidAmount(auction, player);
  const leading = auction.current_bidder === team.participant.user_id;
  const full = team.roster.length >= auction.squad_size;
  const broke = amount > team.left;
  const hitsMax = !isUncapped(player.max_price) && amount >= Number(player.max_price);
  // Short lock after every bid so simultaneous taps can't race the price.
  const now = useServerNow(serverOffsetMs, 100);
  const coolUntil = auction.last_bid_at
    ? Date.parse(auction.last_bid_at) + auction.bid_cooldown_ms
    : 0;
  const coolLeft = Math.max(0, coolUntil - now);
  const cooling = coolLeft > 0;
  const disabled = busy || auction.paused || leading || full || broke || cooling;

  const bid = useCallback(async () => {
    if (disabled) return;
    setBusy(true);
    const { error } = await supabase.rpc("place_bid", {
      _auction_id: auction.id,
      _player_id: player.id,
      _expected: amount,
    });
    setBusy(false);
    if (error) toast.error(errMsg(error));
  }, [disabled, auction.id, player.id, amount]);

  // Space bar bids (when not typing in a field).
  const bidRef = useRef(bid);
  bidRef.current = bid;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.code !== "Space" || /input|textarea|select/i.test(t.tagName)) return;
      e.preventDefault();
      bidRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const note = auction.paused
    ? "Paused by the auctioneer"
    : leading
      ? "You're winning — wait for another bid"
      : full
        ? `Squad full (${auction.squad_size}). Release a player to bid again`
        : broke
          ? "Not enough purse left"
          : cooling
            ? `Next bid opens in ${(coolLeft / 1000).toFixed(1)}s`
            : hitsMax
              ? "This bid hits the max price — player goes back to the queue"
              : "Tap or press Space to bid";

  return (
    <section
      className={`panel overflow-hidden ${side ? "" : "sticky bottom-3 z-20 shadow-[0_24px_60px_-20px_rgba(45,30,120,0.45)]"}`}
    >
      <div
        className={`grid items-center gap-4 p-3 md:gap-5 md:p-5 ${side ? "grid-cols-1" : "grid-cols-[1fr_auto]"}`}
      >
        <button
          onClick={bid}
          disabled={disabled}
          className={`relative overflow-hidden rounded-2xl px-5 py-4 text-left transition md:px-6 md:py-6 ${disabled ? "cursor-not-allowed bg-muted text-muted-foreground" : "bg-violet text-white shadow-[0_18px_40px_-18px_rgba(109,74,255,1)] hover:bg-violet-deep active:scale-[0.99]"}`}
        >
          <span className="block text-xs font-bold uppercase tracking-[0.18em] opacity-80">
            {auction.current_bid === null ? "Open the bidding" : "Raise to"}
          </span>
          <span className="mt-1 block font-anton text-5xl leading-none md:text-7xl">
            {busy ? "…" : <Money value={amount} />}
          </span>
          <span className="mt-1.5 block text-xs font-semibold opacity-90 md:text-sm">{note}</span>
          {cooling && (
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-1.5 bg-violet transition-[width] duration-100 ease-linear"
              style={{ width: `${(1 - coolLeft / Math.max(1, auction.bid_cooldown_ms)) * 100}%` }}
            />
          )}
        </button>
        <div className={side ? "px-1" : "w-28 md:w-56"}>
          <p className="label-caps flex items-center gap-1.5">
            <Wallet size={12} /> {team.name}
          </p>
          <p
            className={`mt-1 font-anton text-3xl md:text-4xl ${team.left < amount ? "text-destructive" : "text-ink"}`}
          >
            <Money value={team.left} />
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-lilac">
            <div
              className="h-full rounded-full bg-violet"
              style={{
                width: `${Math.max(0, Math.min(100, (team.left / Math.max(1, team.purse)) * 100))}%`,
              }}
            />
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            <span className="hidden md:inline">
              Spent {formatBDT(team.spent)} of {formatBDT(team.purse)} ·{" "}
            </span>
            {team.roster.length}/{auction.squad_size} players
          </p>
        </div>
      </div>
    </section>
  );
}

function MySquad({ team }: { team: Team }) {
  const release = async (p: Player) => {
    if (
      !confirm(
        `Release ${p.name}? You get ${formatBDT(p.sold_price)} back and he returns to the end of the queue.`,
      )
    )
      return;
    const { error } = await supabase.rpc("release_player", { _player_id: p.id });
    if (error) toast.error(errMsg(error));
    else toast.success(`${p.name} released · ${formatBDT(p.sold_price)} back in your purse`);
  };
  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between px-6 pt-5">
        <p className="label-caps">Your squad · {team.name}</p>
        <span className="text-sm font-semibold text-muted-foreground">
          {team.roster.length} players
        </span>
      </div>
      {team.roster.length === 0 && (
        <p className="px-6 pb-5 pt-2 text-sm text-muted-foreground">
          No players yet — win your first bid.
        </p>
      )}
      {team.roster.length > 0 && (
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {team.roster.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 px-6 py-2.5">
              <span className="truncate font-semibold text-ink">{p.name}</span>
              <span className="flex items-center gap-3">
                <span className="text-sm font-semibold text-silver">{formatBDT(p.sold_price)}</span>
                <button
                  onClick={() => release(p)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-muted-foreground hover:bg-destructive/5 hover:text-destructive"
                >
                  <Undo2 size={13} /> Release
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------- Auctioneer controls ---------------- */
function HostControls({ auction, player }: { auction: Auction; player: Player }) {
  const [adding, setAdding] = useState(false);
  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>, ok?: string) => {
    const { error } = await fn();
    if (error) toast.error(errMsg(error));
    else if (ok) toast.success(ok);
  };
  const hasBid = auction.current_bid !== null;

  return (
    <section className="panel p-5 md:p-6">
      <div className="flex items-center justify-between">
        <p className="label-caps">Auctioneer controls</p>
        <button
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet hover:text-violet-deep"
        >
          <FileUp size={14} /> Add players
        </button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        <button
          className={`${btnPrimary} py-4`}
          disabled={!hasBid}
          onClick={() => run(() => supabase.rpc("sell_now", { _auction_id: auction.id }))}
        >
          <Gavel size={16} /> Sold now
        </button>
        <button
          className={`${auction.paused ? btnPrimary : btnSoft} py-4`}
          onClick={() =>
            run(() =>
              supabase.rpc("toggle_pause", { _auction_id: auction.id, _pause: !auction.paused }),
            )
          }
        >
          {auction.paused ? (
            <>
              <Play size={16} /> Resume
            </>
          ) : (
            <>
              <Pause size={16} /> Pause
            </>
          )}
        </button>
        <button
          className={`${btnGhost} py-4`}
          onClick={() => {
            if (
              hasBid &&
              !confirm(
                `Bids are in for ${player.name}. Skip anyway? He goes to the back of the queue and the bids are cleared.`,
              )
            )
              return;
            run(
              () => supabase.rpc("skip_player", { _auction_id: auction.id }),
              `${player.name} moved to the back of the queue`,
            );
          }}
        >
          <SkipForward size={16} /> Skip to back
        </button>
        <button
          className={`${btnGhost} py-4 text-destructive`}
          onClick={() => {
            if (
              !confirm(
                `Remove ${player.name} from this auction entirely? You can restore him later from the queue panel.`,
              )
            )
              return;
            run(
              () => supabase.rpc("withdraw_player", { _player_id: player.id }),
              `${player.name} withdrawn`,
            );
          }}
        >
          <UserMinus size={16} /> Withdraw
        </button>
      </div>
      {adding && (
        <div className="mt-5">
          <PlayersCard auction={auction} players={[]} compact />
        </div>
      )}
    </section>
  );
}

/* ---------------- Teams board ---------------- */
function TeamsBoard({
  teams,
  auction,
  userId,
  isHost,
}: {
  teams: Team[];
  auction: Auction;
  userId: string;
  isHost: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const release = async (p: Player) => {
    if (!confirm(`Release ${p.name} from this team and refund ${formatBDT(p.sold_price)}?`)) return;
    const { error } = await supabase.rpc("release_player", { _player_id: p.id });
    if (error) toast.error(errMsg(error));
  };
  return (
    <section className="panel overflow-hidden">
      <div className="flex items-end justify-between p-5 pb-3">
        <div>
          <p className="label-caps">Squads</p>
          <h3 className="mt-1 font-anton text-3xl uppercase text-ink">Teams</h3>
        </div>
        <span className="text-xs text-muted-foreground">{auction.squad_size} per team</span>
      </div>
      <ul className="divide-y divide-border">
        {teams.map((t) => {
          const mine = t.participant.user_id === userId;
          const leading = auction.current_bidder === t.participant.user_id;
          const showPurse = isHost || mine;
          const expanded = open === t.participant.id;
          return (
            <li key={t.participant.id} className={leading ? "bg-lilac-soft" : ""}>
              <button
                onClick={() => setOpen(expanded ? null : t.participant.id)}
                className="flex w-full items-center gap-3 px-5 py-3 text-left"
              >
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${leading ? "animate-pulse bg-violet" : "bg-[#d9d0ff]"}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">
                    {t.name}
                    {mine && <span className="ml-1.5 text-xs font-bold text-violet">YOU</span>}
                  </span>
                  <span className="mt-1 flex gap-0.5">
                    {Array.from({ length: auction.squad_size }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-1.5 flex-1 rounded-full ${i < t.roster.length ? "bg-violet" : "bg-lilac"}`}
                      />
                    ))}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-sm font-bold text-ink">
                    {t.roster.length}/{auction.squad_size}
                  </span>
                  {showPurse && (
                    <span className="block text-xs font-semibold text-muted-foreground">
                      {formatBDT(t.left)} left
                    </span>
                  )}
                </span>
                <ChevronDown
                  size={15}
                  className={`shrink-0 text-silver-dim transition ${expanded ? "rotate-180" : ""}`}
                />
              </button>
              {expanded && (
                <ul className="space-y-1 px-5 pb-3">
                  {t.roster.length === 0 && (
                    <li className="text-sm text-muted-foreground">No players yet</li>
                  )}
                  {t.roster.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-sm ring-1 ring-border"
                    >
                      <span className="truncate font-medium">{p.name}</span>
                      <span className="flex items-center gap-2">
                        <span className="font-semibold text-silver">{formatBDT(p.sold_price)}</span>
                        {isHost && (
                          <button
                            onClick={() => release(p)}
                            className="text-muted-foreground hover:text-destructive"
                            aria-label={`Release ${p.name}`}
                          >
                            <Undo2 size={13} />
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------------- Queue ---------------- */
function QueuePanel({
  auction,
  players,
  isHost,
  onEdit,
}: {
  auction: Auction;
  players: Player[];
  isHost: boolean;
  onEdit: (p: Player) => void;
}) {
  const upcoming = players.filter(
    (p) => p.status === "pending" && p.id !== auction.current_player_id,
  );
  const withdrawn = players.filter((p) => p.status === "withdrawn");
  const restore = async (p: Player) => {
    const { error } = await supabase.rpc("restore_player", { _player_id: p.id });
    if (error) toast.error(errMsg(error));
    else toast.success(`${p.name} back in the queue`);
  };

  return (
    <section className="panel overflow-hidden">
      <div className="p-5 pb-3">
        <p className="label-caps">Queue</p>
        <h3 className="mt-1 font-anton text-3xl uppercase text-ink">Up next · {upcoming.length}</h3>
        {!isHost && (
          <p className="mt-1 text-sm text-muted-foreground">
            Names are revealed when the auctioneer calls them.
          </p>
        )}
      </div>
      {isHost && (
        <ul className="max-h-[420px] divide-y divide-border overflow-y-auto border-t border-border">
          {upcoming.length === 0 && (
            <li className="px-5 py-4 text-sm text-muted-foreground">
              This is the last player in the queue.
            </li>
          )}
          {upcoming.map((p) => {
            const back = p.reschedule_count + p.skip_count;
            return (
              <li key={p.id} className="flex items-center gap-3 px-5 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatBDT(p.base_price)} → {formatBDT(p.max_price)}
                    {p.needs_reprice ? (
                      <span className="ml-1.5 rounded bg-amber/15 px-1.5 py-0.5 font-bold text-amber">
                        Set new max
                      </span>
                    ) : (
                      back > 0 && (
                        <span className="ml-1.5 rounded bg-lilac px-1.5 py-0.5 font-bold text-violet-deep">
                          back ×{back}
                        </span>
                      )
                    )}
                  </p>
                </div>
                <button
                  onClick={() => onEdit(p)}
                  className="rounded-lg p-1.5 text-muted-foreground hover:bg-lilac hover:text-violet"
                  aria-label={`Edit ${p.name}`}
                >
                  <Pencil size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {isHost && withdrawn.length > 0 && (
        <div className="border-t border-border bg-lilac-soft px-5 py-3">
          <p className="label-caps">Withdrawn</p>
          <ul className="mt-2 space-y-1">
            {withdrawn.map((p) => (
              <li key={p.id} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground line-through">{p.name}</span>
                <button
                  onClick={() => restore(p)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-violet"
                >
                  <RotateCcw size={12} /> Restore
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ---------------- Sold / re-queued announcement ---------------- */
function ResultOverlay({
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
  const r = auction.last_result;
  const [visible, setVisible] = useState<string | null>(null);
  useEffect(() => {
    if (!r?.at) return;
    const age = Date.now() + serverOffsetMs - Date.parse(r.at);
    if (age > 6000) return;
    setVisible(r.at);
    const t = setTimeout(() => setVisible(null), 3200);
    return () => clearTimeout(t);
  }, [r?.at, serverOffsetMs]);

  if (!r || visible !== r.at) return null;
  const buyer = r.buyer ? (r.buyer === userId ? "You" : (names[r.buyer] ?? "Captain")) : "";
  const tone = r.result === "sold" ? "bg-sold" : r.result === "requeued" ? "bg-amber" : "bg-violet";
  return (
    <div
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#1d1740]/30 p-6"
      onClick={() => setVisible(null)}
    >
      <div className="animate-pop-in w-full max-w-2xl overflow-hidden rounded-[2rem] bg-white text-center shadow-2xl">
        <div className={`${tone} py-3 font-anton text-2xl uppercase tracking-[0.2em] text-white`}>
          {r.result === "sold" ? "Sold" : r.result === "requeued" ? "Max price reached" : "Skipped"}
        </div>
        <div className="px-8 py-8">
          <p className="font-anton text-6xl uppercase leading-none text-ink md:text-7xl">
            {r.player_name}
          </p>
          {r.result === "sold" && (
            <p className="mt-4 text-2xl font-semibold text-ink">
              to <span className="text-violet">{buyer}</span> for{" "}
              <Money value={r.amount} className="font-anton text-4xl" />
            </p>
          )}
          {r.result === "requeued" && (
            <p className="mt-4 text-xl font-semibold text-muted-foreground">
              Back to the end of the queue. The auctioneer sets a higher max price for the
              re-auction.
            </p>
          )}
          {r.result === "skipped" && (
            <p className="mt-4 text-xl font-semibold text-muted-foreground">
              Moved to the back of the queue
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
