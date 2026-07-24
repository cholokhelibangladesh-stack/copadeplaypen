import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatBDT, compactBDT } from "@/lib/format";
import { Check, X, Play, Pause, Gavel, SkipForward, Copy, ChevronRight, LogOut, Wallet } from "lucide-react";
import { BID_INCREMENT } from "@/lib/players-seed";
import { COPA_LOGO_URL, SPONSOR_LOGOS, TITLE_SPONSOR } from "@/lib/brand-assets";

export const STARTING_WALLET = 1100;
export const MAX_TEAM_WINS = 9; // 10-player squad including the bidder

type Auction = { id: string; name: string; host_id: string; status: "lobby" | "live" | "ended"; current_player_id: string | null; join_code: string; paused?: boolean; paused_at?: string | null; pause_offset_ms?: number };
type Player = { id: string; auction_id: string; name: string; base_price: number; max_price: number; position: number; status: "pending" | "sold" | "rescheduled" | "skipped"; sold_to: string | null; sold_price: number | null; reschedule_count: number };
type Participant = { id: string; auction_id: string; user_id: string; approved: boolean; joined_at: string; display_name?: string };
type Bid = { id: string; auction_id: string; player_id: string; user_id: string; amount: number; created_at: string; display_name?: string };

export const Route = createFileRoute("/_authenticated/auctions/$id")({
  component: AuctionRoom,
});

function AuctionRoom() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string>("");
  const [auction, setAuction] = useState<Auction | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [bids, setBids] = useState<Bid[]>([]);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [serverOffsetMs, setServerOffsetMs] = useState<number | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? ""));
  }, []);

  const isHost = !!auction && userId === auction.host_id;
  const me = participants.find((p) => p.user_id === userId);
  const approved = isHost || (me?.approved ?? false);

  const loadAll = async () => {
    const syncStartedAt = Date.now();
    const [{ data: a }, { data: serverTime }] = await Promise.all([
      supabase.from("auctions").select("*").eq("id", id).maybeSingle(),
      supabase.rpc("get_server_time"),
    ]);
    const syncEndedAt = Date.now();
    if (serverTime) {
      const estimatedLocalAtResponse = syncStartedAt + (syncEndedAt - syncStartedAt) / 2;
      setServerOffsetMs(Date.parse(serverTime) - estimatedLocalAtResponse);
    }
    if (!a) return;
    setAuction(a as Auction);
    const [{ data: pl }, { data: pa }, { data: b }] = await Promise.all([
      supabase.from("players").select("*").eq("auction_id", id).order("position"),
      supabase.from("participants").select("*").eq("auction_id", id),
      supabase.from("bids").select("*").eq("auction_id", id).order("created_at", { ascending: false }).limit(50),
    ]);
    setPlayers((pl ?? []) as Player[]);
    setParticipants((pa ?? []) as Participant[]);
    setBids((b ?? []) as Bid[]);
    const ids = new Set<string>([a.host_id, ...(pa ?? []).map((p: any) => p.user_id), ...(b ?? []).map((x: any) => x.user_id)]);
    if (ids.size) {
      const { data: profs } = await supabase.from("profiles").select("id,display_name").in("id", Array.from(ids));
      const m: Record<string, string> = {};
      (profs ?? []).forEach((p: any) => { m[p.id] = p.display_name; });
      setProfiles(m);
    }
  };

  useEffect(() => {
    loadAll();
    const ch = supabase
      .channel(`auction-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "auctions", filter: `id=eq.${id}` }, loadAll)
      .on("postgres_changes", { event: "*", schema: "public", table: "players", filter: `auction_id=eq.${id}` }, loadAll)
      .on("postgres_changes", { event: "*", schema: "public", table: "participants", filter: `auction_id=eq.${id}` }, loadAll)
      .on("postgres_changes", { event: "*", schema: "public", table: "bids", filter: `auction_id=eq.${id}` }, loadAll)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line
  }, [id]);

  if (!auction) return <div className="flex min-h-screen items-center justify-center text-silver-dim">Loading…</div>;

  const currentPlayer = players.find((p) => p.id === auction.current_player_id) || null;

  return (
    <div className="min-h-screen bg-background">
      {/* Floating exit button — replaces the top nav bar to reclaim vertical space for sponsors & branding. */}
      <Link
        to="/dashboard"
        aria-label="Exit auction"
        className="fixed right-4 top-4 z-30 flex items-center gap-2 rounded-full border border-white/15 bg-background/60 px-3.5 py-2 text-[10px] font-medium uppercase tracking-[0.3em] text-silver-dim backdrop-blur-xl transition hover:border-white/30 hover:text-foreground md:right-6 md:top-6"
      >
        <LogOut size={12} />
        Exit
      </Link>

      <div className="mx-auto max-w-7xl px-4 py-5 md:px-8 md:py-7">
        <TopBrandBar auction={auction} compact={auction.status === "live"} />

        <div className="mt-6">
          {!approved && !isHost && (
            <div className="glass rounded-2xl p-12 text-center">
              <div className="mx-auto h-3 w-3 animate-pulse rounded-full bg-silver" />
              <p className="mt-6 text-xs uppercase tracking-[0.3em] text-silver-dim">Awaiting host</p>
              <h2 className="display mt-4 text-4xl">You've requested a seat</h2>
              <p className="mt-2 text-sm text-muted-foreground">The host must approve you before you can bid.</p>
            </div>
          )}

          {approved && auction.status === "lobby" && !isHost && (
            <LobbyWaitingBidder participants={participants} profiles={profiles} />
          )}

          {isHost && auction.status === "lobby" && (
            <HostLobby auction={auction} players={players} participants={participants} profiles={profiles} onChange={loadAll} />
          )}

          {approved && auction.status === "live" && currentPlayer && (
            <LiveRoom
              auction={auction}
              player={currentPlayer}
              players={players}
              participants={participants}
              bids={bids.filter((b) => b.player_id === currentPlayer.id)}
              allBids={bids}
              profiles={profiles}
              isHost={isHost}
              userId={userId}
              serverOffsetMs={serverOffsetMs}
              onChange={loadAll}
            />
          )}

          {auction.status === "ended" && (
            <EndedView players={players} participants={participants} profiles={profiles} />
          )}
        </div>

        {auction.status === "live" && (
          <div className="mt-6">
            <SponsorsPanel />
          </div>
        )}
      </div>
    </div>
  );
}


/* ------- TOP BRAND BAR — Apple-style glass sponsor manifest ------- */
function TopBrandBar({ auction, compact = false }: { auction: Auction; compact?: boolean }) {
  return (
    <section className="glass overflow-hidden rounded-3xl">
      {/* Row 1 — Tournament identity + title sponsor */}
      <div className={`grid gap-6 px-6 py-6 md:grid-cols-[auto_1fr_auto] md:items-center md:px-10 md:py-7 ${compact ? "" : "border-b border-white/10"}`}>
        <div className="flex items-center gap-4">
          <img src={COPA_LOGO_URL} alt="Copa De Playpen" className="h-12 w-auto object-contain md:h-14" />
        </div>
        <div className="min-w-0">
          <p className="font-mono text-[9px] uppercase tracking-[0.45em] text-silver-dim">Auction · {auction.join_code}</p>
          <h1 className="display mt-1 truncate text-2xl font-light tracking-tight md:text-3xl">
            {auction.name}
          </h1>
        </div>
        <div className="flex items-center gap-3 md:justify-end">
          <StatusPill status={auction.status} />
        </div>
      </div>

      {!compact && (
        <>
          {/* Row 2 — Title sponsor, prominent */}
          <div className="flex flex-col items-center gap-3 border-b border-white/10 px-6 py-6 md:py-8">
            <p className="font-mono text-[9px] uppercase tracking-[0.5em] text-silver-dim">Title Sponsor</p>
            <img
              src={TITLE_SPONSOR.url}
              alt={TITLE_SPONSOR.name}
              className="h-16 w-auto max-w-[280px] object-contain md:h-24 md:max-w-[420px]"
            />
          </div>

          {/* Row 3 — Powered-by strip */}
          <div className="px-6 py-5 md:px-10 md:py-6">
            <div className="mb-4 flex items-center gap-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.5em] text-silver-dim">Powered by</p>
              <div className="h-px flex-1 bg-white/10" />
            </div>
            <div className="grid grid-cols-3 items-center justify-items-center gap-x-6 gap-y-10 sm:grid-cols-6">
              {SPONSOR_LOGOS.map((s) => (
                <div key={s.name} className="flex h-20 w-full items-center justify-center md:h-24">
                  <img
                    src={s.url}
                    alt={s.name}
                    loading="lazy"
                    className="max-h-full max-w-full object-contain opacity-95 transition hover:opacity-100"
                    style={{ transform: `scale(${s.scale ?? 1})`, transformOrigin: "center" }}
                  />
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/* ------- SPONSORS PANEL — compact strip shown below the live player card ------- */
function SponsorsPanel() {
  return (
    <section className="glass overflow-hidden rounded-3xl px-5 py-4 md:px-8 md:py-5">
      <div className="flex flex-col items-center gap-4 md:flex-row md:gap-6">
        {/* Title sponsor — left */}
        <div className="flex shrink-0 items-center gap-3 md:border-r md:border-white/10 md:pr-6">
          <p className="font-mono text-[8px] uppercase tracking-[0.4em] text-silver-dim">Title</p>
          <img
            src={TITLE_SPONSOR.url}
            alt={TITLE_SPONSOR.name}
            className="h-10 w-auto max-w-[140px] object-contain md:h-14 md:max-w-[180px]"
          />
        </div>
        {/* Powered-by row */}
        <div className="min-w-0 flex-1">
          <p className="mb-2 font-mono text-[8px] uppercase tracking-[0.4em] text-silver-dim">Powered by</p>
          <div className="grid grid-cols-3 items-center justify-items-center gap-x-3 gap-y-3 sm:grid-cols-6">
            {SPONSOR_LOGOS.map((s) => (
              <div key={s.name} className="flex h-10 w-full items-center justify-center md:h-12">
                <img
                  src={s.url}
                  alt={s.name}
                  loading="lazy"
                  className="max-h-full max-w-full object-contain opacity-95"
                  style={{ transform: `scale(${s.scale ?? 1})`, transformOrigin: "center" }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}


function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    lobby: "border-silver-dim text-silver-dim",
    live: "border-foreground text-foreground",
    ended: "border-border text-muted-foreground",
  };
  return (
    <span className={`border ${map[status] ?? ""} px-2 py-1 text-[9px] font-bold uppercase tracking-[0.2em]`}>
      {status === "live" && <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-current align-middle" />}
      {status}
    </span>
  );
}

/* ------- HOST LOBBY ------- */
function HostLobby({ auction, players, participants, profiles, onChange }: { auction: Auction; players: Player[]; participants: Participant[]; profiles: Record<string, string>; onChange: () => void }) {
  const approved = participants.filter((p) => p.approved);
  const pending = participants.filter((p) => !p.approved);


  const approve = async (pid: string) => {
    const { error } = await supabase.from("participants").update({ approved: true }).eq("id", pid);
    if (error) toast.error(error.message);
  };
  const deny = async (pid: string) => { await supabase.from("participants").delete().eq("id", pid); };

  const startAuction = async () => {
    if (players.length === 0) return toast.error("Add players first");
    if (approved.length === 0) return toast.error("Approve at least one bidder");
    const first = [...players].sort((a, b) => a.position - b.position).find((p) => p.status === "pending");
    if (!first) return toast.error("No pending players");
    const { error } = await supabase.from("auctions").update({ status: "live", current_player_id: first.id }).eq("id", auction.id);
    if (error) toast.error(error.message);
    else toast.success("Auction started");
  };

  return (
    <div className="animate-rise space-y-10">


      {/* Minimalist hero */}
      <div className="glass rounded-xl p-8 md:p-12">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Host Console</p>
          </div>
          <div className="md:col-span-7">
            <h2 className="display text-[clamp(2.5rem,6.5vw,5rem)] font-light leading-[0.95] tracking-[-0.02em]">
              The room
              <br />
              <span className="italic font-extralight text-silver-dim" style={{ fontFamily: "'Instrument Serif', serif" }}>awaits.</span>
            </h2>
            <p className="mt-6 max-w-md text-sm text-muted-foreground">Approve bidders, review the roster, and drop the gavel when the floor is set.</p>
          </div>
          <div className="md:col-span-3 grid grid-cols-3 gap-6 md:text-right">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.35em] text-silver-dim">Seats</p>
              <p className="display mt-2 text-2xl font-light">{approved.length}<span className="text-silver-dim">/15</span></p>
            </div>
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.35em] text-silver-dim">Pending</p>
              <p className={`display mt-2 text-2xl font-light ${pending.length > 0 ? "text-foreground" : "text-silver-dim"}`}>{pending.length.toString().padStart(2, "0")}</p>
            </div>
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.35em] text-silver-dim">Players</p>
              <p className="display mt-2 text-2xl font-light">{players.length.toString().padStart(2, "0")}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        {/* Bidders column */}
        <div className="space-y-6">
          <div className="glass rounded-xl overflow-hidden">
            <div className="flex items-baseline justify-between border-b border-white/5 px-6 py-5">
              <div>
                <p className="font-mono text-[10px] tracking-[0.4em] text-silver-dim">§ SEATS</p>
                <h3 className="display mt-2 text-3xl">Bidders</h3>
              </div>
              <span className="font-mono text-xs text-silver-dim">{approved.length}/15</span>
            </div>

            {pending.length > 0 && (
              <div className="border-b border-white/5 bg-foreground/[0.02]">
                <p className="px-6 pt-4 font-mono text-[10px] uppercase tracking-[0.4em] text-silver">Pending · {pending.length}</p>
                <ul className="py-2">
                  {pending.map((p) => (
                    <li key={p.id} className="flex items-center justify-between px-6 py-3 animate-slide-in">
                      <span className="flex items-center gap-3">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-silver" />
                        <span className="text-sm">{profiles[p.user_id] ?? "Bidder"}</span>
                      </span>
                      <div className="flex gap-2">
                        <button onClick={() => approve(p.id)} className="flex items-center gap-1 rounded-md border border-silver/60 bg-foreground px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-background hover:bg-silver"><Check size={12}/>Approve</button>
                        <button onClick={() => deny(p.id)} className="flex items-center gap-1 rounded-md border border-white/10 px-3 py-1.5 text-[10px] uppercase tracking-widest hover:bg-destructive/20"><X size={12}/>Deny</button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {approved.length === 0 && pending.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm text-muted-foreground">Share the code below to invite bidders.</p>
                <p className="mt-4 font-mono text-2xl tracking-[0.4em] text-silver">{auction.join_code}</p>
              </div>
            ) : (
              <ul>
                {approved.map((p, i) => (
                  <li key={p.id} className="flex items-center justify-between border-b border-white/5 px-6 py-3 last:border-0">
                    <span className="flex items-center gap-4">
                      <span className="font-mono text-[10px] text-silver-dim w-6">{String(i + 1).padStart(2, "0")}</span>
                      <span className="text-sm">{profiles[p.user_id] ?? "Bidder"}</span>
                    </span>
                    <button onClick={() => deny(p.id)} className="text-[10px] uppercase tracking-widest text-muted-foreground hover:text-destructive">Remove</button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            onClick={startAuction}
            className="group flex w-full items-center justify-center gap-3 rounded-xl border border-silver/70 bg-foreground px-6 py-6 text-xs font-bold uppercase tracking-[0.4em] text-background transition-all hover:bg-silver disabled:opacity-40"
            disabled={approved.length === 0 || players.length === 0}
          >
            <Play size={14} className="transition-transform group-hover:translate-x-1" />
            Drop The Gavel
          </button>
        </div>

        {/* Players column */}
        <div className="glass rounded-xl overflow-hidden">
          <div className="flex items-baseline justify-between border-b border-white/5 px-6 py-5">
            <div>
              <p className="font-mono text-[10px] tracking-[0.4em] text-silver-dim">§ ROSTER</p>
              <h3 className="display mt-2 text-3xl">The Draft</h3>
            </div>
            <span className="font-mono text-xs text-silver-dim">{players.length.toString().padStart(2, "0")} players</span>
          </div>
          {players.length === 0 ? (
            <p className="p-10 text-center text-sm text-muted-foreground">No players in this auction.</p>
          ) : (
            <ul className="max-h-[560px] overflow-y-auto">
              {[...players].sort((a, b) => a.position - b.position).map((p, i) => (
                <li key={p.id} className="group flex items-center justify-between border-b border-white/5 px-6 py-4 last:border-0 animate-slide-in transition-colors hover:bg-foreground/[0.03]">
                  <div className="flex items-center gap-5">
                    <span className="display text-3xl text-silver-dim w-10">{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <p className="display text-xl leading-tight">{p.name}</p>
                      {p.reschedule_count > 0 && (
                        <p className="mt-1 font-mono text-[9px] uppercase tracking-widest text-silver-dim">×{p.reschedule_count} rescheduled</p>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-[9px] uppercase tracking-widest text-silver-dim">Base → Ceiling</p>
                    <p className="mt-1 font-mono text-sm text-silver">{compactBDT(p.base_price)} <span className="text-silver-dim">→</span> {compactBDT(p.max_price)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="bg-background px-4 py-4 text-center">
      <p className="font-mono text-[9px] uppercase tracking-[0.4em] text-silver-dim">{label}</p>
      <p className={`display mt-2 text-3xl ${accent ? "text-chrome" : "text-silver"}`}>{value}</p>
    </div>
  );
}

/* ------- LOBBY BIDDER ------- */
function LobbyWaitingBidder({ participants, profiles }: { participants: Participant[]; profiles: Record<string, string> }) {
  const approved = participants.filter((p) => p.approved);
  return (
    <div className="border border-border bg-card p-12 text-center">
      <p className="text-xs uppercase tracking-[0.3em] text-silver-dim">You're in</p>
      <h2 className="display mt-4 text-5xl text-chrome">Standing by</h2>
      <p className="mt-4 text-sm text-muted-foreground">Waiting for the host to start.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {approved.map((p) => (
          <span key={p.id} className="border border-border px-3 py-1 text-xs">{profiles[p.user_id] ?? "Bidder"}</span>
        ))}
      </div>
    </div>
  );
}

function SponsorRail() {
  return (
    <section className="glass rounded-xl px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="flex items-center gap-3 pr-6 md:border-r md:border-white/10">
          <span className="font-mono text-[9px] uppercase tracking-[0.35em] text-silver-dim">Title</span>
          <img src={TITLE_SPONSOR.url} alt={TITLE_SPONSOR.name} className="h-10 w-auto object-contain md:h-12" />
        </div>
        <div className="flex flex-1 flex-wrap items-center justify-around gap-x-6 gap-y-3">
          {SPONSOR_LOGOS.map((s) => (
            <img
              key={s.name}
              src={s.url}
              alt={s.name}
              loading="lazy"
              className="w-auto object-contain opacity-90 transition-opacity hover:opacity-100"
              style={{ height: `${1.75 * (s.scale ?? 1)}rem` }}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function SponsorWall() {
  return (
    <section className="glass mt-10 rounded-xl p-6">
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Title Sponsor</p>
        <div className="h-px flex-1 bg-white/10" />
      </div>
      <div className="flex items-center justify-center rounded-lg border border-white/10 bg-background/40 px-6 py-6">
        <img src={TITLE_SPONSOR.url} alt={`${TITLE_SPONSOR.name} logo`} className="h-24 w-auto max-w-[360px] object-contain md:h-28" />
      </div>
      <div className="mb-4 mt-6 flex items-center justify-between gap-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Powered by</p>
        <div className="h-px flex-1 bg-white/10" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {SPONSOR_LOGOS.map((sponsor) => (
          <div key={sponsor.name} className="glass flex h-24 items-center justify-center rounded-lg p-3">
            <img
              src={sponsor.url}
              alt={`${sponsor.name} sponsor logo`}
              loading="lazy"
              className="w-auto max-w-full object-contain"
              style={{ maxHeight: `${4 * (sponsor.scale ?? 1)}rem` }}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------- LIVE ROOM ------- */
function LiveRoom({ auction, player, players, participants, bids, allBids, profiles, isHost, userId, serverOffsetMs, onChange }: {
  auction: Auction; player: Player; players: Player[]; participants: Participant[]; bids: Bid[]; allBids: Bid[]; profiles: Record<string, string>; isHost: boolean; userId: string; serverOffsetMs: number | null; onChange: () => void;
}) {
  const highestBid = bids.length > 0 ? bids.reduce((a, b) => (Number(a.amount) > Number(b.amount) ? a : b)) : null;
  const currentPrice = Number(highestBid?.amount ?? player.base_price);
  const maxPrice = Number(player.max_price);
  const [placing, setPlacing] = useState(false);

  const canBid = !isHost && participants.some((p) => p.user_id === userId && p.approved);

  // Wallet: each bidder starts with STARTING_WALLET; spend is the sum of players
  // they've already won in this auction. Only shown to the viewer themselves.
  const myTeam = players.filter((p) => p.status === "sold" && p.sold_to === userId);
  const mySpent = myTeam.reduce((sum, p) => sum + Number(p.sold_price ?? 0), 0);
  const myAvailable = STARTING_WALLET - mySpent;
  const myWins = myTeam.length;
  const teamFull = myWins >= MAX_TEAM_WINS;

  // 8-second countdown synced from the backend clock so host and bidders match.
  const COUNTDOWN = 8;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  const isPaused = !!auction.paused;
  const pauseOffsetMs = Number(auction.pause_offset_ms ?? 0);
  const countdownActive = !!highestBid;
  const nowServerMs = now + (serverOffsetMs ?? 0);
  const bidAtMs = highestBid ? Date.parse(highestBid.created_at) : 0;
  // While paused, freeze elapsed at the moment of pause; otherwise subtract
  // accumulated pause time so the countdown resumes from where it stopped.
  const activePauseMs = isPaused && auction.paused_at ? Math.max(0, nowServerMs - Date.parse(auction.paused_at)) : 0;
  const elapsed = highestBid && serverOffsetMs !== null
    ? Math.min(COUNTDOWN, Math.max(0, (nowServerMs - bidAtMs - pauseOffsetMs - activePauseMs) / 1000))
    : 0;
  const secondsLeft = highestBid && serverOffsetMs !== null ? Math.min(COUNTDOWN, Math.max(0, Math.ceil(COUNTDOWN - elapsed))) : COUNTDOWN;
  const progress = highestBid && serverOffsetMs !== null ? elapsed / COUNTDOWN : 0;
  const timerLabel = String(secondsLeft).padStart(2, "0");

  // A bidder cannot place two bids in a row — must wait for another bidder.
  const isMyLastBid = !!highestBid && highestBid.user_id === userId;

  const nextPending = () => [...players].sort((a, b) => a.position - b.position).find((p) => p.status === "pending" && p.id !== player.id);

  const advanceToNext = async () => {
    const next = nextPending();
    if (next) await supabase.from("auctions").update({ current_player_id: next.id, pause_offset_ms: 0, paused_at: null, paused: false }).eq("id", auction.id);
    else await supabase.from("auctions").update({ status: "ended", current_player_id: null }).eq("id", auction.id);
  };

  const reschedulePlayer = async () => {
    const maxPos = Math.max(...players.map((p) => p.position));
    // Idempotent: only act while the player is still pending on the block.
    const { data: updated } = await supabase.from("players")
      .update({ position: maxPos + 1, reschedule_count: player.reschedule_count + 1 })
      .eq("id", player.id).eq("status", "pending").select("id");
    if (!updated || updated.length === 0) return;
    await supabase.from("bids").delete().eq("player_id", player.id);
    await advanceToNext();
  };

  const placeBid = async () => {
    if (isPaused) return toast.error("Auction is paused");
    if (isMyLastBid) return toast.error("Wait for another bidder before bidding again");
    if (teamFull) return toast.error(`Squad full — you already own ${MAX_TEAM_WINS} players`);
    setPlacing(true);
    // Atomic server-side bid: reads the live highest bid and enforces
    // alternation, wallet, and squad limits in one transaction.
    const { error } = await supabase.rpc("place_bid", { _auction_id: auction.id, _player_id: player.id });
    setPlacing(false);
    if (error) toast.error(error.message);
  };

  const sellBackPlayer = async (p: Player) => {
    if (!confirm(`Release ${p.name} back to the auction? You'll recover ${formatBDT(p.sold_price ?? 0)}.`)) return;
    const refund = p.sold_price ?? 0;
    const { error } = await supabase.rpc("release_player", { _player_id: p.id });
    if (error) return toast.error(error.message);
    toast.success(`${p.name} released · ${formatBDT(refund)} refunded`);
  };

  const soldPlayer = async () => {
    if (!highestBid) return toast.error("No bids yet");
    if (Number(highestBid.amount) > maxPrice) {
      await reschedulePlayer();
      toast.error(`Ceiling exceeded — ${player.name} rescheduled`);
      return;
    }
    // Idempotent: only advance if this call actually sold the player.
    const { data: updated } = await supabase.from("players")
      .update({ status: "sold", sold_to: highestBid.user_id, sold_price: Number(highestBid.amount) })
      .eq("id", player.id).eq("status", "pending").select("id");
    if (!updated || updated.length === 0) return;
    await advanceToNext();
    toast.success(`SOLD to ${profiles[highestBid.user_id] ?? "bidder"}`);
  };

  const togglePause = async () => {
    const { error } = await supabase.rpc("toggle_pause", { _auction_id: auction.id, _pause: !isPaused });
    if (error) toast.error(error.message);
  };

  // When the countdown hits zero: host resolves the block.
  // If the highest bid would push the *next* increment over the ceiling AND
  // is already at the ceiling, we still sell at the current legal bid.
  const autoFiredRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isHost) return;
    if (isPaused) return;
    if (!countdownActive || secondsLeft > 0) return;
    if (!highestBid) return;
    const key = `${player.id}:${highestBid.id}`;
    if (autoFiredRef.current === key) return;
    autoFiredRef.current = key;
    soldPlayer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, countdownActive, highestBid?.id, player.id, isHost, isPaused]);

  // Host: any over-ceiling bid immediately reschedules the player
  // and loads the next one — no manual click, no waiting for the timer.
  useEffect(() => {
    if (!isHost) return;
    if (!highestBid) return;
    if (Number(highestBid.amount) <= maxPrice) return;
    const key = `resched:${player.id}:${highestBid.id}`;
    if (autoFiredRef.current === key) return;
    autoFiredRef.current = key;
    toast.error(`Ceiling exceeded — ${player.name} rescheduled`);
    reschedulePlayer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highestBid?.id, player.id, isHost, maxPrice]);


  const skipPlayer = async () => {
    if (!confirm(`Skip ${player.name} without selling?`)) return;
    const { data: updated } = await supabase.from("players")
      .update({ status: "skipped" })
      .eq("id", player.id).eq("status", "pending").select("id");
    if (!updated || updated.length === 0) return;
    await advanceToNext();
  };

  const nextBid = currentPrice + BID_INCREMENT;
  const nextBidOverCeiling = nextBid > maxPrice;
  const nextBidOverBalance = nextBid > myAvailable;
  const bidDisabled = placing || teamFull || isPaused || isMyLastBid || (nextBidOverBalance && !nextBidOverCeiling);

  const remaining = players.filter((p) => p.status === "pending").length;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">

      {/* Center Stage */}
      <div className="space-y-6">
        <div className="glass-strong relative overflow-hidden rounded-2xl p-8 md:p-12 animate-rise">
          <div className="animate-shimmer absolute inset-0" />
          <div className="relative">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs uppercase tracking-[0.3em] text-silver">Now on the block</p>
              <p className="font-mono text-xs text-silver-dim">{remaining} remaining</p>
            </div>
            <h2 className="display mt-4 text-6xl md:text-8xl leading-[0.9] text-chrome">{player.name}</h2>
            <div className="mt-6 flex flex-wrap gap-8">
              <div>
                <p className="text-[10px] uppercase tracking-[0.3em] text-silver-dim">Base</p>
                <p className="mt-1 font-mono text-lg text-silver">{formatBDT(player.base_price)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.3em] text-silver-dim">Ceiling</p>
                <p className="mt-1 font-mono text-lg text-silver">{formatBDT(player.max_price)}</p>
              </div>
            </div>
            <div className="mt-10 border-t border-white/10 pt-6 flex items-end justify-between gap-6">
              <div>
                <p className="text-[10px] uppercase tracking-[0.3em] text-silver-dim">Highest Bid</p>
                <p className="display mt-2 text-5xl md:text-7xl text-chrome">{formatBDT(currentPrice)}</p>
                {highestBid && (
                  <p className="mt-2 font-mono text-xs uppercase tracking-widest text-silver">
                    → {profiles[highestBid.user_id] ?? "bidder"}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end">
                <p className="text-[10px] uppercase tracking-[0.3em] text-silver-dim">Bid timer · 8 seconds</p>

                <div className="relative mt-3 h-32 w-32 md:h-40 md:w-40">
                  <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                    <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="3" className="text-white/10" />
                    <circle
                      cx="50" cy="50" r="46" fill="none"
                      stroke="currentColor" strokeWidth="3" strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 46}
                      strokeDashoffset={2 * Math.PI * 46 * progress}
                      className={`transition-[stroke-dashoffset] duration-100 ease-linear ${countdownActive && secondsLeft <= 2 ? "text-destructive" : "text-silver"}`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className={`display text-5xl tabular-nums md:text-6xl ${countdownActive && secondsLeft <= 2 ? "text-destructive" : "text-chrome"}`} aria-label={`${secondsLeft} seconds left`}>
                      {countdownActive ? `${timerLabel}s` : "08s"}
                    </span>
                  </div>
                </div>
                <p className={`mt-2 font-mono text-[10px] uppercase tracking-widest ${isPaused ? "text-destructive" : "text-silver-dim"}`}>
                  {isPaused ? "⏸ Paused" : countdownActive ? (secondsLeft === 0 ? "Sold window closed" : "seconds left of 08") : "Awaiting first bid"}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Sponsors — sit directly under the player card, above controls */}
        <SponsorsPanel />

        {/* Bidder controls */}

        {canBid && (
          <div className="glass rounded-xl p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[10px] text-silver-dim">§ YOUR BID</p>
              </div>
              {/* Private wallet — only the viewer sees their own balance */}
              <div className="text-right">
                <p className="flex items-center justify-end gap-1.5 font-mono text-[9px] uppercase tracking-[0.35em] text-silver-dim">
                  <Wallet size={10} /> Your wallet
                </p>
                <p className={`display mt-1 text-2xl tabular-nums ${myAvailable <= 100 ? "text-destructive" : "text-chrome"}`}>
                  {formatBDT(myAvailable)}
                </p>
                <div className="mt-1.5 h-1 w-32 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full transition-all duration-500 ${myAvailable <= 100 ? "bg-destructive" : "bg-silver"}`}
                    style={{ width: `${Math.max(0, Math.min(100, (myAvailable / STARTING_WALLET) * 100))}%` }}
                  />
                </div>
                <p className="mt-1 font-mono text-[9px] uppercase tracking-widest text-silver-dim">
                  spent {formatBDT(mySpent)} / {formatBDT(STARTING_WALLET)}
                </p>
              </div>
            </div>
            <button
              disabled={bidDisabled}
              onClick={placeBid}
              className={`mt-5 w-full rounded-lg border px-6 py-6 text-center transition disabled:opacity-40 disabled:cursor-not-allowed ${
                nextBidOverCeiling
                  ? "border-destructive/40 text-destructive/90 hover:bg-destructive/10"
                  : teamFull || nextBidOverBalance
                    ? "border-destructive/40 text-destructive/90"
                    : "border-silver/60 bg-foreground text-background hover:bg-silver"
              }`}
            >
              <div className="text-[10px] uppercase tracking-[0.3em] opacity-70">+{BID_INCREMENT}</div>
              <div className="display mt-2 text-4xl md:text-5xl">{formatBDT(nextBid)}</div>
              {isPaused && <div className="mt-2 text-[10px] uppercase tracking-widest">Paused by host</div>}
              {!isPaused && isMyLastBid && <div className="mt-2 text-[10px] uppercase tracking-widest">Wait for another bidder</div>}
              {!isPaused && !isMyLastBid && teamFull && <div className="mt-2 text-[10px] uppercase tracking-widest">Squad full — release a player to bid again</div>}
              {!isPaused && !isMyLastBid && !teamFull && nextBidOverCeiling && <div className="mt-2 text-[10px] uppercase tracking-widest">Over ceiling — auto-reschedules</div>}
              {!isPaused && !isMyLastBid && !teamFull && !nextBidOverCeiling && nextBidOverBalance && (
                <div className="mt-2 text-[10px] uppercase tracking-widest">Insufficient balance</div>
              )}
            </button>
          </div>
        )}

        {/* My Team — private squad list with sell-back action */}
        {canBid && (
          <div className="glass rounded-xl overflow-hidden">
            <div className="flex items-baseline justify-between border-b border-white/5 px-5 py-4">
              <div>
                <p className="font-mono text-[10px] text-silver-dim">§ YOUR SQUAD</p>
                <h3 className="display mt-1 text-xl">My Team</h3>
              </div>
              <span className="font-mono text-xs text-silver-dim">{myWins}/{MAX_TEAM_WINS}</span>
            </div>
            {myTeam.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">No players yet — win your first bid.</p>
            ) : (
              <ul>
                {myTeam.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 border-b border-white/5 px-5 py-3 last:border-0">
                    <div className="min-w-0">
                      <p className="display truncate text-lg">{p.name}</p>
                      <p className="font-mono text-[10px] uppercase text-silver-dim">{formatBDT(p.sold_price ?? 0)}</p>
                    </div>
                    <button
                      onClick={() => sellBackPlayer(p)}
                      className="rounded-md border border-white/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-silver-dim transition hover:border-destructive/40 hover:text-destructive"
                    >
                      Release
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}



        {/* Host controls */}
        {isHost && (
          <div className="glass rounded-xl p-6">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] text-silver-dim">§ HOST CONTROLS</p>
              {isPaused && <span className="font-mono text-[10px] uppercase tracking-[0.3em] text-destructive">Paused</span>}
            </div>
            <div className="mt-4 grid gap-2 md:grid-cols-4">
              <button onClick={soldPlayer} disabled={!highestBid} className="flex items-center justify-center gap-2 rounded-lg border border-silver/60 bg-foreground px-4 py-4 text-xs font-bold uppercase tracking-widest text-background hover:bg-silver disabled:opacity-40"><Gavel size={14}/>Sold</button>
              <button onClick={togglePause} className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-4 text-xs font-bold uppercase tracking-widest ${isPaused ? "border-silver/60 bg-foreground text-background hover:bg-silver" : "border-white/10 hover:bg-white/5"}`}>
                {isPaused ? <><Play size={14}/>Resume</> : <><Pause size={14}/>Pause</>}
              </button>
              <button onClick={reschedulePlayer} className="flex items-center justify-center gap-2 rounded-lg border border-white/10 px-4 py-4 text-xs font-bold uppercase tracking-widest hover:bg-white/5"><ChevronRight size={14}/>Reschedule</button>
              <button onClick={skipPlayer} className="flex items-center justify-center gap-2 rounded-lg border border-white/10 px-4 py-4 text-xs uppercase tracking-widest hover:bg-white/5"><SkipForward size={14}/>Skip</button>
            </div>
          </div>
        )}
      </div>

      {/* Sidebar: bid feed + queue */}
      <div className="space-y-6">
        <div className="glass rounded-xl overflow-hidden">
          <div className="border-b border-white/5 p-4">
            <p className="font-mono text-[10px] text-silver-dim">§ LIVE FEED</p>
            <h3 className="display mt-1 text-xl">Bids</h3>
          </div>
          {bids.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Awaiting first bid…</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {bids.slice(0, 20).map((b, i) => (
                <li key={b.id} className={`flex items-center justify-between border-b border-white/5 px-4 py-3 animate-slide-in ${i === 0 ? "bg-white/5" : ""}`}>
                  <span className="text-sm">{profiles[b.user_id] ?? "Bidder"}</span>
                  <span className="font-mono text-sm text-silver">{formatBDT(b.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="glass rounded-xl overflow-hidden">
          <div className="border-b border-white/5 p-4">
            <p className="font-mono text-[10px] text-silver-dim">§ QUEUE</p>
            <h3 className="display mt-1 text-xl">{isHost ? "Up next" : "Draft progress"}</h3>
          </div>
          {isHost ? (
            <ul className="max-h-80 overflow-y-auto">
              {[...players].sort((a, b) => a.position - b.position).slice(0, 20).map((p) => (
                <li key={p.id} className={`flex items-center justify-between border-b border-white/5 px-4 py-2.5 text-sm ${p.id === player.id ? "bg-white/5" : ""}`}>
                  <span className="flex items-center gap-2">
                    {p.id === player.id && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-silver"/>}
                    <span className={p.status === "sold" ? "line-through text-muted-foreground" : p.status === "skipped" ? "text-muted-foreground italic" : ""}>{p.name}</span>
                  </span>
                  <span className="font-mono text-[10px] uppercase text-silver-dim">
                    {p.status === "sold" && p.sold_price ? compactBDT(p.sold_price) : p.status}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-6 space-y-4">
              <p className="text-xs text-silver-dim uppercase tracking-widest">Next player is hidden</p>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div><p className="display text-2xl">{players.filter(p=>p.status==="sold").length}</p><p className="mt-1 font-mono text-[9px] uppercase text-silver-dim">Sold</p></div>
                <div><p className="display text-2xl">{players.filter(p=>p.status==="pending").length}</p><p className="mt-1 font-mono text-[9px] uppercase text-silver-dim">Left</p></div>
                <div><p className="display text-2xl">{players.length}</p><p className="mt-1 font-mono text-[9px] uppercase text-silver-dim">Total</p></div>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">Focus on the player on the block. The host controls the running order — upcoming names are revealed only when they're called.</p>
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

/* ------- ENDED ------- */
function EndedView({ players, participants, profiles }: { players: Player[]; participants: Participant[]; profiles: Record<string, string> }) {
  const approved = participants.filter((p) => p.approved);
  const sold = players.filter((p) => p.status === "sold");

  // Group won players by bidder
  const teams = approved.map((pt) => {
    const roster = sold.filter((p) => p.sold_to === pt.user_id);
    const spent = roster.reduce((sum, p) => sum + Number(p.sold_price ?? 0), 0);
    return {
      userId: pt.user_id,
      name: profiles[pt.user_id] ?? "Bidder",
      roster,
      spent,
      remaining: STARTING_WALLET - spent,
    };
  }).sort((a, b) => b.roster.length - a.roster.length || b.spent - a.spent);

  return (
    <div className="animate-rise space-y-12">
      <div>
        <p className="text-xs uppercase tracking-[0.4em] text-silver-dim">Final Gavel</p>
        <h2 className="display mt-4 text-6xl md:text-8xl text-chrome">Room Closed.</h2>
        <p className="mt-4 max-w-xl text-sm text-muted-foreground">Wallets are now public. Every squad below shows the players won, the price paid, and the balance left in the treasury.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {teams.map((t) => (
          <div key={t.userId} className="glass rounded-2xl overflow-hidden">
            <div className="border-b border-white/10 px-6 py-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Manager</p>
              <h3 className="display mt-1 text-3xl">{t.name}</h3>
              <div className="mt-4 grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-widest text-silver-dim">Squad</p>
                  <p className="display mt-1 text-xl">{t.roster.length}<span className="text-silver-dim">/{MAX_TEAM_WINS}</span></p>
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-widest text-silver-dim">Spent</p>
                  <p className="display mt-1 text-xl text-chrome">{formatBDT(t.spent)}</p>
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-widest text-silver-dim">Left</p>
                  <p className="display mt-1 text-xl text-silver">{formatBDT(t.remaining)}</p>
                </div>
              </div>
            </div>
            {t.roster.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">No players won.</p>
            ) : (
              <ul>
                {t.roster.map((p, i) => (
                  <li key={p.id} className="flex items-center justify-between border-b border-white/5 px-6 py-3 last:border-0">
                    <span className="flex min-w-0 items-center gap-4">
                      <span className="font-mono text-[10px] text-silver-dim w-6">{String(i + 1).padStart(2, "0")}</span>
                      <span className="display truncate text-lg">{p.name}</span>
                    </span>
                    <span className="font-mono text-sm text-silver">{formatBDT(p.sold_price ?? 0)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
