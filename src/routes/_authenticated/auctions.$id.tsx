import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuctionRoom } from "@/hooks/use-auction-room";
import { StatusText, SyncText, Wordmark } from "@/components/auction/brand";
import { HostLobby } from "@/components/auction/host-lobby";
import { LiveRoom } from "@/components/auction/live-room";
import { EndedView } from "@/components/auction/ended-view";
import { SponsorBand } from "@/components/auction/sponsors";
import { formatBDT } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/auctions/$id")({
  component: AuctionRoom,
});

function AuctionRoom() {
  const { id } = Route.useParams();
  const [userId, setUserId] = useState("");
  const room = useAuctionRoom(id);
  const {
    auction,
    players,
    participants,
    bids,
    sponsors,
    names,
    serverOffsetMs,
    connected,
    loaded,
  } = room;

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? ""));
  }, []);

  if (!auction) {
    return (
      <div className="flex min-h-screen items-center justify-center font-mono text-sm uppercase tracking-[0.2em] text-muted-foreground">
        {loaded ? "Auction not found, or you haven't joined it" : "Opening the room"}
      </div>
    );
  }

  const isHost = userId === auction.host_id;
  const me = participants.find((p) => p.user_id === userId);
  const canSee = isHost || !!me?.approved;
  const sold = players.filter((p) => p.status === "sold").length;
  const total = players.filter((p) => p.status !== "withdrawn").length;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-[var(--hair)] bg-[#f5f2ff]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] items-center gap-5 px-4 py-3 md:px-8">
          <Link to="/dashboard" aria-label="Back to dashboard" className="press">
            <Wordmark size="sm" />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-anton text-2xl uppercase leading-none tracking-tight text-ink md:text-3xl">
              {auction.name}
            </h1>
            <p className="mt-1 truncate text-xs font-medium text-muted-foreground">
              {isHost
                ? "Auctioneer"
                : me?.display_name
                  ? `Captain · ${me.display_name}`
                  : "Captain"}
              <span className="mx-2 text-silver-dim">/</span>
              Code <span className="font-mono text-violet-deep">{auction.join_code}</span>
            </p>
          </div>
          <div className="hidden items-center gap-6 md:flex">
            {auction.status === "live" && (
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                {sold}/{total} sold
              </span>
            )}
            <SyncText connected={connected} />
            <StatusText status={auction.status} paused={auction.paused} />
          </div>
          <Link
            to="/dashboard"
            className="press text-sm font-semibold text-muted-foreground hover:text-violet"
          >
            Exit
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 pb-24 pt-8 md:px-8 md:pt-12">
        {!canSee && (
          <section className="enter mx-auto max-w-2xl py-24 text-center">
            <p className="label-caps">Waiting for the auctioneer</p>
            <h2 className="mt-4 font-anton text-6xl uppercase leading-[0.9] text-ink md:text-7xl">
              Seat requested
            </h2>
            <p className="mt-5 text-lg text-muted-foreground">
              You'll be let in as soon as the auctioneer approves you. Keep this page open.
            </p>
          </section>
        )}

        {canSee && auction.status === "lobby" && isHost && (
          <HostLobby
            auction={auction}
            players={players}
            participants={participants}
            sponsors={sponsors}
            names={names}
          />
        )}

        {canSee && auction.status === "lobby" && !isHost && (
          <section className="mx-auto max-w-4xl py-16">
            <p className="enter label-caps">You're in</p>
            <h2
              className="enter mt-4 font-anton text-7xl uppercase leading-[0.88] text-ink md:text-9xl"
              style={{ ["--d" as string]: 1 }}
            >
              Standing by
            </h2>
            <dl
              className="enter mt-12 grid grid-cols-3 hairline-t hairline-b"
              style={{ ["--d" as string]: 2 }}
            >
              {[
                ["Your purse", me ? formatBDT(me.wallet) : "—"],
                ["Squad size", String(auction.squad_size)],
                ["Players", String(players.length)],
              ].map(([k, v], i) => (
                <div key={k} className={`py-6 ${i ? "border-l border-[var(--hair)] pl-6" : ""}`}>
                  <dt className="label-caps">{k}</dt>
                  <dd className="mt-1 font-anton text-4xl text-ink md:text-5xl">{v}</dd>
                </div>
              ))}
            </dl>
            <p
              className="enter mt-10 font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground"
              style={{ ["--d" as string]: 3 }}
            >
              In the room
            </p>
            <p
              className="enter mt-3 text-2xl font-semibold leading-relaxed text-ink"
              style={{ ["--d" as string]: 3 }}
            >
              {participants
                .filter((p) => p.approved)
                .map((p) => names[p.user_id] ?? "Captain")
                .join(" · ")}
            </p>
            <div className="mt-16">
              <SponsorBand sponsors={sponsors} compact />
            </div>
          </section>
        )}

        {canSee && auction.status === "live" && (
          <LiveRoom
            auction={auction}
            players={players}
            participants={participants}
            bids={bids}
            sponsors={sponsors}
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
            sponsors={sponsors}
            names={names}
            isHost={isHost}
          />
        )}
      </main>
    </div>
  );
}
