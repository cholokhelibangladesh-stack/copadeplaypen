import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { CSV_TEMPLATE, downloadText, playersFromCsv, type CsvResult } from "@/lib/csv";
import { INFINITY_PRICE, formatBDT } from "@/lib/format";
import {
  errMsg,
  type Auction,
  type Participant,
  type Player,
  type Sponsor,
} from "@/lib/auction-types";
import { Field, SectionHead, btnGhost, btnPrimary, btnSoft, btnText, inputCls } from "./brand";
import { PlayerDialog } from "./player-dialog";
import { SponsorManager } from "./sponsors";

type Props = {
  auction: Auction;
  players: Player[];
  participants: Participant[];
  sponsors: Sponsor[];
  names: Record<string, string>;
};

export function HostLobby({ auction, players, participants, sponsors, names }: Props) {
  const approved = participants.filter((p) => p.approved);
  const pending = participants.filter((p) => !p.approved);
  const [starting, setStarting] = useState(false);

  const start = async () => {
    setStarting(true);
    const { error } = await supabase.rpc("start_auction", { _auction_id: auction.id });
    setStarting(false);
    if (error) toast.error(errMsg(error));
  };

  const copyCode = () => {
    navigator.clipboard?.writeText(auction.join_code);
    toast.success("Join code copied");
  };

  const ready = approved.length > 0 && players.some((p) => p.status === "pending");

  return (
    <div>
      <header className="enter grid gap-8 pb-12 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <p className="label-caps">Auctioneer</p>
          <h2 className="mt-3 font-anton text-6xl uppercase leading-[0.9] tracking-tight text-ink md:text-8xl">
            Set the room
          </h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
            Upload the players, approve your captains, add sponsor logos and check the rules.
            Players go up in alphabetical order.
          </p>
        </div>
        <button
          onClick={copyCode}
          className="press text-left md:text-right"
          aria-label={`Copy join code ${auction.join_code}`}
        >
          <span className="label-caps">Join code · tap to copy</span>
          <span className="mt-2 block font-mono text-5xl font-semibold tracking-[0.25em] text-violet md:text-6xl">
            {auction.join_code}
          </span>
        </button>
      </header>

      <dl className="enter grid grid-cols-3 hairline-t hairline-b" style={{ ["--d" as string]: 1 }}>
        {[
          ["Captains", approved.length],
          ["Waiting to join", pending.length],
          ["Players", players.length],
        ].map(([k, v], i) => (
          <div key={String(k)} className={`py-6 ${i ? "border-l border-[var(--hair)] pl-6" : ""}`}>
            <dt className="label-caps">{k}</dt>
            <dd
              key={String(v)}
              className={`digit-in mt-1 font-anton text-5xl ${k === "Waiting to join" && Number(v) > 0 ? "text-violet" : "text-ink"}`}
            >
              {v}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-16 grid gap-x-20 gap-y-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div className="space-y-20">
          <div className="enter" style={{ ["--d" as string]: 2 }}>
            <RulesSection auction={auction} />
          </div>
          <div className="enter" style={{ ["--d" as string]: 3 }}>
            <CaptainsSection
              auction={auction}
              approved={approved}
              pending={pending}
              names={names}
            />
          </div>
        </div>
        <div className="space-y-20">
          <div className="enter" style={{ ["--d" as string]: 2 }}>
            <PlayersCard auction={auction} players={players} n="03" />
          </div>
          <div className="enter" style={{ ["--d" as string]: 3 }}>
            <SponsorManager auction={auction} sponsors={sponsors} n="04" />
          </div>
        </div>
      </div>

      <div className="mt-24 grid gap-6 hairline-t pt-10 md:grid-cols-[1fr_auto] md:items-center">
        <p className="text-lg text-muted-foreground">
          {ready
            ? `${players.length} players and ${approved.length} captains are ready. Opening the room starts with ${players.find((p) => p.status === "pending")?.name ?? "the first player"}.`
            : players.length === 0
              ? "Upload a player list to open the room."
              : "Approve at least one captain to open the room."}
        </p>
        <button
          onClick={start}
          disabled={!ready || starting}
          className={`${btnPrimary} px-10 py-5 text-base`}
        >
          {starting ? "Opening" : "Open the room"}
        </button>
      </div>
    </div>
  );
}

/* ---------------- 01 Rules ---------------- */
function RulesSection({ auction }: { auction: Auction }) {
  const fromAuction = () => ({
    inc: String(auction.bid_increment),
    timer: String(auction.countdown_seconds),
    squad: String(auction.squad_size),
    purse: String(auction.default_purse),
    gap: String(auction.bid_cooldown_ms / 1000),
    big: String(auction.marquee_price),
  });
  const [v, setV] = useState(fromAuction);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setV(fromAuction());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    auction.bid_increment,
    auction.countdown_seconds,
    auction.squad_size,
    auction.default_purse,
    auction.bid_cooldown_ms,
    auction.marquee_price,
  ]);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.rpc("update_auction_settings", {
      _auction_id: auction.id,
      _bid_increment: Number(v.inc),
      _countdown_seconds: Number(v.timer),
      _squad_size: Number(v.squad),
      _default_purse: Number(v.purse),
      _bid_cooldown_ms: Math.round(Number(v.gap) * 1000),
      _marquee_price: Number(v.big),
    });
    setSaving(false);
    if (error) toast.error(errMsg(error));
    else toast.success("Rules saved");
  };
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV({ ...v, [k]: e.target.value });

  return (
    <section>
      <SectionHead n="01" title="Rules" />
      <div className="grid grid-cols-2 gap-x-8 gap-y-8">
        <Field label="Raise per bid (k)">
          <input className={inputCls} type="number" min={1} value={v.inc} onChange={set("inc")} />
        </Field>
        <Field label="Timer (seconds)">
          <input
            className={inputCls}
            type="number"
            min={3}
            max={120}
            value={v.timer}
            onChange={set("timer")}
          />
        </Field>
        <Field label="Players per captain">
          <input
            className={inputCls}
            type="number"
            min={1}
            value={v.squad}
            onChange={set("squad")}
          />
        </Field>
        <Field label="Purse per captain (k)">
          <input
            className={inputCls}
            type="number"
            min={0}
            value={v.purse}
            onChange={set("purse")}
          />
        </Field>
        <Field
          label="Pause between bids (s)"
          hint="Stops everyone tapping at once. The timer starts after it."
        >
          <input
            className={inputCls}
            type="number"
            min={0}
            max={10}
            step={0.5}
            value={v.gap}
            onChange={set("gap")}
          />
        </Field>
        <Field
          label="Big-buy celebration from (k)"
          hint="Sales at or above this get the full-screen signing."
        >
          <input className={inputCls} type="number" min={0} value={v.big} onChange={set("big")} />
        </Field>
      </div>
      <p className="mt-8 text-[15px] leading-relaxed text-muted-foreground">
        A player who reaches his max price always goes to the back of the queue. Raise his max
        before he returns. Each new player is shown for two seconds before bidding opens.
      </p>
      <button onClick={save} disabled={saving} className={`${btnSoft} mt-6`}>
        {saving ? "Saving" : "Save rules"}
      </button>
    </section>
  );
}

/* ---------------- 02 Captains ---------------- */
function CaptainsSection({
  auction,
  approved,
  pending,
  names,
}: {
  auction: Auction;
  approved: Participant[];
  pending: Participant[];
  names: Record<string, string>;
}) {
  const approve = async (id: string) => {
    const { error } = await supabase.from("participants").update({ approved: true }).eq("id", id);
    if (error) toast.error(errMsg(error));
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from("participants").delete().eq("id", id);
    if (error) toast.error(errMsg(error));
  };

  return (
    <section>
      <SectionHead
        n="02"
        title="Captains"
        aside={
          <span className="font-mono text-sm text-muted-foreground">{approved.length}/15</span>
        }
      />
      {pending.length > 0 && (
        <div className="mb-8">
          <p className="label-caps text-violet">Asking to join</p>
          <ul className="mt-3 hairline-t">
            {pending.map((p) => (
              <li
                key={p.id}
                className="feed-in flex items-center justify-between gap-3 hairline-b py-3.5"
              >
                <span className="font-semibold text-ink">{names[p.user_id] ?? "Captain"}</span>
                <span className="flex items-center gap-5">
                  <button onClick={() => remove(p.id)} className={`${btnText} text-destructive`}>
                    Decline
                  </button>
                  <button onClick={() => approve(p.id)} className={`${btnPrimary} px-4 py-2`}>
                    Let in
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {approved.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">
          Share the code{" "}
          <span className="font-mono font-semibold text-violet">{auction.join_code}</span> with your
          captains.
        </p>
      ) : (
        <ul className="hairline-t">
          {approved.map((p) => (
            <CaptainRow
              key={p.id}
              p={p}
              name={names[p.user_id] ?? "Captain"}
              onRemove={() => remove(p.id)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function CaptainRow({ p, name, onRemove }: { p: Participant; name: string; onRemove: () => void }) {
  const [purse, setPurse] = useState(String(p.wallet));
  useEffect(() => setPurse(String(p.wallet)), [p.wallet]);
  const save = async () => {
    if (Number(purse) === Number(p.wallet)) return;
    const { error } = await supabase.rpc("set_captain_purse", {
      _participant_id: p.id,
      _wallet: Number(purse),
    });
    if (error) {
      toast.error(errMsg(error));
      setPurse(String(p.wallet));
    } else toast.success(`${name}'s purse is now ${formatBDT(Number(purse))}`);
  };
  return (
    <li className="enter flex items-center justify-between gap-4 hairline-b py-3">
      <span className="min-w-0 truncate font-semibold text-ink">{name}</span>
      <span className="flex items-center gap-4">
        <label className="flex items-baseline gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
            Purse
          </span>
          <input
            aria-label={`${name} purse`}
            className="w-20 border-0 border-b border-[#ddd5fb] bg-transparent py-1 text-right font-mono text-sm tabular-nums outline-none focus:border-violet"
            type="number"
            value={purse}
            onChange={(e) => setPurse(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          />
        </label>
        <button onClick={onRemove} className={`${btnText} text-muted-foreground`}>
          Remove
        </button>
      </span>
    </li>
  );
}

/* ---------------- 03 Players (CSV) ---------------- */
export function PlayersCard({
  auction,
  players,
  compact = false,
  n,
}: {
  auction: Auction;
  players: Player[];
  compact?: boolean;
  n?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<CsvResult | null>(null);
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<Player | null>(null);
  const [quick, setQuick] = useState({ name: "", base: "", max: "" });
  const isLobby = auction.status === "lobby";

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setFileName(f.name);
    setPreview(playersFromCsv(await f.text()));
    if (fileRef.current) fileRef.current.value = "";
  };

  const doImport = async (replace: boolean) => {
    if (!preview?.players.length) return;
    setImporting(true);
    const { data, error } = await supabase.rpc("import_players", {
      _auction_id: auction.id,
      _rows: preview.players,
      _replace: replace,
    });
    setImporting(false);
    if (error) return toast.error(errMsg(error));
    toast.success(`${data} players ${replace ? "loaded" : "added"} in alphabetical order`);
    setPreview(null);
  };

  const addOne = async (e: React.FormEvent) => {
    e.preventDefault();
    const base = Number(quick.base);
    const max = quick.max.trim() === "" ? INFINITY_PRICE : Number(quick.max);
    if (!quick.name.trim() || !Number.isFinite(base) || !Number.isFinite(max) || max < base) {
      return toast.error(
        "Enter a name, a base price, and a max at least as high (blank max means no cap)",
      );
    }
    const { error } = await supabase.rpc("import_players", {
      _auction_id: auction.id,
      _rows: [{ name: quick.name.trim(), base_price: base, max_price: max, details: {} }],
      _replace: false,
    });
    if (error) return toast.error(errMsg(error));
    setQuick({ name: "", base: "", max: "" });
  };

  const sortAZ = async () => {
    const { error } = await supabase.rpc("sort_players_alphabetically", {
      _auction_id: auction.id,
    });
    if (error) toast.error(errMsg(error));
    else toast.success("Queue sorted A to Z");
  };

  const del = async (p: Player) => {
    if (!confirm(`Delete ${p.name} from the list?`)) return;
    const { error } = await supabase.rpc("delete_player", { _player_id: p.id });
    if (error) toast.error(errMsg(error));
  };

  return (
    <section>
      <SectionHead
        n={n}
        title={compact ? "Add players" : "Players"}
        aside={
          <span className="flex gap-6">
            <button
              className={btnText}
              onClick={() => downloadText("copa-players-template.csv", CSV_TEMPLATE)}
            >
              Template
            </button>
            <button className={btnText} onClick={() => fileRef.current?.click()}>
              Upload CSV
            </button>
          </span>
        }
      />
      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />

      {!preview && players.length === 0 && (
        <button
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onFile(e.dataTransfer.files?.[0]);
          }}
          className="press block w-full rounded-2xl border-2 border-dashed border-[#d6ccff] px-8 py-14 text-left hover:border-violet"
        >
          <span className="block font-anton text-4xl uppercase text-violet">Drop the CSV here</span>
          <span className="mt-3 block max-w-md text-[15px] leading-relaxed text-muted-foreground">
            Columns <span className="font-mono text-ink">name, base_price, max_price</span>. Extra
            columns such as position, age or photo_url show on the big screen. Leave max_price blank
            for no cap.
          </span>
        </button>
      )}

      {preview && (
        <div className="sheet-in rounded-2xl bg-white/70 p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-semibold text-ink">
              {fileName} · {preview.players.length} players
            </p>
            {preview.extraColumns.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Also showing: {preview.extraColumns.join(", ")}
              </p>
            )}
          </div>
          {preview.errors.length > 0 && (
            <ul className="mt-3 max-h-28 space-y-1 overflow-y-auto text-sm text-destructive">
              {preview.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {preview.players.length > 0 && (
            <ul className="mt-4 max-h-56 overflow-y-auto hairline-t text-sm">
              {preview.players.slice(0, 300).map((p, i) => (
                <li key={i} className="flex justify-between hairline-b py-2">
                  <span className="font-medium">{p.name}</span>
                  <span className="font-mono tabular-nums text-muted-foreground">
                    {formatBDT(p.base_price)} to {formatBDT(p.max_price)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button className={btnGhost} onClick={() => setPreview(null)}>
              Cancel
            </button>
            {players.length > 0 || compact ? (
              <button
                className={btnSoft}
                disabled={importing || !preview.players.length}
                onClick={() => doImport(false)}
              >
                Add to list
              </button>
            ) : null}
            {isLobby && !compact && (
              <button
                className={btnPrimary}
                disabled={importing || !preview.players.length}
                onClick={() => doImport(true)}
              >
                {players.length ? "Replace list" : "Load players"}
              </button>
            )}
          </div>
        </div>
      )}

      <form
        onSubmit={addOne}
        className="mt-8 grid grid-cols-[1fr_4.5rem_4.5rem_auto] items-end gap-4"
      >
        <Field label="Add one player">
          <input
            className={inputCls}
            placeholder="Name"
            value={quick.name}
            onChange={(e) => setQuick({ ...quick, name: e.target.value })}
          />
        </Field>
        <Field label="Base">
          <input
            className={inputCls}
            type="number"
            value={quick.base}
            onChange={(e) => setQuick({ ...quick, base: e.target.value })}
          />
        </Field>
        <Field label="Max">
          <input
            className={inputCls}
            type="number"
            value={quick.max}
            onChange={(e) => setQuick({ ...quick, max: e.target.value })}
          />
        </Field>
        <button className={`${btnSoft} px-4`}>Add</button>
      </form>

      {!compact && players.length > 0 && (
        <>
          <div className="mt-10 flex items-baseline justify-between">
            <span className="label-caps">Auction order</span>
            {isLobby && (
              <button onClick={sortAZ} className={btnText}>
                Sort A to Z
              </button>
            )}
          </div>
          <ol className="mt-3 max-h-[560px] overflow-y-auto hairline-t">
            {players.map((p, i) => (
              <li
                key={p.id}
                className="group flex items-center gap-4 hairline-b py-3 transition-colors hover:bg-white/60"
              >
                <span className="w-7 font-mono text-[11px] text-silver-dim">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{p.name}</p>
                  {Object.keys(p.details ?? {}).length > 0 && (
                    <p className="truncate text-xs text-muted-foreground">
                      {Object.entries(p.details)
                        .filter(([k]) => !/photo|image|pic/i.test(k))
                        .map(([, v]) => v)
                        .join(" · ")}
                    </p>
                  )}
                </div>
                <span className="whitespace-nowrap font-mono text-xs tabular-nums text-silver">
                  {formatBDT(p.base_price)} to {formatBDT(p.max_price)}
                </span>
                <span className="flex gap-4 opacity-70 transition-opacity group-hover:opacity-100">
                  <button onClick={() => setEditing(p)} className={btnText}>
                    Edit
                  </button>
                  {isLobby && (
                    <button onClick={() => del(p)} className={`${btnText} text-muted-foreground`}>
                      Delete
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      <PlayerDialog
        player={editing}
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
      />
    </section>
  );
}
