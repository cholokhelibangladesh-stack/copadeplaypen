import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatBDT } from "@/lib/format";
import { SEED_PLAYERS, DEFAULT_WALLET } from "@/lib/players-seed";
import { COPA_LOGO_URL, TITLE_SPONSOR } from "@/lib/brand-assets";
import { formatBDT as fmt } from "@/lib/format";

type Auction = {
  id: string;
  name: string;
  host_id: string;
  status: string;
  join_code: string;
  created_at: string;
};

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const navigate = useNavigate();
  const [userId, setUserId] = useState<string>("");
  const [displayName, setDisplayName] = useState<string>("");
  const [hosted, setHosted] = useState<Auction[]>([]);
  const [joined, setJoined] = useState<Auction[]>([]);
  const [newName, setNewName] = useState("");
  const [hostAlias, setHostAlias] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinAlias, setJoinAlias] = useState("");
  const [joinWallet, setJoinWallet] = useState<number>(DEFAULT_WALLET);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    setUserId(u.user.id);
    const { data: prof } = await supabase.from("profiles").select("display_name").eq("id", u.user.id).maybeSingle();
    setDisplayName(prof?.display_name ?? "");
    const { data: h } = await supabase.from("auctions").select("*").eq("host_id", u.user.id).order("created_at", { ascending: false });
    setHosted((h ?? []) as Auction[]);
    const { data: p } = await supabase.from("participants").select("auction_id, auctions(*)").eq("user_id", u.user.id);
    const joinedList = (p ?? []).map((r: any) => r.auctions).filter(Boolean).filter((a: Auction) => a.host_id !== u.user!.id);
    setJoined(joinedList as Auction[]);
  };

  useEffect(() => { load(); }, []);

  const saveAlias = async (raw: string) => {
    const alias = raw.trim().slice(0, 32);
    if (!alias) return false;
    const { error } = await supabase.from("profiles").update({ display_name: alias }).eq("id", userId);
    if (error) { toast.error(error.message); return false; }
    setDisplayName(alias);
    return true;
  };

  const createAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (!hostAlias.trim()) return toast.error("Pick a display name for this auction");
    setLoading(true);
    if (!(await saveAlias(hostAlias))) { setLoading(false); return; }
    const { data, error } = await supabase.from("auctions").insert({ name: newName.trim(), host_id: userId }).select().single();
    if (error || !data) { setLoading(false); return toast.error(error?.message ?? "Failed"); }
    const rows = SEED_PLAYERS.map((p, i) => ({ auction_id: data.id, name: p.name, base_price: p.base_price, max_price: p.max_price, position: i }));
    const { error: e2 } = await supabase.from("players").insert(rows);
    setLoading(false);
    if (e2) return toast.error(e2.message);
    setNewName("");
    navigate({ to: "/auctions/$id", params: { id: data.id } });
  };

  const joinAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    if (!joinAlias.trim()) return toast.error("Pick a display name for this auction");
    setLoading(true);
    if (!(await saveAlias(joinAlias))) { setLoading(false); return; }
    const { data: rows, error: e1 } = await supabase.rpc("lookup_auction_by_code", { _code: code });
    const a = Array.isArray(rows) ? rows[0] : null;
    if (e1 || !a) { setLoading(false); return toast.error("Invalid code"); }
    if (a.host_id === userId) { setLoading(false); navigate({ to: "/auctions/$id", params: { id: a.id } }); return; }
    const { error: e2 } = await supabase.from("participants").insert({ auction_id: a.id, user_id: userId, wallet: Math.max(100, Math.round(joinWallet)) });
    setLoading(false);
    if (e2 && !e2.message.includes("duplicate")) return toast.error(e2.message);
    toast.success("Request sent. Waiting for host approval.");
    navigate({ to: "/auctions/$id", params: { id: a.id } });
  };

  const signOut = async () => { await supabase.auth.signOut(); navigate({ to: "/" }); };

  const totalRooms = hosted.length + joined.length;
  const liveRooms = [...hosted, ...joined].filter((a) => a.status === "live").length;

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-[1400px] items-center justify-between px-8 py-8 md:px-16">
        <Link to="/" className="flex items-center gap-3">
          <img src={COPA_LOGO_URL} alt="Copa De Playpen" className="h-8 w-auto object-contain" />
        </Link>
        <div className="flex items-center gap-8">
          <img src={TITLE_SPONSOR.url} alt={TITLE_SPONSOR.name} className="hidden h-7 w-auto object-contain md:block" />
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.3em] text-silver-dim md:block">{displayName}</span>
          <button onClick={signOut} className="text-[10px] uppercase tracking-[0.3em] text-silver-dim underline underline-offset-8 decoration-transparent hover:decoration-silver-dim">Sign out</button>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] px-8 py-16 md:px-16 md:py-24">
        {/* Hero */}
        <section className="grid gap-16 border-b border-border pb-24 md:grid-cols-12">
          <div className="md:col-span-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Dashboard</p>
          </div>
          <div className="md:col-span-8">
            <p className="font-mono text-[10px] uppercase tracking-[0.4em] text-silver-dim">Welcome back</p>
            <h1 className="display mt-6 text-[clamp(3rem,9vw,7rem)] font-light leading-[0.92] tracking-[-0.02em]">
              {displayName || "Bidder"}<span className="italic font-extralight text-silver-dim" style={{ fontFamily: "'Instrument Serif', serif" }}>.</span>
            </h1>
            <p className="mt-8 max-w-md text-sm leading-relaxed text-muted-foreground">
              Host a room to run the gavel, or drop a code to join a live floor.
            </p>
          </div>
          <div className="md:col-span-2 md:text-right">
            <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-silver-dim">Rooms</p>
            <p className="display mt-3 text-4xl font-light">{totalRooms.toString().padStart(2, "0")}</p>
            <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.35em] text-silver-dim">Live now</p>
            <p className={`display mt-3 text-4xl font-light ${liveRooms > 0 ? "text-foreground" : "text-silver-dim"}`}>{liveRooms.toString().padStart(2, "0")}</p>
          </div>
        </section>


        {/* Actions */}
        <section className="mt-14">
          <div className="mb-6 flex items-baseline justify-between">
            <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-silver-dim">§ Quick actions</p>
          </div>
          <div className="grid gap-px overflow-hidden border border-border bg-border md:grid-cols-2">
            <form onSubmit={createAuction} className="flex flex-col bg-card p-8 md:p-10">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center border border-silver bg-foreground text-background text-xs font-bold">H</span>
                <p className="font-mono text-[11px] uppercase tracking-[0.35em] text-silver">Host</p>
              </div>
              <h2 className="display mt-6 text-4xl leading-tight md:text-5xl">Open a room</h2>
              <p className="mt-3 text-sm text-muted-foreground">Your player list loads automatically. You'll get a 6-char code to share.</p>
              <div className="mt-auto space-y-5 pt-8">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.3em] text-silver-dim">Room name</label>
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Draft Night I"
                    className="mt-2 w-full border-0 border-b border-border bg-transparent px-0 py-3 text-base outline-none transition focus:border-silver"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.3em] text-silver-dim">Display name · this auction</label>
                  <input
                    value={hostAlias}
                    onChange={(e) => setHostAlias(e.target.value)}
                    placeholder={displayName || "How bidders will see you"}
                    maxLength={32}
                    className="mt-2 w-full border-0 border-b border-border bg-transparent px-0 py-3 text-base outline-none transition focus:border-silver"
                  />
                </div>
                <button
                  disabled={loading || !newName.trim() || !hostAlias.trim()}
                  className="flex w-full items-center justify-center gap-2 border border-silver bg-foreground px-4 py-3.5 text-[11px] font-bold uppercase tracking-[0.3em] text-background transition hover:bg-silver disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Create auction <span aria-hidden>→</span>
                </button>
              </div>
            </form>

            <form onSubmit={joinAuction} className="flex flex-col bg-card p-8 md:p-10">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center border border-border text-silver text-xs font-bold">B</span>
                <p className="font-mono text-[11px] uppercase tracking-[0.35em] text-silver">Bidder</p>
              </div>
              <h2 className="display mt-6 text-4xl leading-tight md:text-5xl">Join a room</h2>
              <p className="mt-3 text-sm text-muted-foreground">Enter the 6-character code from your host to request a seat at the table.</p>
              <div className="mt-auto space-y-5 pt-8">
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.3em] text-silver-dim">Join code</label>
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="——————"
                    maxLength={6}
                    className="mt-2 w-full border-0 border-b border-border bg-transparent px-0 py-3 text-center font-mono text-2xl tracking-[0.6em] outline-none transition focus:border-silver"
                  />
                </div>
                <div>
                  <label className="block font-mono text-[10px] uppercase tracking-[0.3em] text-silver-dim">Display name · this auction</label>
                  <input
                    value={joinAlias}
                    onChange={(e) => setJoinAlias(e.target.value)}
                    placeholder={displayName || "How the room will see you"}
                    maxLength={32}
                    className="mt-2 w-full border-0 border-b border-border bg-transparent px-0 py-3 text-base outline-none transition focus:border-silver"
                  />
                </div>
                <div>
                  <label className="flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.3em] text-silver-dim">
                    <span>Wallet · your budget (k)</span>
                    <span className="text-silver">{fmt(joinWallet)}</span>
                  </label>
                  <input
                    type="number"
                    min={100}
                    step={10}
                    value={joinWallet}
                    onChange={(e) => setJoinWallet(Number(e.target.value) || 0)}
                    className="mt-2 w-full border-0 border-b border-border bg-transparent px-0 py-3 text-base outline-none transition focus:border-silver"
                  />
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-widest text-silver-dim">Each bidder may choose their own budget. Default {fmt(DEFAULT_WALLET)}.</p>
                </div>
                <button
                  disabled={loading || joinCode.trim().length !== 6 || !joinAlias.trim()}
                  className="flex w-full items-center justify-center gap-2 border border-silver bg-transparent px-4 py-3.5 text-[11px] font-bold uppercase tracking-[0.3em] transition hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Request seat <span aria-hidden>→</span>
                </button>
              </div>
            </form>
          </div>
        </section>

        <Section title="Your rooms" tag="§ HOSTING" auctions={hosted} empty="No rooms yet. Open one above." />
        <Section title="Rooms you're in" tag="§ BIDDING" auctions={joined} empty="You haven't joined any auctions yet." />
      </main>
    </div>
  );
}

function MiniStat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="bg-background px-6 py-5">
      <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-silver-dim">{label}</p>
      <p className={`display mt-2 text-4xl ${accent ? "text-chrome" : "text-silver"}`}>{value}</p>
    </div>
  );
}

function Section({ title, tag, auctions, empty }: { title: string; tag: string; auctions: Auction[]; empty: string }) {
  return (
    <section className="mt-20">
      <div className="mb-6 flex items-end justify-between border-b border-border pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-silver-dim">{tag}</p>
          <h3 className="display mt-2 text-3xl md:text-4xl">{title}</h3>
        </div>
        <span className="font-mono text-xs text-silver-dim">{auctions.length.toString().padStart(2, "0")}</span>
      </div>
      {auctions.length === 0 ? (
        <p className="py-10 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {auctions.map((a) => (
            <Link key={a.id} to="/auctions/$id" params={{ id: a.id }} className="group relative flex flex-col justify-between border border-border bg-card p-6 transition-all hover:border-silver hover:bg-card/60 animate-slide-in">
              <div className="flex items-start justify-between">
                <StatusPill status={a.status} />
                <span className="font-mono text-[10px] uppercase tracking-widest text-silver-dim">{a.join_code}</span>
              </div>
              <h4 className="display mt-10 text-2xl md:text-3xl leading-tight">{a.name}</h4>
              <div className="mt-6 flex items-center justify-between">
                <p className="font-mono text-[10px] uppercase tracking-widest text-silver-dim">
                  {new Date(a.created_at).toLocaleDateString()}
                </p>
                <span className="font-mono text-[10px] uppercase tracking-widest text-silver opacity-0 transition group-hover:opacity-100">Enter →</span>
              </div>
              <div className="mt-4 h-px w-8 bg-silver transition-all duration-500 group-hover:w-full" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    lobby: "border-silver-dim text-silver-dim",
    live: "border-foreground text-foreground bg-foreground/10",
    ended: "border-border text-muted-foreground",
  };
  return (
    <span className={`border ${map[status] ?? ""} px-2 py-1 text-[9px] font-bold uppercase tracking-[0.2em]`}>
      {status === "live" && <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-current align-middle" />}
      {status}
    </span>
  );
}
