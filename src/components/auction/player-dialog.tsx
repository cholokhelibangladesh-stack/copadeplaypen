import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { INFINITY_PRICE, formatBDT, isUncapped } from "@/lib/format";
import { errMsg, type Player } from "@/lib/auction-types";
import { Field, btnGhost, btnPrimary, inputCls } from "./brand";

/**
 * Auctioneer-only editor for a player's name, base price, max price and
 * details. Works for any unsold player, including those waiting to be
 * re-auctioned, so they can return at a different price.
 */
export function PlayerDialog({
  player,
  open,
  onOpenChange,
}: {
  player: Player | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [name, setName] = useState("");
  const [base, setBase] = useState("0");
  const [max, setMax] = useState("");
  const [noCap, setNoCap] = useState(false);
  const [facts, setFacts] = useState<[string, string][]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!player) return;
    setName(player.name);
    setBase(String(player.base_price));
    setNoCap(isUncapped(player.max_price));
    setMax(isUncapped(player.max_price) ? "" : String(player.max_price));
    setFacts(Object.entries(player.details ?? {}));
  }, [player]);

  if (!player) return null;

  const save = async () => {
    const b = Number(base);
    const m = noCap ? INFINITY_PRICE : Number(max);
    if (!Number.isFinite(b) || b < 0) return toast.error("Base price must be a number");
    if (!Number.isFinite(m) || m < b)
      return toast.error("Max price must be at least the base price");
    const details = Object.fromEntries(
      facts.filter(([k, v]) => k.trim() && v.trim()).map(([k, v]) => [k.trim(), v.trim()]),
    );
    setSaving(true);
    const { error } = await supabase.rpc("update_player", {
      _player_id: player.id,
      _name: name,
      _base_price: b,
      _max_price: m,
      _details: details,
    });
    setSaving(false);
    if (error) return toast.error(errMsg(error));
    toast.success(`${name} updated`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-3xl border-border bg-white p-7 text-ink">
        <DialogHeader>
          <p className="label-caps">Edit player</p>
          <DialogTitle className="font-anton text-4xl uppercase tracking-tight text-ink">
            {player.name}
          </DialogTitle>
          {player.needs_reprice && (
            <p className="rounded-xl bg-amber/15 px-3 py-2 text-sm font-semibold text-amber">
              Reached his max price of {formatBDT(player.max_price)}. Set a higher max before he
              comes back.
            </p>
          )}
          {(player.reschedule_count > 0 || player.skip_count > 0) && (
            <p className="text-sm text-muted-foreground">
              Sent back {player.reschedule_count + player.skip_count}× — set the price for the next
              time on the block.
            </p>
          )}
        </DialogHeader>
        <div className="mt-2 space-y-4">
          <Field label="Name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Base price (k)">
              <input
                className={inputCls}
                type="number"
                min={0}
                value={base}
                onChange={(e) => setBase(e.target.value)}
              />
            </Field>
            <Field label="Max price (k)">
              <input
                className={inputCls}
                type="number"
                min={0}
                value={max}
                disabled={noCap}
                placeholder={noCap ? "No cap" : ""}
                onChange={(e) => setMax(e.target.value)}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={noCap}
              onChange={(e) => setNoCap(e.target.checked)}
              className="h-4 w-4 accent-[#6d4aff]"
            />
            No maximum price (never sent back for hitting the ceiling)
          </label>
          <div>
            <p className="label-caps">Details shown on screen</p>
            <div className="mt-2 space-y-2">
              {facts.map(([k, v], i) => (
                <div key={i} className="flex gap-2">
                  <input
                    className={`${inputCls} w-2/5`}
                    value={k}
                    placeholder="Label"
                    onChange={(e) =>
                      setFacts(facts.map((f, j) => (j === i ? [e.target.value, f[1]] : f)))
                    }
                  />
                  <input
                    className={inputCls}
                    value={v}
                    placeholder="Value"
                    onChange={(e) =>
                      setFacts(facts.map((f, j) => (j === i ? [f[0], e.target.value] : f)))
                    }
                  />
                  <button
                    type="button"
                    className="rounded-xl px-2 text-muted-foreground hover:text-destructive"
                    onClick={() => setFacts(facts.filter((_, j) => j !== i))}
                    aria-label="Remove detail"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className={btnGhost}
                onClick={() => setFacts([...facts, ["", ""]])}
              >
                <Plus size={14} /> Add detail
              </button>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button className={btnGhost} onClick={() => onOpenChange(false)}>
              Cancel
            </button>
            <button className={btnPrimary} onClick={save} disabled={saving}>
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
