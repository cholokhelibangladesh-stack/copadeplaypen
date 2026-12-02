import { useMemo } from "react";
import { Download, Trophy } from "lucide-react";
import { downloadText, toCsv } from "@/lib/csv";
import { formatBDT } from "@/lib/format";
import { buildTeams, type Auction, type Participant, type Player } from "@/lib/auction-types";
import { PlayersCard } from "./host-lobby";

export function EndedView({
  auction,
  players,
  participants,
  names,
  isHost,
}: {
  auction: Auction;
  players: Player[];
  participants: Participant[];
  names: Record<string, string>;
  isHost: boolean;
}) {
  const teams = useMemo(
    () => buildTeams(participants, players, names),
    [participants, players, names],
  );
  const top = [...players]
    .filter((p) => p.status === "sold")
    .sort((a, b) => Number(b.sold_price) - Number(a.sold_price))[0];

  const exportCsv = () => {
    const rows: (string | number | null)[][] = [["team", "player", "price_k"]];
    teams.forEach((t) => t.roster.forEach((p) => rows.push([t.name, p.name, p.sold_price])));
    downloadText(`${auction.name.replace(/\W+/g, "-").toLowerCase()}-squads.csv`, toCsv(rows));
  };

  return (
    <div className="space-y-6 animate-rise">
      <section className="stage-gradient overflow-hidden rounded-[2rem] p-8 text-white md:p-12">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-white/80">
          Auction complete
        </p>
        <h2 className="mt-3 font-anton text-6xl uppercase leading-[0.9] md:text-8xl">
          Every player has a team
        </h2>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {top && (
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold">
              <Trophy size={15} /> Top buy: {top.name} · {formatBDT(top.sold_price)} →{" "}
              {names[top.sold_to ?? ""] ?? "Captain"}
            </span>
          )}
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-violet-deep hover:bg-lilac"
          >
            <Download size={15} /> Download squads (CSV)
          </button>
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {teams.map((t) => (
          <section key={t.participant.id} className="panel overflow-hidden">
            <div className="border-b border-border p-5">
              <p className="label-caps">Captain</p>
              <h3 className="mt-1 truncate font-anton text-3xl uppercase text-ink">{t.name}</h3>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <Box label="Squad" value={`${t.roster.length}`} />
                <Box label="Spent" value={formatBDT(t.spent)} />
                <Box label="Left" value={formatBDT(t.left)} />
              </div>
            </div>
            <ul className="divide-y divide-border">
              {t.roster.length === 0 && (
                <li className="p-5 text-sm text-muted-foreground">No players.</li>
              )}
              {t.roster.map((p, i) => (
                <li key={p.id} className="flex items-center justify-between px-5 py-2.5">
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="w-5 font-mono text-xs text-silver-dim">{i + 1}</span>
                    <span className="truncate font-semibold text-ink">{p.name}</span>
                  </span>
                  <span className="text-sm font-semibold text-silver">
                    {formatBDT(p.sold_price)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {isHost && (
        <details className="panel p-6">
          <summary className="cursor-pointer font-semibold text-violet">
            Need to add more players? The auction re-opens automatically.
          </summary>
          <div className="mt-4">
            <PlayersCard auction={auction} players={[]} compact />
          </div>
        </details>
      )}
    </div>
  );
}

function Box({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-lilac-soft px-2 py-2">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      <p className="font-anton text-xl text-ink">{value}</p>
    </div>
  );
}
