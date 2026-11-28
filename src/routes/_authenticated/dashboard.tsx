import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowRight, Gavel, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  StatusPill,
  Wordmark,
  Field,
  btnGhost,
  btnPrimary,
  inputCls,
} from "@/components/auction/brand";
import { errMsg } from "@/lib/auction-types";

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
  const [userId, setUserId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [hosted, setHosted] = useState<Auction[]>([]);
  const [joined, setJoined] = useState<Auction[]>([]);
  const [newName, setNewName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [teamName, setTeamName] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    setUserId(u.user.id);
    const { data: prof } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", u.user.id)
      .maybeSingle();
    setDisplayName(prof?.display_name ?? "");
    const { data: h } = await supabase
      .from("auctions")
      .select("id,name,host_id,status,join_code,created_at")
      .eq("host_id", u.user.id)
      .order("created_at", { ascending: false });
    setHosted((h ?? []) as Auction[]);
    const { data: p } = await supabase
      .from("participants")
      .select("auction_id, auctions(id,name,host_id,status,join_code,created_at)")
      .eq("user_id", u.user.id);
    const list = (p ?? [])
      .map((r) => (r as unknown as { auctions: Auction | null }).auctions)
      .filter((a): a is Auction => !!a && a.host_id !== u.user!.id);
    setJoined(list);
  };

  useEffect(() => {
    load();
  }, []);

  const createAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("auctions")
      .insert({ name: newName.trim(), host_id: userId })
      .select("id")
      .single();
    setLoading(false);
    if (error || !data) return toast.error(errMsg(error ?? "Could not create the auction"));
    setNewName("");
    navigate({ to: "/auctions/$id", params: { id: data.id } });
  };

  const joinAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    const team = teamName.trim().slice(0, 32);
    if (code.length !== 6 || !team) return;
    setLoading(true);
    const { data: rows, error: e1 } = await supabase.rpc("lookup_auction_by_code", { _code: code });
    const a = Array.isArray(rows) ? rows[0] : null;
    if (e1 || !a) {
      setLoading(false);
      return toast.error("That code doesn't match an auction");
    }
    if (a.host_id === userId) {
      setLoading(false);
      return navigate({ to: "/auctions/$id", params: { id: a.id } });
    }
    const { error: e2 } = await supabase
      .from("participants")
      .insert({ auction_id: a.id, user_id: userId, display_name: team });
    if (e2 && /duplicate/i.test(e2.message)) {
      await supabase
        .from("participants")
        .update({ display_name: team })
        .eq("auction_id", a.id)
        .eq("user_id", userId);
    } else if (e2) {
      setLoading(false);
      return toast.error(errMsg(e2));
    }
    setLoading(false);
    toast.success("Request sent — waiting for the auctioneer to let you in");
    navigate({ to: "/auctions/$id", params: { id: a.id } });
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/" });
  };

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-[1300px] items-center justify-between px-6 py-6 md:px-10">
        <Link to="/">
          <Wordmark size="sm" />
        </Link>
        <div className="flex items-center gap-5">
          <span className="hidden text-sm font-semibold text-muted-foreground md:block">
            {displayName}
          </span>
          <button
            onClick={signOut}
            className="text-sm font-semibold text-violet hover:text-violet-deep"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1300px] px-6 pb-20 md:px-10">
        <section className="py-10 md:py-14">
          <p className="label-caps">Copa De Playpen · Player auction</p>
          <h1 className="mt-3 font-anton text-6xl uppercase leading-[0.9] tracking-tight text-ink md:text-8xl">
            Welcome{displayName ? `, ${displayName}` : ""}
          </h1>
          <p className="mt-4 max-w-xl text-lg text-muted-foreground">
            Run the auction as the auctioneer, or enter a code to bid as a team captain.
          </p>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <form onSubmit={createAuction} className="panel flex flex-col p-7 md:p-9">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet text-white">
              <Gavel size={20} />
            </span>
            <h2 className="mt-5 font-anton text-4xl uppercase text-ink">Host an auction</h2>
            <p className="mt-2 text-muted-foreground">
              You'll upload the player list as a CSV, set the rules and get a 6-letter code for
              captains.
            </p>
            <div className="mt-auto space-y-4 pt-7">
              <Field label="Auction name">
                <input
                  className={inputCls}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Copa IV · Boys Auction"
                />
              </Field>
              <button disabled={loading || !newName.trim()} className={`${btnPrimary} w-full`}>
                Create auction <ArrowRight size={16} />
              </button>
            </div>
          </form>

          <form onSubmit={joinAuction} className="panel flex flex-col p-7 md:p-9">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lilac text-violet-deep">
              <Users size={20} />
            </span>
            <h2 className="mt-5 font-anton text-4xl uppercase text-ink">Join as captain</h2>
            <p className="mt-2 text-muted-foreground">
              Enter the code from the auctioneer. Your purse is set by the auctioneer.
            </p>
            <div className="mt-auto space-y-4 pt-7">
              <Field label="Join code">
                <input
                  className={`${inputCls} text-center font-mono text-2xl tracking-[0.5em]`}
                  value={joinCode}
                  maxLength={6}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="••••••"
                />
              </Field>
              <Field label="Team name">
                <input
                  className={inputCls}
                  value={teamName}
                  maxLength={32}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Team Blue"
                />
              </Field>
              <button
                disabled={loading || joinCode.trim().length !== 6 || !teamName.trim()}
                className={`${btnGhost} w-full py-3`}
              >
                Request a seat <ArrowRight size={16} />
              </button>
            </div>
          </form>
        </section>

        <RoomList
          title="Auctions you run"
          auctions={hosted}
          empty="No auctions yet. Create one above."
        />
        <RoomList
          title="Auctions you're bidding in"
          auctions={joined}
          empty="You haven't joined an auction yet."
        />
      </main>
    </div>
  );
}

function RoomList({
  title,
  auctions,
  empty,
}: {
  title: string;
  auctions: Auction[];
  empty: string;
}) {
  return (
    <section className="mt-14">
      <div className="flex items-end justify-between border-b border-border pb-3">
        <h3 className="font-anton text-3xl uppercase text-ink">{title}</h3>
        <span className="text-sm font-semibold text-muted-foreground">{auctions.length}</span>
      </div>
      {auctions.length === 0 ? (
        <p className="py-8 text-muted-foreground">{empty}</p>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {auctions.map((a) => (
            <Link
              key={a.id}
              to="/auctions/$id"
              params={{ id: a.id }}
              className="panel group flex flex-col p-5 transition hover:-translate-y-0.5 hover:border-violet/40"
            >
              <div className="flex items-center justify-between">
                <StatusPill status={a.status} />
                <span className="font-mono text-sm text-violet-deep">{a.join_code}</span>
              </div>
              <h4 className="mt-6 font-anton text-3xl uppercase leading-tight text-ink">
                {a.name}
              </h4>
              <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
                <span>{new Date(a.created_at).toLocaleDateString()}</span>
                <span className="font-semibold text-violet opacity-0 transition group-hover:opacity-100">
                  Enter →
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
