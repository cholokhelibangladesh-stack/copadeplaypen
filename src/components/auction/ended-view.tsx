import { useMemo } from "react";
import { downloadText, toCsv } from "@/lib/csv";
import { formatBDT } from "@/lib/format";
import {
  buildTeams,
  type Auction,
  type Participant,
  type Player,
  type Sponsor,
} from "@/lib/auction-types";
import { Money, btnText } from "./brand";
import { PlayersCard } from "./host-lobby";
import { SponsorBand } from "./sponsors";

export function EndedView({
  auction,
  players,
  participants,
  sponsors,
  names,
  isHost,
}: {
  auction: Auction;
  players: Player[];
  participants: Participant[];
  sponsors: Sponsor[];
  names: Record<string, string>;
  isHost: boolean;
}) {
  const teams = useMemo(
    () => buildTeams(participants, players, names),
    [participants, players, names],
  );
  const soldList = players
    .filter((p) => p.status === "sold")
    .sort((a, b) => Number(b.sold_price) - Number(a.sold_price));
  const top = soldList[0];
  const total = soldList.reduce((s, p) => s + Number(p.sold_price ?? 0), 0);

  const exportCsv = () => {
    const rows: (string | number | null)[][] = [["team", "player", "price_k"]];
    teams.forEach((t) => t.roster.forEach((p) => rows.push([t.name, p.name, p.sold_price])));
    downloadText(`${auction.name.replace(/\W+/g, "-").toLowerCase()}-squads.csv`, toCsv(rows));
  };

  return (
    <div>
      <section className="enter relative overflow-hidden rounded-[28px] bg-violet px-8 py-12 text-white md:px-14 md:py-16">
        <p className="font-mono text-[11px] uppercase tracking-[0.24em] text-white/80">
          Auction complete
        </p>
        <h2 className="mt-4 font-anton text-6xl uppercase leading-[0.88] md:text-8xl">
          Every player
          <br />
          has a team
        </h2>
        <dl className="mt-10 grid max-w-3xl grid-cols-3 border-t border-white/25 pt-6">
          <div>
            <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/70">
              Players sold
            </dt>
            <dd className="mt-1 font-anton text-4xl">{soldList.length}</dd>
          </div>
          <div className="border-l border-white/25 pl-6">
            <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/70">
              Total spent
            </dt>
            <dd className="mt-1 font-anton text-4xl">
              <Money value={total} />
            </dd>
          </div>
          {top && (
            <div className="border-l border-white/25 pl-6">
              <dt className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/70">
                Top signing
              </dt>
              <dd className="mt-1 text-lg font-semibold leading-tight">
                {top.name}
                <br />
                <span className="text-[#ffd37e]">{formatBDT(top.sold_price)}</span> ·{" "}
                {names[top.sold_to ?? ""] ?? "Captain"}
              </dd>
            </div>
          )}
        </dl>
      </section>

      <div className="mt-6 flex justify-end">
        <button onClick={exportCsv} className={btnText}>
          Download squads as CSV
        </button>
      </div>

      <div className="mt-10 grid gap-x-14 gap-y-14 md:grid-cols-2 xl:grid-cols-3">
        {teams.map((t, i) => (
          <section key={t.participant.id} className="enter" style={{ ["--d" as string]: i }}>
            <h3 className="font-anton text-4xl uppercase leading-none text-ink">{t.name}</h3>
            <p className="mt-2 font-mono text-xs tabular-nums text-muted-foreground">
              {t.roster.length} players · spent {formatBDT(t.spent)} · {formatBDT(t.left)} left
            </p>
            <ol className="mt-4 hairline-t">
              {t.roster.length === 0 && (
                <li className="py-3 text-sm text-muted-foreground">No players</li>
              )}
              {t.roster.map((p, j) => (
                <li key={p.id} className="flex items-baseline justify-between hairline-b py-2.5">
                  <span className="flex min-w-0 items-baseline gap-3">
                    <span className="w-5 font-mono text-[11px] text-silver-dim">{j + 1}</span>
                    <span className="truncate font-semibold text-ink">{p.name}</span>
                  </span>
                  <span className="font-mono text-sm tabular-nums text-silver">
                    {formatBDT(p.sold_price)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      {isHost && (
        <details className="mt-20 hairline-t pt-8">
          <summary className="cursor-pointer font-semibold text-violet">
            Need to add more players? The auction re-opens automatically.
          </summary>
          <div className="sheet-in mt-6">
            <PlayersCard auction={auction} players={[]} compact />
          </div>
        </details>
      )}

      <div className="mt-16">
        <SponsorBand sponsors={sponsors} />
      </div>
    </div>
  );
}
