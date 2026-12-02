import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDownAZ,
  Check,
  Copy,
  Download,
  FileUp,
  Pencil,
  Play,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CSV_TEMPLATE, downloadText, playersFromCsv, type CsvResult } from "@/lib/csv";
import { INFINITY_PRICE, formatBDT } from "@/lib/format";
import { errMsg, type Auction, type Participant, type Player } from "@/lib/auction-types";
import { Field, btnGhost, btnPrimary, btnSoft, inputCls } from "./brand";
import { PlayerDialog } from "./player-dialog";

type Props = {
  auction: Auction;
  players: Player[];
  participants: Participant[];
  names: Record<string, string>;
};

export function HostLobby({ auction, players, participants, names }: Props) {
  const approved = participants.filter((p) => p.approved);
  const pending = participants.filter((p) => !p.approved);
  const [starting, setStarting] = useState(false);

  const start = async () => {
    setStarting(true);
    const { error } = await supabase.rpc("start_auction", { _auction_id: auction.id });
    setStarting(false);
    if (error) toast.error(errMsg(error));
    else toast.success("Auction is live");
  };

  const copyCode = () => {
    navigator.clipboard?.writeText(auction.join_code);
    toast.success("Join code copied");
  };

  const ready = approved.length > 0 && players.some((p) => p.status === "pending");

  return (
    <div className="space-y-6 animate-rise">
      <section className="panel overflow-hidden">
        <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-center md:p-8">
          <div>
            <p className="label-caps">Auctioneer console</p>
            <h2 className="mt-2 font-anton text-5xl uppercase leading-none tracking-tight text-ink md:text-6xl">
              Set the room
            </h2>
            <p className="mt-3 max-w-xl text-[15px] text-muted-foreground">
              Upload your player list, approve the captains, check the rules — then start the
              auction. Players are auctioned in alphabetical order.
            </p>
          </div>
          <button
            onClick={copyCode}
            className="group rounded-2xl bg-lilac px-6 py-4 text-left transition hover:bg-[#ddd4ff]"
          >
            <span className="label-caps flex items-center gap-2 text-violet-deep">
              Join code <Copy size={12} />
            </span>
            <span className="mt-1 block font-mono text-4xl font-semibold tracking-[0.3em] text-violet-deep">
              {auction.join_code}
            </span>
          </button>
        </div>
        <div className="grid grid-cols-3 border-t border-border bg-lilac-soft text-center">
          <Stat label="Captains" value={`${approved.length}`} />
          <Stat label="Waiting" value={`${pending.length}`} highlight={pending.length > 0} />
          <Stat label="Players" value={`${players.length}`} />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="space-y-6">
          <SettingsCard auction={auction} />
          <CaptainsCard auction={auction} approved={approved} pending={pending} names={names} />
          <button
            onClick={start}
            disabled={!ready || starting}
            className={`${btnPrimary} w-full py-5 text-base`}
          >
            <Play size={18} /> {starting ? "Starting…" : "Start the auction"}
          </button>
          {!ready && (
            <p className="text-center text-sm text-muted-foreground">
              {players.length === 0
                ? "Upload a player list to begin."
                : "Approve at least one captain to begin."}
            </p>
          )}
        </div>
        <PlayersCard auction={auction} players={players} />
      </div>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="px-4 py-4">
      <p className="label-caps">{label}</p>
      <p className={`mt-1 font-anton text-3xl ${highlight ? "text-violet" : "text-ink"}`}>
        {value}
      </p>
    </div>
  );
}

/* ---------------- Rules / settings ---------------- */
function SettingsCard({ auction }: { auction: Auction }) {
  const [v, setV] = useState({
    inc: String(auction.bid_increment),
    timer: String(auction.countdown_seconds),
    squad: String(auction.squad_size),
    purse: String(auction.default_purse),
    gap: String(auction.bid_cooldown_ms / 1000),
  });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setV({
      inc: String(auction.bid_increment),
      timer: String(auction.countdown_seconds),
      squad: String(auction.squad_size),
      purse: String(auction.default_purse),
      gap: String(auction.bid_cooldown_ms / 1000),
    });
  }, [
    auction.bid_increment,
    auction.countdown_seconds,
    auction.squad_size,
    auction.default_purse,
    auction.bid_cooldown_ms,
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
    });
    setSaving(false);
    if (error) toast.error(errMsg(error));
    else toast.success("Rules saved");
  };

  return (
    <section className="panel p-6">
      <p className="label-caps">Rules</p>
      <h3 className="mt-1 font-anton text-3xl uppercase text-ink">Auction settings</h3>
      <div className="mt-5 grid grid-cols-2 gap-4">
        <Field label="Bid increment (k)">
          <input
            className={inputCls}
            type="number"
            min={1}
            value={v.inc}
            onChange={(e) => setV({ ...v, inc: e.target.value })}
          />
        </Field>
        <Field label="Timer (seconds)">
          <input
            className={inputCls}
            type="number"
            min={3}
            max={120}
            value={v.timer}
            onChange={(e) => setV({ ...v, timer: e.target.value })}
          />
        </Field>
        <Field label="Players per captain">
          <input
            className={inputCls}
            type="number"
            min={1}
            value={v.squad}
            onChange={(e) => setV({ ...v, squad: e.target.value })}
          />
        </Field>
        <Field label="Purse per captain (k)">
          <input
            className={inputCls}
            type="number"
            min={0}
            value={v.purse}
            onChange={(e) => setV({ ...v, purse: e.target.value })}
          />
        </Field>
        <div className="col-span-2">
          <Field
            label="Pause between bids (seconds)"
            hint="After every bid, bidding locks briefly so captains can't all tap at once and race the price to the max. Reaching a player's max price always sends him to the back of the queue; set a higher max before he returns."
          >
            <input
              className={inputCls}
              type="number"
              min={0}
              max={10}
              step={0.5}
              value={v.gap}
              onChange={(e) => setV({ ...v, gap: e.target.value })}
            />
          </Field>
        </div>
      </div>
      <button onClick={save} disabled={saving} className={`${btnSoft} mt-5 w-full`}>
        {saving ? "Saving…" : "Save rules"}
      </button>
    </section>
  );
}

/* ---------------- Captains ---------------- */
function CaptainsCard({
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
    <section className="panel overflow-hidden">
      <div className="flex items-end justify-between p-6 pb-4">
        <div>
          <p className="label-caps">Seats</p>
          <h3 className="mt-1 font-anton text-3xl uppercase text-ink">Captains</h3>
        </div>
        <span className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
          <Users size={14} /> {approved.length}/15
        </span>
      </div>

      {pending.length > 0 && (
        <div className="border-y border-border bg-lilac-soft px-6 py-3">
          <p className="label-caps text-violet-deep">Asking to join · {pending.length}</p>
          <ul className="mt-2 space-y-2">
            {pending.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 animate-slide-in">
                <span className="font-semibold text-ink">{names[p.user_id] ?? "Captain"}</span>
                <span className="flex gap-2">
                  <button
                    onClick={() => approve(p.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-sold px-3 py-1.5 text-xs font-bold text-white hover:opacity-90"
                  >
                    <Check size={13} /> Approve
                  </button>
                  <button
                    onClick={() => remove(p.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-destructive ring-1 ring-border hover:bg-destructive/5"
                  >
                    <X size={13} /> Deny
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {approved.length === 0 ? (
        <p className="px-6 pb-6 text-sm text-muted-foreground">
          Share the join code <b className="font-mono text-violet-deep">{auction.join_code}</b> with
          your captains.
        </p>
      ) : (
        <ul className="divide-y divide-border">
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
    <li className="flex items-center justify-between gap-3 px-6 py-3">
      <span className="min-w-0 truncate font-semibold text-ink">{name}</span>
      <span className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Purse</span>
        <input
          className="w-24 rounded-lg border border-border px-2 py-1.5 text-right text-sm font-semibold outline-none focus:border-violet"
          type="number"
          value={purse}
          onChange={(e) => setPurse(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
        <button
          onClick={onRemove}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/5 hover:text-destructive"
          aria-label={`Remove ${name}`}
        >
          <X size={15} />
        </button>
      </span>
    </li>
  );
}

/* ---------------- Players (CSV) ---------------- */
export function PlayersCard({
  auction,
  players,
  compact = false,
}: {
  auction: Auction;
  players: Player[];
  compact?: boolean;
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
    const text = await f.text();
    setPreview(playersFromCsv(text));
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
        "Enter a name, a base price, and a max price at least as high (blank max = no cap)",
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
    else toast.success("Queue sorted A → Z");
  };

  const del = async (p: Player) => {
    if (!confirm(`Delete ${p.name} from the list?`)) return;
    const { error } = await supabase.rpc("delete_player", { _player_id: p.id });
    if (error) toast.error(errMsg(error));
  };

  return (
    <section className="panel flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-3 p-6 pb-4">
        <div>
          <p className="label-caps">Player list</p>
          <h3 className="mt-1 font-anton text-3xl uppercase text-ink">
            {compact ? "Add players" : "The draft"}
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className={btnGhost}
            onClick={() => downloadText("copa-players-template.csv", CSV_TEMPLATE)}
          >
            <Download size={14} /> Template
          </button>
          <button className={btnSoft} onClick={() => fileRef.current?.click()}>
            <FileUp size={14} /> Upload CSV
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </div>
      </div>

      {!preview && players.length === 0 && (
        <button
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onFile(e.dataTransfer.files?.[0]);
          }}
          className="mx-6 mb-6 rounded-2xl border-2 border-dashed border-[#cfc3ff] bg-lilac-soft px-6 py-12 text-center transition hover:border-violet"
        >
          <FileUp className="mx-auto text-violet" size={28} />
          <p className="mt-3 font-semibold text-ink">Drop your CSV here, or click to choose</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Columns: <code className="font-mono">name, base_price, max_price</code>. Any extra
            columns (position, age, category, photo_url…) show on the big screen. Leave max_price
            blank for no cap.
          </p>
        </button>
      )}

      {preview && (
        <div className="mx-6 mb-6 rounded-2xl border border-[#d9d0ff] bg-lilac-soft p-5 animate-pop-in">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-semibold text-ink">
              {fileName}: {preview.players.length} players found
            </p>
            {preview.extraColumns.length > 0 && (
              <p className="text-xs text-muted-foreground">
                Extra details: {preview.extraColumns.join(", ")}
              </p>
            )}
          </div>
          {preview.errors.length > 0 && (
            <ul className="mt-3 max-h-28 space-y-1 overflow-y-auto rounded-xl bg-white p-3 text-xs text-destructive">
              {preview.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {preview.players.length > 0 && (
            <ul className="mt-3 max-h-48 divide-y divide-border overflow-y-auto rounded-xl bg-white text-sm">
              {preview.players.slice(0, 200).map((p, i) => (
                <li key={i} className="flex justify-between px-3 py-2">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-muted-foreground">
                    {formatBDT(p.base_price)} → {formatBDT(p.max_price)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button className={btnGhost} onClick={() => setPreview(null)}>
              Cancel
            </button>
            {players.length > 0 && (
              <button
                className={btnSoft}
                disabled={importing || !preview.players.length}
                onClick={() => doImport(false)}
              >
                Add to list
              </button>
            )}
            {isLobby && (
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

      <form onSubmit={addOne} className="mx-6 mb-4 grid grid-cols-[1fr_5rem_5rem_auto] gap-2">
        <input
          className={inputCls}
          placeholder="Add one player…"
          value={quick.name}
          onChange={(e) => setQuick({ ...quick, name: e.target.value })}
        />
        <input
          className={inputCls}
          placeholder="Base"
          type="number"
          value={quick.base}
          onChange={(e) => setQuick({ ...quick, base: e.target.value })}
        />
        <input
          className={inputCls}
          placeholder="Max"
          type="number"
          value={quick.max}
          onChange={(e) => setQuick({ ...quick, max: e.target.value })}
        />
        <button className={btnSoft} aria-label="Add player">
          <Plus size={16} />
        </button>
      </form>

      {!compact && players.length > 0 && (
        <>
          <div className="flex items-center justify-between border-t border-border px-6 py-3">
            <span className="text-sm text-muted-foreground">Auction order</span>
            {isLobby && (
              <button
                onClick={sortAZ}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet hover:text-violet-deep"
              >
                <ArrowDownAZ size={15} /> Sort A → Z
              </button>
            )}
          </div>
          <ul className="max-h-[560px] divide-y divide-border overflow-y-auto border-t border-border">
            {players.map((p, i) => (
              <li
                key={p.id}
                className="group flex items-center gap-4 px-6 py-3 hover:bg-lilac-soft"
              >
                <span className="w-8 font-mono text-xs text-silver-dim">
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
                <span className="whitespace-nowrap text-sm font-semibold text-silver">
                  {formatBDT(p.base_price)} <span className="text-silver-dim">→</span>{" "}
                  {formatBDT(p.max_price)}
                </span>
                <span className="flex gap-1">
                  <button
                    onClick={() => setEditing(p)}
                    className="rounded-lg p-1.5 text-muted-foreground hover:bg-lilac hover:text-violet"
                    aria-label={`Edit ${p.name}`}
                  >
                    <Pencil size={15} />
                  </button>
                  {isLobby && (
                    <button
                      onClick={() => del(p)}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/5 hover:text-destructive"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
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
