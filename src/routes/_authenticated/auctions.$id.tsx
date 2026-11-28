import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuctionRoom } from "@/hooks/use-auction-room";
import { ConnectionDot, StatusPill, Wordmark } from "@/components/auction/brand";
import { HostLobby } from "@/components/auction/host-lobby";
import { LiveRoom } from "@/components/auction/live-room";
import { EndedView } from "@/components/auction/ended-view";

export const Route = createFileRoute("/_authenticated/auctions/$id")({
  component: AuctionRoom,
});

function AuctionRoom() {
  const { id } = Route.useParams();
  const [userId, setUserId] = useState("");
  const room = useAuctionRoom(id);
  const { auction, players, participants, bids, names, serverOffsetMs, connected, loaded } = room;

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? ""));
  }, []);

  if (!auction) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        {loaded ? "Auction not found, or you haven't joined it." : "Loading the room…"}
      </div>
    );
  }

  const isHost = userId === auction.host_id;
  const me = participants.find((p) => p.user_id === userId);
  const canSee = isHost || !!me?.approved;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] items-center gap-4 px-4 py-3 md:px-8">
          <Link to="/dashboard" aria-label="Back to dashboard">
            <Wordmark size="sm" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-anton text-2xl uppercase leading-none tracking-tight text-ink md:text-3xl">
              {auction.name}
            </h1>
            <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
              {isHost
                ? "You are the auctioneer"
                : me?.display_name
                  ? `Captain · ${me.display_name}`
                  : "Captain"}{" "}
              · Code <span className="font-mono text-violet-deep">{auction.join_code}</span>
            </p>
          </div>
          <div className="hidden items-center gap-4 sm:flex">
            <ConnectionDot connected={connected} />
            <StatusPill status={auction.status} paused={auction.paused} />
          </div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-lilac hover:text-violet-deep"
          >
            <LogOut size={15} /> Exit
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-6 md:px-8 md:py-8">
        {!canSee && (
          <div className="panel mx-auto max-w-xl p-12 text-center">
            <span className="mx-auto block h-3 w-3 animate-pulse rounded-full bg-violet" />
            <p className="label-caps mt-6">Waiting for the auctioneer</p>
            <h2 className="mt-3 font-anton text-5xl uppercase text-ink">Seat requested</h2>
            <p className="mt-3 text-muted-foreground">
              You'll be let in as soon as the auctioneer approves you. Keep this page open.
            </p>
          </div>
        )}

        {canSee && auction.status === "lobby" && isHost && (
          <HostLobby
            auction={auction}
            players={players}
            participants={participants}
            names={names}
          />
        )}

        {canSee && auction.status === "lobby" && !isHost && (
          <div className="panel mx-auto max-w-2xl p-10 text-center">
            <p className="label-caps">You're in</p>
            <h2 className="mt-3 font-anton text-6xl uppercase text-ink">Standing by</h2>
            <p className="mt-3 text-muted-foreground">
              {players.length} players · purse {me ? `৳ ${me.wallet}k` : "—"} · up to{" "}
              {auction.squad_size} players per team. The auction starts when the auctioneer drops
              the gavel.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {participants
                .filter((p) => p.approved)
                .map((p) => (
                  <span
                    key={p.id}
                    className="rounded-full bg-lilac px-3 py-1 text-sm font-semibold text-violet-deep"
                  >
                    {names[p.user_id] ?? "Captain"}
                  </span>
                ))}
            </div>
          </div>
        )}

        {canSee && auction.status === "live" && (
          <LiveRoom
            auction={auction}
            players={players}
            participants={participants}
            bids={bids}
            names={names}
            isHost={isHost}
            userId={userId}
            serverOffsetMs={serverOffsetMs}
          />
        )}

        {canSee && auction.status === "ended" && (
          <EndedView
            auction={auction}
            players={players}
            participants={participants}
            names={names}
            isHost={isHost}
          />
        )}
      </main>
    </div>
  );
}
