import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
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
  type Sponsor,
  type Team,
} from "@/lib/auction-types";
import { useServerNow } from "@/hooks/use-auction-room";
import { Countdown } from "./countdown";
import { PlayerDialog } from "./player-dialog";
import { PlayersCard } from "./host-lobby";
import { ResultAnnouncer } from "./announcer";
import { SponsorBand, TitleSponsorMark } from "./sponsors";
import {
  Money,
  RevealName,
  RollingMoney,
  btnGhost,
  btnPrimary,
  btnSoft,
  btnText,
  inputCls,
} from "./brand";

type Props = {
  auction: Auction;
  players: Player[];
  participants: Participant[];
  bids: Bid[];
  sponsors: Sponsor[];
  names: Record<string, string>;
  isHost: boolean;
  userId: string;
  serverOffsetMs: number;
};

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

export function LiveRoom({
  auction,
  players,
  participants,
  bids,
  sponsors,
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

  const total = players.filter((p) => p.status !== "withdrawn").length;
  const sold = players.filter((p) => p.status === "sold").length;

  if (!player) {
    return (
      <p className="py-24 text-center font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
        Bringing up the next player
      </p>
    );
  }

  const bidPanel = myTeam && !isHost && (
    <CaptainBid
      auction={auction}
      player={player}
      team={myTeam}
      serverOffsetMs={serverOffsetMs}
      side={wide}
    />
  );

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[minmax(0,1fr)_400px] xl:gap-14">
        <div className="min-w-0">
          <Stage
            auction={auction}
            player={player}
            names={names}
            sponsors={sponsors}
            serverOffsetMs={serverOffsetMs}
            onExpire={finalize}
            sold={sold}
            total={total}
            isHost={isHost}
            onEdit={() => setEditing(player)}
          />
          {!wide && bidPanel}
          <BidFeed bids={bids} names={names} userId={userId} />
          {isHost && (
            <HostDesk
              auction={auction}
              player={player}
              players={players}
              teams={teams}
              onEdit={setEditing}
              part={wide ? "queue" : "all"}
            />
          )}
        </div>

        <aside className="min-w-0 space-y-12">
          {wide && bidPanel}
          {wide && isHost && (
            <HostDesk
              auction={auction}
              player={player}
              players={players}
              teams={teams}
              onEdit={setEditing}
              part="controls"
            />
          )}
          <TeamsTable teams={teams} auction={auction} userId={userId} isHost={isHost} />
          {myTeam && !isHost && <MySquad team={myTeam} />}
          {!isHost && <QueueCount players={players} auction={auction} />}
        </aside>
      </div>

      <div className="mt-16">
        <SponsorBand sponsors={sponsors} />
      </div>

      <ResultAnnouncer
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

/* ---------------- The stage ---------------- */
function Stage({
  auction,
  player,
  names,
  sponsors,
  serverOffsetMs,
  onExpire,
  sold,
  total,
  isHost,
  onEdit,
}: {
  auction: Auction;
  player: Player;
  names: Record<string, string>;
  sponsors: Sponsor[];
  serverOffsetMs: number;
  onExpire: () => void;
  sold: number;
  total: number;
  isHost: boolean;
  onEdit: () => void;
}) {
  const facts = playerFacts(player);
  const photo = playerPhoto(player);
  const leader = auction.current_bidder ? (names[auction.current_bidder] ?? "Captain") : null;
  const price = Number(auction.current_bid ?? player.base_price);
  const canEdit = isHost && auction.current_bid === null;

  return (
    <section
      key={player.id}
      className="relative overflow-hidden rounded-[28px] bg-violet text-white"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(180,190,255,0.45),rgba(124,92,255,0)_70%)]"
      />
      <div className="relative px-6 py-7 md:px-12 md:py-11">
        <div className="enter flex flex-wrap items-center gap-x-6 gap-y-3 font-mono text-[11px] uppercase tracking-[0.2em] text-white/80">
          <span>
            Lot {String(sold + 1).padStart(2, "0")} of {String(total).padStart(2, "0")}
          </span>
          {player.appearances > 1 && (
            <span className="text-[#ffd37e]">{ordinal(player.appearances)} time on the block</span>
          )}
          {canEdit && player.needs_reprice && (
            <span className="text-[#ffd37e]">Max price not raised since he came back</span>
          )}
          <span className="ml-auto flex items-center gap-5">
            {canEdit && (
              <button
                onClick={onEdit}
                className="press rounded-full bg-white px-4 py-2 font-sans text-xs font-bold normal-case tracking-normal text-violet-deep hover:bg-lilac"
              >
                Edit prices
              </button>
            )}
            <TitleSponsorMark sponsors={sponsors} />
          </span>
        </div>

        <div className="mt-8 flex items-start gap-8">
          {photo && (
            <img
              src={photo}
              alt={player.name}
              className="enter hidden h-48 w-36 shrink-0 rounded-2xl object-cover md:block"
              style={{ ["--d" as string]: 1 }}
            />
          )}
          <div className="min-w-0 flex-1">
            <h2
              data-testid="stage-name"
              data-name={player.name}
              className="break-words font-anton text-[clamp(3.5rem,8.5vw,8.5rem)] uppercase leading-[0.88] tracking-tight"
            >
              <RevealName text={player.name} />
            </h2>
            {facts.length > 0 && (
              <dl className="mt-7 flex flex-wrap gap-y-4">
                {facts.map(([k, v], i) => (
                  <div
                    key={k}
                    className="enter border-l border-white/25 pl-4 pr-8 first:border-l-0 first:pl-0"
                    style={{ ["--d" as string]: i + 2 }}
                  >
                    <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/65">
                      {k}
                    </dt>
                    <dd className="mt-1 text-lg font-semibold leading-tight">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>

        <dl className="enter mt-9 grid max-w-xl grid-cols-3" style={{ ["--d" as string]: 3 }}>
          {[
            ["Base", <Money key="b" value={player.base_price} />],
            ["Max", <Money key="m" value={player.max_price} />],
            [
              "Raise",
              <span key="r">
                +<Money value={auction.bid_increment} />
              </span>,
            ],
          ].map(([k, v], i) => (
            <div key={String(k)} className={i ? "border-l border-white/25 pl-5" : ""}>
              <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/65">
                {k}
              </dt>
              <dd className="mt-1 font-anton text-3xl leading-none md:text-4xl">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-10 grid grid-cols-[1fr_auto] items-end gap-6 border-t border-white/20 pt-8 md:gap-10">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/75">
              {auction.current_bid === null ? "Opening price" : "Current bid"}
            </p>
            <RollingMoney
              testId="stage-price"
              value={price}
              className="block font-anton text-[clamp(3.75rem,9vw,9rem)] leading-[0.9] tabular-nums"
            />
            <p
              className="mt-4 text-lg font-semibold md:text-2xl"
              data-testid="stage-leader"
              data-leader={leader ?? ""}
            >
              {leader ? (
                <span key={leader} className="digit-in">
                  <span className="text-white/70">Leading </span>
                  <span className="font-anton uppercase tracking-wide">{leader}</span>
                </span>
              ) : (
                <span className="text-white/70">No bids yet</span>
              )}
            </p>
            {!isUncapped(player.max_price) && (
              <p className="mt-3 text-sm text-white/70">
                Reaching <Money value={player.max_price} /> sends him to the back of the queue for a
                re-auction.
              </p>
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

/* ---------------- Bid feed ---------------- */
function BidFeed({
  bids,
  names,
  userId,
}: {
  bids: Bid[];
  names: Record<string, string>;
  userId: string;
}) {
  const sorted = [...bids].sort((a, b) => Number(b.amount) - Number(a.amount)).slice(0, 8);
  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between">
        <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          Bids on this player
        </h3>
        <span className="font-mono text-[11px] text-muted-foreground">{bids.length}</span>
      </div>
      {sorted.length === 0 ? (
        <p className="mt-4 text-[15px] text-muted-foreground">Opening bid is the base price.</p>
      ) : (
        <ol className="mt-4 flex overflow-x-auto hairline-t">
          {sorted.map((b, i) => (
            <li
              key={b.id}
              className={`feed-in shrink-0 py-4 pr-8 ${i ? "border-l border-[var(--hair)] pl-6" : ""}`}
            >
              <p
                className={`font-anton text-2xl leading-none ${i === 0 ? "text-violet" : "text-silver-dim"}`}
              >
                <Money value={b.amount} />
              </p>
              <p
                className={`mt-1.5 max-w-[10rem] truncate text-sm font-semibold ${i === 0 ? "text-ink" : "text-muted-foreground"}`}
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

/* ---------------- Captain: bid ---------------- */
function CaptainBid({
  auction,
  player,
  team,
  serverOffsetMs,
  side,
}: {
  auction: Auction;
  player: Player;
  team: Team;
  serverOffsetMs: number;
  side: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const amount = nextBidAmount(auction, player);
  const leading = auction.current_bidder === team.participant.user_id;
  const full = team.roster.length >= auction.squad_size;
  const broke = amount > team.left;
  const hitsMax = !isUncapped(player.max_price) && amount >= Number(player.max_price);

  // Short lock after every bid (and while a new player is revealed).
  const now = useServerNow(serverOffsetMs, 100);
  const coolUntil = auction.last_bid_at
    ? Date.parse(auction.last_bid_at) + auction.bid_cooldown_ms
    : 0;
  const coolLeft = Math.max(0, coolUntil - now);
  const cooling = coolLeft > 0;
  const disabled = busy || auction.paused || leading || full || broke || cooling;
  // Compact clock for the phone bar, where the big timer may be off-screen.
  const total = auction.countdown_seconds * 1000;
  const clockMs = auction.paused
    ? Math.min(total, auction.lot_remaining_ms ?? total)
    : auction.lot_deadline
      ? Math.min(total, Math.max(0, Date.parse(auction.lot_deadline) - now))
      : total;
  const clockSecs = Math.ceil(clockMs / 1000);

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

  const bidRef = useRef(bid);
  bidRef.current = bid;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.code !== "Space" || /input|textarea|select|button/i.test(t.tagName)) return;
      e.preventDefault();
      bidRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const note = auction.paused
    ? "Paused by the auctioneer"
    : leading
      ? "You hold the highest bid"
      : full
        ? `Squad full at ${auction.squad_size}`
        : broke
          ? "Not enough purse left"
          : cooling
            ? auction.current_bid === null
              ? `Bidding opens in ${(coolLeft / 1000).toFixed(1)}s`
              : `Next bid in ${(coolLeft / 1000).toFixed(1)}s`
            : hitsMax
              ? "Hits the max price: he goes back to the queue"
              : "Tap, or press Space";

  const wrap = side
    ? "enter"
    : "sticky bottom-0 z-30 -mx-4 mt-8 border-t border-[var(--hair)] bg-[#f5f2ff]/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8";

  return (
    <section className={wrap}>
      {side && (
        <h3 className="mb-4 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          Your bid
        </h3>
      )}
      <div className={side ? "space-y-6" : "grid grid-cols-[1fr_auto] items-center gap-5"}>
        <button
          onClick={bid}
          disabled={disabled}
          data-testid="bid-button"
          data-amount={amount}
          className={`press w-full rounded-2xl px-6 py-5 text-left md:py-6 ${disabled ? "cursor-not-allowed bg-[#e4ddfb] text-[#8a84ad]" : "bg-violet text-white hover:bg-violet-deep"}`}
        >
          <span className="block font-mono text-[11px] uppercase tracking-[0.2em] opacity-80">
            {auction.current_bid === null ? "Open at" : "Raise to"}
          </span>
          <span
            key={amount}
            className="digit-in mt-1 block font-anton text-5xl leading-none md:text-6xl"
          >
            {busy ? "Sending" : <Money value={amount} />}
          </span>
          <span className="mt-2 block text-sm font-semibold tabular-nums opacity-90">{note}</span>
        </button>
        <div
          className={side ? "grid grid-cols-2 gap-6 hairline-t pt-5" : "w-28 text-right md:w-48"}
        >
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Purse left
            </p>
            <RollingMoney
              testId="purse-left"
              value={team.left}
              className={`block font-anton text-3xl leading-tight md:text-4xl ${team.left < amount ? "text-destructive" : "text-ink"}`}
            />
          </div>
          {side ? (
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Squad
              </p>
              <p className="font-anton text-3xl leading-tight text-ink md:text-4xl">
                {team.roster.length}
                <span className="text-silver-dim">/{auction.squad_size}</span>
              </p>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              <span
                key={clockSecs}
                className={`digit-in mr-1 font-anton text-base ${auction.lot_deadline && clockSecs <= 3 ? "text-amber" : "text-ink"}`}
              >
                {String(clockSecs).padStart(2, "0")}s
              </span>
              · {team.roster.length}/{auction.squad_size}
            </p>
          )}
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
    else toast.success(`${p.name} released. ${formatBDT(p.sold_price)} is back in your purse`);
  };
  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h3 className="font-anton text-3xl uppercase text-ink">Your squad</h3>
        <span className="font-mono text-[11px] text-muted-foreground">
          spent {formatBDT(team.spent)}
        </span>
      </div>
      {team.roster.length === 0 ? (
        <p className="mt-4 text-[15px] text-muted-foreground">
          Win your first bid to start the squad.
        </p>
      ) : (
        <ul className="mt-4 hairline-t">
          {team.roster.map((p, i) => (
            <li
              key={p.id}
              className="enter flex items-center justify-between gap-3 hairline-b py-3"
              style={{ ["--d" as string]: i }}
            >
              <span className="truncate font-semibold text-ink">{p.name}</span>
              <span className="flex items-center gap-4">
                <Money value={p.sold_price} className="font-anton text-xl text-silver" />
                <button onClick={() => release(p)} className={btnText}>
                  Release
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function QueueCount({ players, auction }: { players: Player[]; auction: Auction }) {
  const waiting = players.filter(
    (p) => p.status === "pending" && p.id !== auction.current_player_id,
  ).length;
  return (
    <section className="hairline-t pt-6">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
        Still to come
      </p>
      <p className="mt-1 font-anton text-5xl text-ink">{waiting}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Names are revealed when the auctioneer calls them.
      </p>
    </section>
  );
}

/* ---------------- Teams ---------------- */
function TeamsTable({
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
    if (!confirm(`Release ${p.name} and refund ${formatBDT(p.sold_price)}?`)) return;
    const { error } = await supabase.rpc("release_player", { _player_id: p.id });
    if (error) toast.error(errMsg(error));
  };
  return (
    <section className="enter" style={{ ["--d" as string]: 2 }}>
      <div className="flex items-baseline justify-between">
        <h3 className="font-anton text-3xl uppercase text-ink">Teams</h3>
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
          {auction.squad_size} per squad
        </span>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_auto_auto] gap-x-5 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        <span>Captain</span>
        <span className="text-right">Squad</span>
        <span className="w-20 text-right">{isHost ? "Purse" : ""}</span>
      </div>
      <ul className="mt-2 hairline-t">
        {teams.map((t) => {
          const mine = t.participant.user_id === userId;
          const leading = auction.current_bidder === t.participant.user_id;
          const showPurse = isHost || mine;
          const expanded = open === t.participant.id;
          return (
            <li key={t.participant.id} className="hairline-b">
              <button
                onClick={() => setOpen(expanded ? null : t.participant.id)}
                aria-expanded={expanded}
                key={leading ? `lead-${auction.lot_round}-${auction.current_bid}` : "idle"}
                className={`press grid w-full grid-cols-[1fr_auto_auto] items-baseline gap-x-5 px-1 py-3.5 text-left ${leading ? "lead-wash" : ""}`}
              >
                <span
                  className={`truncate text-[15px] font-semibold ${leading ? "text-violet" : "text-ink"}`}
                >
                  {t.name}
                  {mine && (
                    <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.16em] text-violet">
                      you
                    </span>
                  )}
                </span>
                <span className="font-mono text-sm tabular-nums text-ink">
                  {t.roster.length}/{auction.squad_size}
                </span>
                <span className="w-20 text-right font-mono text-sm tabular-nums text-muted-foreground">
                  {showPurse ? formatBDT(t.left).replace("৳ ", "") : ""}
                </span>
              </button>
              <div
                className={`grid transition-[grid-template-rows] duration-300 ease-out ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
              >
                <ul className="min-h-0 overflow-hidden">
                  {t.roster.length === 0 && (
                    <li className="px-1 pb-3 text-sm text-muted-foreground">No players yet</li>
                  )}
                  {t.roster.map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-1 pb-2.5 text-sm"
                    >
                      <span className="truncate text-ink">{p.name}</span>
                      <span className="flex items-center gap-3">
                        <span className="font-mono tabular-nums text-muted-foreground">
                          {formatBDT(p.sold_price)}
                        </span>
                        {isHost && (
                          <button onClick={() => release(p)} className={btnText}>
                            Release
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------------- Auctioneer desk ---------------- */
function HostDesk({
  auction,
  player,
  players,
  teams,
  onEdit,
  part = "all",
}: {
  auction: Auction;
  player: Player;
  players: Player[];
  teams: Team[];
  onEdit: (p: Player) => void;
  part?: "all" | "controls" | "queue";
}) {
  const [panel, setPanel] = useState<null | "assign" | "add">(null);
  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>, ok?: string) => {
    const { error } = await fn();
    if (error) toast.error(errMsg(error));
    else if (ok) toast.success(ok);
  };
  const hasBid = auction.current_bid !== null;
  const upcoming = players.filter(
    (p) => p.status === "pending" && p.id !== auction.current_player_id,
  );
  const withdrawn = players.filter((p) => p.status === "withdrawn");

  return (
    <section className={part === "controls" ? "enter" : "mt-12"}>
      {part !== "queue" && (
        <>
          <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
            Auctioneer
          </h3>
          <div
            className={`mt-4 grid grid-cols-2 gap-3 ${part === "controls" ? "" : "md:grid-cols-4"}`}
          >
            <button
              className={`${btnPrimary} py-4`}
              disabled={!hasBid}
              onClick={() => run(() => supabase.rpc("sell_now", { _auction_id: auction.id }))}
            >
              Sold now
            </button>
            <button
              className={`${auction.paused ? btnPrimary : btnSoft} py-4`}
              onClick={() =>
                run(() =>
                  supabase.rpc("toggle_pause", {
                    _auction_id: auction.id,
                    _pause: !auction.paused,
                  }),
                )
              }
            >
              {auction.paused ? "Resume" : "Pause"}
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
              Skip to back
            </button>
            <button
              className={`${btnGhost} py-4`}
              disabled={!hasBid}
              onClick={() => {
                if (!confirm(`Clear every bid on ${player.name} and start him again?`)) return;
                run(() => supabase.rpc("reset_lot", { _auction_id: auction.id }), "Bidding reset");
              }}
            >
              Reset bidding
            </button>
          </div>
          <div className="mt-5 flex flex-wrap gap-x-7 gap-y-3">
            <button
              className={btnText}
              onClick={() => setPanel(panel === "assign" ? null : "assign")}
            >
              Hand to a captain
            </button>
            <button className={btnText} onClick={() => setPanel(panel === "add" ? null : "add")}>
              Add players
            </button>
            <button
              className={`${btnText} text-destructive`}
              onClick={() => {
                if (
                  !confirm(
                    `Take ${player.name} out of this auction? You can restore him from the queue.`,
                  )
                )
                  return;
                run(
                  () => supabase.rpc("withdraw_player", { _player_id: player.id }),
                  `${player.name} withdrawn`,
                );
              }}
            >
              Withdraw player
            </button>
          </div>
          {panel === "assign" && (
            <AssignForm
              player={player}
              teams={teams}
              squad={auction.squad_size}
              onDone={() => setPanel(null)}
            />
          )}
          {panel === "add" && (
            <div className="sheet-in mt-6">
              <PlayersCard auction={auction} players={[]} compact />
            </div>
          )}
        </>
      )}
      {part !== "controls" && (
        <div className={part === "queue" ? "" : "mt-12"}>
          <div className="flex items-baseline justify-between">
            <h3 className="font-anton text-3xl uppercase text-ink">Up next</h3>
            <span className="font-mono text-[11px] text-muted-foreground">
              {upcoming.length} waiting
            </span>
          </div>
          {upcoming.length === 0 ? (
            <p className="mt-4 text-[15px] text-muted-foreground">
              This is the last player in the queue.
            </p>
          ) : (
            <ol className="mt-4 flex snap-x gap-0 overflow-x-auto pb-2 hairline-t">
              {upcoming.map((p, i) => (
                <li key={p.id} className="snap-start">
                  <button
                    onClick={() => onEdit(p)}
                    className={`press block w-56 py-4 pr-6 text-left hover:text-violet ${i ? "border-l border-[var(--hair)] pl-5" : ""}`}
                  >
                    <span className="font-mono text-[10px] text-silver-dim">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="mt-1 block truncate font-semibold text-ink">{p.name}</span>
                    <span className="mt-1 block font-mono text-xs tabular-nums text-muted-foreground">
                      {formatBDT(p.base_price)} to {formatBDT(p.max_price)}
                    </span>
                    {p.needs_reprice ? (
                      <span className="mt-2 block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-amber">
                        Set a new max
                      </span>
                    ) : p.reschedule_count + p.skip_count > 0 ? (
                      <span className="mt-2 block font-mono text-[10px] uppercase tracking-[0.16em] text-violet">
                        Back for round {p.reschedule_count + p.skip_count + 1}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ol>
          )}
          {withdrawn.length > 0 && (
            <div className="mt-6 flex flex-wrap items-baseline gap-x-6 gap-y-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                Withdrawn
              </span>
              {withdrawn.map((p) => (
                <button
                  key={p.id}
                  className={btnText}
                  onClick={() =>
                    run(
                      () => supabase.rpc("restore_player", { _player_id: p.id }),
                      `${p.name} is back in the queue`,
                    )
                  }
                >
                  Restore {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function AssignForm({
  player,
  teams,
  squad,
  onDone,
}: {
  player: Player;
  teams: Team[];
  squad: number;
  onDone: () => void;
}) {
  const [captain, setCaptain] = useState("");
  const [price, setPrice] = useState(String(player.base_price));
  const eligible = teams.filter((t) => t.roster.length < squad);
  const go = async () => {
    const { error } = await supabase.rpc("assign_player", {
      _player_id: player.id,
      _captain: captain,
      _price: Number(price),
    });
    if (error) return toast.error(errMsg(error));
    toast.success(
      `${player.name} handed to ${teams.find((t) => t.participant.user_id === captain)?.name}`,
    );
    onDone();
  };
  return (
    <div className="sheet-in mt-6 grid gap-5 rounded-2xl bg-white/70 p-6 md:grid-cols-[1fr_140px_auto] md:items-end">
      <label className="block">
        <span className="label-caps">Captain</span>
        <select
          className={`${inputCls} mt-2`}
          value={captain}
          onChange={(e) => setCaptain(e.target.value)}
        >
          <option value="">Choose…</option>
          {eligible.map((t) => (
            <option key={t.participant.id} value={t.participant.user_id}>
              {t.name} · {formatBDT(t.left)} left
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="label-caps">Price (k)</span>
        <input
          className={`${inputCls} mt-2`}
          type="number"
          min={0}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </label>
      <button className={btnPrimary} disabled={!captain} onClick={go}>
        Hand over
      </button>
    </div>
  );
}
