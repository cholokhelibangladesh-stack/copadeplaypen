import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { formatBDT } from "@/lib/format";
import { SEED_PLAYERS } from "@/lib/players-seed";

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
  const [joinCode, setJoinCode] = useState("");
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

  const createAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setLoading(true);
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
    setLoading(true);
    const { data: rows, error: e1 } = await supabase.rpc("lookup_auction_by_code", { _code: code });
    const a = Array.isArray(rows) ? rows[0] : null;
    if (e1 || !a) { setLoading(false); return toast.error("Invalid code"); }
    if (a.host_id === userId) { setLoading(false); navigate({ to: "/auctions/$id", params: { id: a.id } }); return; }
    const { error: e2 } = await supabase.from("participants").insert({ auction_id: a.id, user_id: userId });
    setLoading(false);
    if (e2 && !e2.message.includes("duplicate")) return toast.error(e2.message);
    toast.success("Request sent. Waiting for host approval.");
    navigate({ to: "/auctions/$id", params: { id: a.id } });
  };

  const signOut = async () => { await supabase.auth.signOut(); navigate({ to: "/" }); };

  return (
    <div className="min-h-screen bg-background">
      <header className="flex items-center justify-between border-b border-border px-6 py-5 md:px-12">
        <Link to="/" className="flex items-center gap-3">
          <div className="h-2 w-2 rounded-full bg-silver" />
          <span className="text-xs uppercase tracking-[0.3em] text-silver">Copa De Playpen</span>
        </Link>
        <div className="flex items-center gap-4">
          <span className="hidden font-mono text-xs uppercase text-muted-foreground md:block">{displayName}</span>
          <button onClick={signOut} className="border border-border px-3 py-2 text-[10px] uppercase tracking-[0.2em] hover:bg-card">Sign out</button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12 md:px-12">
        <p className="text-xs uppercase tracking-[0.4em] text-silver-dim">Welcome back</p>
        <h1 className="display mt-3 text-6xl md:text-8xl text-chrome">{displayName || "Bidder"}.</h1>

        <div className="mt-16 grid gap-px bg-border md:grid-cols-2">
          <form onSubmit={createAuction} className="bg-background p-8">
            <p className="font-mono text-xs text-silver-dim">§ HOST</p>
            <h2 className="display mt-4 text-4xl">Open a room</h2>
            <p className="mt-2 text-sm text-muted-foreground">Create a new auction. Your player list loads automatically.</p>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Auction name" className="mt-6 w-full border border-border bg-input px-3 py-3 text-sm outline-none focus:border-silver" />
            <button disabled={loading} className="mt-4 w-full border border-silver bg-foreground px-4 py-3 text-xs font-bold uppercase tracking-[0.25em] text-background disabled:opacity-50">Create Auction →</button>
          </form>

          <form onSubmit={joinAuction} className="bg-background p-8">
            <p className="font-mono text-xs text-silver-dim">§ BIDDER</p>
            <h2 className="display mt-4 text-4xl">Join a room</h2>
            <p className="mt-2 text-sm text-muted-foreground">Got a code from the host? Enter it to request a seat.</p>
            <input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="6-CHAR CODE" maxLength={6} className="mt-6 w-full border border-border bg-input px-3 py-3 text-center text-xl font-mono tracking-[0.5em] outline-none focus:border-silver" />
            <button disabled={loading} className="mt-4 w-full border border-silver bg-transparent px-4 py-3 text-xs font-bold uppercase tracking-[0.25em] hover:bg-foreground hover:text-background disabled:opacity-50">Request to Join →</button>
          </form>
        </div>

        <Section title="Your rooms" tag="§ HOSTING" auctions={hosted} empty="No rooms yet. Open one above." />
        <Section title="Rooms you're in" tag="§ BIDDING" auctions={joined} empty="You haven't joined any auctions yet." />
      </main>
    </div>
  );
}

function Section({ title, tag, auctions, empty }: { title: string; tag: string; auctions: Auction[]; empty: string }) {
  return (
    <section className="mt-20">
      <div className="mb-6 flex items-end justify-between border-b border-border pb-4">
        <div>
          <p className="font-mono text-xs text-silver-dim">{tag}</p>
          <h3 className="display mt-2 text-3xl">{title}</h3>
        </div>
        <span className="font-mono text-xs text-silver-dim">{auctions.length.toString().padStart(2, "0")}</span>
      </div>
      {auctions.length === 0 ? (
        <p className="py-8 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {auctions.map((a) => (
            <Link key={a.id} to="/auctions/$id" params={{ id: a.id }} className="group border border-border bg-card p-6 transition-all hover:border-silver hover:bg-card/80 animate-slide-in">
              <div className="flex items-start justify-between">
                <StatusPill status={a.status} />
                <span className="font-mono text-[10px] uppercase text-silver-dim">{a.join_code}</span>
              </div>
              <h4 className="display mt-8 text-2xl">{a.name}</h4>
              <p className="mt-2 font-mono text-[10px] uppercase text-silver-dim">
                {new Date(a.created_at).toLocaleDateString()}
              </p>
              <div className="mt-6 h-px w-8 bg-silver transition-all duration-500 group-hover:w-full" />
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
