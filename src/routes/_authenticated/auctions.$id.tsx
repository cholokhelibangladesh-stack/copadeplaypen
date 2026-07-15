import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatBDT, compactBDT } from "@/lib/format";
import { Check, X, Play, Gavel, SkipForward, Copy, ChevronRight } from "lucide-react";
import { BID_INCREMENT } from "@/lib/players-seed";

type Auction = { id: string; name: string; host_id: string; status: "lobby" | "live" | "ended"; current_player_id: string | null; join_code: string };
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

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? ""));
  }, []);

  const isHost = !!auction && userId === auction.host_id;
  const me = participants.find((p) => p.user_id === userId);
  const approved = isHost || (me?.approved ?? false);

  const loadAll = async () => {
    const { data: a } = await supabase.from("auctions").select("*").eq("id", id).maybeSingle();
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
      <header className="flex items-center justify-between border-b border-border px-6 py-4 md:px-10">
        <div className="flex items-center gap-4">
          <Link to="/dashboard" className="text-xs uppercase tracking-[0.2em] text-silver-dim hover:text-silver">← Dashboard</Link>
          <span className="hidden text-border md:block">|</span>
          <h1 className="display hidden text-2xl md:block">{auction.name}</h1>
        </div>
        <div className="flex items-center gap-3">
          <StatusPill status={auction.status} />
          <button
            onClick={() => { navigator.clipboard.writeText(auction.join_code); toast.success("Code copied"); }}
            className="flex items-center gap-2 border border-border px-3 py-1.5 font-mono text-xs tracking-[0.3em] hover:bg-card"
          >
            {auction.join_code} <Copy size={12} />
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-8 md:px-10">
        <h1 className="display mb-8 text-5xl md:hidden">{auction.name}</h1>

        {!approved && !isHost && (
          <div className="border border-silver-dim/40 bg-card p-12 text-center">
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
            onChange={loadAll}
          />
        )}

        {auction.status === "ended" && (
          <EndedView players={players} profiles={profiles} />
        )}
      </div>
    </div>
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
  const [pname, setPname] = useState("");
  const [base, setBase] = useState("");
  const [max, setMax] = useState("");
  const [busy, setBusy] = useState(false);

  const approved = participants.filter((p) => p.approved);
  const pending = participants.filter((p) => !p.approved);

  const addPlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = Number(base), m = Number(max);
    if (!pname.trim() || !Number.isFinite(b) || !Number.isFinite(m)) return toast.error("Fill all fields");
    if (m < b) return toast.error("Max must be ≥ base");
    setBusy(true);
    const nextPos = (players[players.length - 1]?.position ?? -1) + 1;
    const { error } = await supabase.from("players").insert({ auction_id: auction.id, name: pname.trim(), base_price: b, max_price: m, position: nextPos });
    setBusy(false);
    if (error) return toast.error(error.message);
    setPname(""); setBase(""); setMax("");
  };

  const removePlayer = async (pid: string) => {
    if (!confirm("Remove this player?")) return;
    await supabase.from("players").delete().eq("id", pid);
  };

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
    <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
      <div className="space-y-8">
        {/* Bidders */}
        <div className="border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border p-5">
            <div>
              <p className="font-mono text-[10px] text-silver-dim">§ SEATS</p>
              <h3 className="display mt-1 text-2xl">Bidders</h3>
            </div>
            <span className="font-mono text-xs text-silver-dim">{approved.length}/15</span>
          </div>
          {pending.length > 0 && (
            <div className="border-b border-border">
              <p className="px-5 pt-4 text-[10px] uppercase tracking-[0.3em] text-silver">Pending approval</p>
              <ul>
                {pending.map((p) => (
                  <li key={p.id} className="flex items-center justify-between px-5 py-3 animate-slide-in">
                    <span className="text-sm">{profiles[p.user_id] ?? "Bidder"}</span>
                    <div className="flex gap-2">
                      <button onClick={() => approve(p.id)} className="flex items-center gap-1 border border-silver bg-foreground px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-background hover:bg-silver"><Check size={12}/>Approve</button>
                      <button onClick={() => deny(p.id)} className="flex items-center gap-1 border border-border px-3 py-1 text-[10px] uppercase tracking-widest hover:bg-destructive/20"><X size={12}/>Deny</button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {approved.length === 0 && pending.length === 0 ? (
            <p className="p-8 text-center text-sm text-muted-foreground">Share the code <span className="font-mono text-silver">{auction.join_code}</span> to invite bidders.</p>
          ) : (
            <ul>
              {approved.map((p) => (
                <li key={p.id} className="flex items-center justify-between px-5 py-3">
                  <span className="flex items-center gap-2 text-sm"><span className="h-1.5 w-1.5 rounded-full bg-silver"/>{profiles[p.user_id] ?? "Bidder"}</span>
                  <button onClick={() => deny(p.id)} className="text-[10px] uppercase text-muted-foreground hover:text-destructive">Remove</button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <button
          onClick={startAuction}
          className="group flex w-full items-center justify-center gap-3 border border-silver bg-foreground px-6 py-5 text-xs font-bold uppercase tracking-[0.3em] text-background hover:bg-silver disabled:opacity-40"
          disabled={approved.length === 0 || players.length === 0}
        >
          <Play size={14} className="transition-transform group-hover:translate-x-1" />
          Start Auction
        </button>
      </div>

      {/* Players */}
      <div className="border border-border bg-card">
        <div className="border-b border-border p-5">
          <p className="font-mono text-[10px] text-silver-dim">§ ROSTER</p>
          <h3 className="display mt-1 text-2xl">Players</h3>
        </div>
        <form onSubmit={addPlayer} className="grid gap-2 border-b border-border p-5 md:grid-cols-[1fr_120px_120px_auto]">
          <input value={pname} onChange={(e) => setPname(e.target.value)} placeholder="Player name" className="border border-border bg-input px-3 py-2 text-sm outline-none focus:border-silver" />
          <input value={base} onChange={(e) => setBase(e.target.value)} type="number" placeholder="Base ৳" className="border border-border bg-input px-3 py-2 text-sm outline-none focus:border-silver" />
          <input value={max} onChange={(e) => setMax(e.target.value)} type="number" placeholder="Max ৳" className="border border-border bg-input px-3 py-2 text-sm outline-none focus:border-silver" />
          <button disabled={busy} className="flex items-center justify-center gap-1 border border-silver bg-foreground px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-background disabled:opacity-50"><Plus size={12}/>Add</button>
        </form>
        {players.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">Add players to auction.</p>
        ) : (
          <ul className="max-h-[500px] overflow-y-auto">
            {[...players].sort((a, b) => a.position - b.position).map((p, i) => (
              <li key={p.id} className="flex items-center justify-between border-b border-border/50 px-5 py-3 animate-slide-in">
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-silver-dim w-6">{String(i + 1).padStart(2, "0")}</span>
                  <span className="display text-lg">{p.name}</span>
                  {p.reschedule_count > 0 && <span className="font-mono text-[9px] text-silver-dim">×{p.reschedule_count} rescheduled</span>}
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs text-silver-dim">{compactBDT(p.base_price)} → {compactBDT(p.max_price)}</span>
                  <button onClick={() => removePlayer(p.id)} className="text-muted-foreground hover:text-destructive"><Trash2 size={14}/></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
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

/* ------- LIVE ROOM ------- */
function LiveRoom({ auction, player, players, participants, bids, allBids, profiles, isHost, userId, onChange }: {
  auction: Auction; player: Player; players: Player[]; participants: Participant[]; bids: Bid[]; allBids: Bid[]; profiles: Record<string, string>; isHost: boolean; userId: string; onChange: () => void;
}) {
  const highestBid = bids.length > 0 ? bids.reduce((a, b) => (a.amount > b.amount ? a : b)) : null;
  const currentPrice = highestBid?.amount ?? player.base_price;
  const [customBid, setCustomBid] = useState("");
  const [placing, setPlacing] = useState(false);

  const canBid = !isHost && participants.some((p) => p.user_id === userId && p.approved);

  // 5-second countdown that resets on every new bid (or player change)
  const COUNTDOWN = 5;
  const anchor = highestBid?.created_at ?? null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  const anchorMs = anchor ? new Date(anchor).getTime() : null;
  const secondsLeft = anchorMs ? Math.max(0, COUNTDOWN - Math.floor((now - anchorMs) / 1000)) : COUNTDOWN;
  const countdownActive = anchorMs !== null;

  const nextPending = () => [...players].sort((a, b) => a.position - b.position).find((p) => p.status === "pending" && p.id !== player.id);

  const placeBid = async (amount: number) => {
    if (amount <= currentPrice) return toast.error("Bid must exceed current price");
    if (amount > player.max_price) {
      // Exceed ceiling → reschedule
      if (!confirm(`৳${amount.toLocaleString("en-IN")} exceeds ceiling. Reschedule ${player.name} to end of list?`)) return;
      await reschedulePlayer();
      return;
    }
    setPlacing(true);
    const { error } = await supabase.from("bids").insert({ auction_id: auction.id, player_id: player.id, user_id: userId, amount });
    setPlacing(false);
    if (error) toast.error(error.message);
    else setCustomBid("");
  };

  const reschedulePlayer = async () => {
    const maxPos = Math.max(...players.map((p) => p.position));
    await supabase.from("players").update({ position: maxPos + 1, reschedule_count: player.reschedule_count + 1 }).eq("id", player.id);
    // Also delete bids on this player for a clean restart
    await supabase.from("bids").delete().eq("player_id", player.id);
    const next = nextPending();
    if (next) await supabase.from("auctions").update({ current_player_id: next.id }).eq("id", auction.id);
    else await supabase.from("auctions").update({ status: "ended", current_player_id: null }).eq("id", auction.id);
    toast.success(`${player.name} rescheduled`);
  };

  const soldPlayer = async () => {
    if (!highestBid) return toast.error("No bids yet");
    await supabase.from("players").update({ status: "sold", sold_to: highestBid.user_id, sold_price: highestBid.amount }).eq("id", player.id);
    const next = nextPending();
    if (next) await supabase.from("auctions").update({ current_player_id: next.id }).eq("id", auction.id);
    else await supabase.from("auctions").update({ status: "ended", current_player_id: null }).eq("id", auction.id);
    toast.success(`SOLD to ${profiles[highestBid.user_id] ?? "bidder"}`);
  };

  const skipPlayer = async () => {
    if (!confirm(`Skip ${player.name} without selling?`)) return;
    await supabase.from("players").update({ status: "skipped" }).eq("id", player.id);
    const next = nextPending();
    if (next) await supabase.from("auctions").update({ current_player_id: next.id }).eq("id", auction.id);
    else await supabase.from("auctions").update({ status: "ended", current_player_id: null }).eq("id", auction.id);
  };

  const quickIncrements = [
    Math.max(50, Math.round(currentPrice * 0.1 / 50) * 50) || 50,
    Math.max(100, Math.round(currentPrice * 0.2 / 100) * 100) || 100,
    Math.max(500, Math.round(currentPrice * 0.5 / 500) * 500) || 500,
  ];

  const remaining = players.filter((p) => p.status === "pending").length;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      {/* Center Stage */}
      <div className="space-y-6">
        <div className="relative overflow-hidden border border-silver/40 bg-gradient-to-br from-card to-background p-8 md:p-12 animate-rise">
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
            <div className="mt-10 border-t border-silver/20 pt-6 flex items-end justify-between gap-6">
              <div>
                <p className="text-[10px] uppercase tracking-[0.3em] text-silver-dim">Highest Bid</p>
                <p className="display mt-2 text-5xl md:text-7xl text-chrome">{formatBDT(currentPrice)}</p>
                {highestBid && (
                  <p className="mt-2 font-mono text-xs uppercase tracking-widest text-silver">
                    → {profiles[highestBid.user_id] ?? "bidder"}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-[0.3em] text-silver-dim">Countdown</p>
                <p className={`display mt-2 text-6xl md:text-7xl tabular-nums transition-colors ${countdownActive && secondsLeft <= 2 ? "text-destructive" : "text-chrome"}`}>
                  {countdownActive ? secondsLeft : COUNTDOWN}
                </p>
                <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-silver-dim">
                  {countdownActive ? (secondsLeft === 0 ? "Going once…" : "Resets on next bid") : "Awaiting first bid"}
                </p>
              </div>
            </div>
          </div>
        </div>




        {/* Bidder controls */}
        {canBid && (
          <div className="border border-border bg-card p-6">
            <p className="font-mono text-[10px] text-silver-dim">§ YOUR BID</p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {quickIncrements.map((inc) => {
                const amt = currentPrice + inc;
                const overCeil = amt > player.max_price;
                return (
                  <button
                    key={inc}
                    disabled={placing}
                    onClick={() => placeBid(amt)}
                    className={`border px-3 py-4 text-center transition ${overCeil ? "border-destructive/40 text-destructive/80 hover:bg-destructive/10" : "border-silver bg-foreground text-background hover:bg-silver"}`}
                  >
                    <div className="text-[9px] uppercase tracking-widest opacity-70">+{compactBDT(inc)}</div>
                    <div className="mt-1 font-mono text-sm font-bold">{compactBDT(amt)}</div>
                    {overCeil && <div className="mt-1 text-[8px] uppercase">reschedules</div>}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex gap-2">
              <input
                type="number"
                value={customBid}
                onChange={(e) => setCustomBid(e.target.value)}
                placeholder={`Custom bid (>${currentPrice})`}
                className="flex-1 border border-border bg-input px-3 py-3 text-sm outline-none focus:border-silver"
              />
              <button
                disabled={placing || !customBid}
                onClick={() => placeBid(Number(customBid))}
                className="border border-silver bg-foreground px-6 text-xs font-bold uppercase tracking-widest text-background disabled:opacity-50"
              >
                Bid
              </button>
            </div>
          </div>
        )}

        {/* Host controls */}
        {isHost && (
          <div className="border border-border bg-card p-6">
            <p className="font-mono text-[10px] text-silver-dim">§ HOST CONTROLS</p>
            <div className="mt-4 grid gap-2 md:grid-cols-3">
              <button onClick={soldPlayer} disabled={!highestBid} className="flex items-center justify-center gap-2 border border-silver bg-foreground px-4 py-4 text-xs font-bold uppercase tracking-widest text-background disabled:opacity-40"><Gavel size={14}/>Sold</button>
              <button onClick={reschedulePlayer} className="flex items-center justify-center gap-2 border border-border px-4 py-4 text-xs font-bold uppercase tracking-widest hover:bg-card"><ChevronRight size={14}/>Reschedule</button>
              <button onClick={skipPlayer} className="flex items-center justify-center gap-2 border border-border px-4 py-4 text-xs uppercase tracking-widest hover:bg-card"><SkipForward size={14}/>Skip</button>
            </div>
          </div>
        )}
      </div>

      {/* Sidebar: bid feed + queue */}
      <div className="space-y-6">
        <div className="border border-border bg-card">
          <div className="border-b border-border p-4">
            <p className="font-mono text-[10px] text-silver-dim">§ LIVE FEED</p>
            <h3 className="display mt-1 text-xl">Bids</h3>
          </div>
          {bids.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Awaiting first bid…</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {bids.slice(0, 20).map((b, i) => (
                <li key={b.id} className={`flex items-center justify-between border-b border-border/40 px-4 py-3 animate-slide-in ${i === 0 ? "bg-foreground/5" : ""}`}>
                  <span className="text-sm">{profiles[b.user_id] ?? "Bidder"}</span>
                  <span className="font-mono text-sm text-silver">{formatBDT(b.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border border-border bg-card">
          <div className="border-b border-border p-4">
            <p className="font-mono text-[10px] text-silver-dim">§ QUEUE</p>
            <h3 className="display mt-1 text-xl">Up next</h3>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {[...players].sort((a, b) => a.position - b.position).slice(0, 20).map((p) => (
              <li key={p.id} className={`flex items-center justify-between border-b border-border/40 px-4 py-2.5 text-sm ${p.id === player.id ? "bg-foreground/10" : ""}`}>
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
        </div>
      </div>
    </div>
  );
}

/* ------- ENDED ------- */
function EndedView({ players, profiles }: { players: Player[]; profiles: Record<string, string> }) {
  const sold = players.filter((p) => p.status === "sold");
  const totals = sold.reduce<Record<string, number>>((acc, p) => {
    if (p.sold_to && p.sold_price) acc[p.sold_to] = (acc[p.sold_to] ?? 0) + Number(p.sold_price);
    return acc;
  }, {});
  return (
    <div className="animate-rise">
      <p className="text-xs uppercase tracking-[0.4em] text-silver-dim">Final Gavel</p>
      <h2 className="display mt-4 text-6xl md:text-8xl text-chrome">Room Closed.</h2>

      <div className="mt-16 grid gap-8 lg:grid-cols-2">
        <div className="border border-border bg-card">
          <div className="border-b border-border p-5">
            <h3 className="display text-2xl">Results</h3>
          </div>
          <ul>
            {sold.map((p) => (
              <li key={p.id} className="flex items-center justify-between border-b border-border/40 px-5 py-3">
                <span className="display text-lg">{p.name}</span>
                <span className="text-right">
                  <div className="font-mono text-sm text-silver">{formatBDT(p.sold_price ?? 0)}</div>
                  <div className="font-mono text-[10px] uppercase text-silver-dim">{p.sold_to ? profiles[p.sold_to] : ""}</div>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="border border-border bg-card">
          <div className="border-b border-border p-5">
            <h3 className="display text-2xl">Standings</h3>
          </div>
          <ul>
            {Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([uid, sum], i) => (
              <li key={uid} className="flex items-center justify-between border-b border-border/40 px-5 py-4">
                <span className="flex items-center gap-4">
                  <span className="display text-3xl text-silver-dim">{String(i + 1).padStart(2, "0")}</span>
                  <span className="display text-xl">{profiles[uid] ?? "Bidder"}</span>
                </span>
                <span className="font-mono text-sm text-silver">{formatBDT(sum)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
