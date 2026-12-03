import { useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { errMsg, type Auction, type Sponsor, type SponsorTier } from "@/lib/auction-types";
import { Field, SectionHead, btnGhost, btnPrimary, btnText, inputCls } from "./brand";

const TIERS: { id: SponsorTier; label: string }[] = [
  { id: "title", label: "Title" },
  { id: "gold", label: "Gold" },
  { id: "silver", label: "Silver" },
  { id: "partner", label: "Partner" },
];
const TIER_LABEL: Record<SponsorTier, string> = {
  title: "Title sponsor",
  gold: "Gold sponsor",
  silver: "Silver sponsor",
  partner: "Partner",
};
const MAX_BYTES = 3 * 1024 * 1024;

/** Auctioneer uploads logos before (or during) the auction. */
export function SponsorManager({
  auction,
  sponsors,
  n,
}: {
  auction: Auction;
  sponsors: Sponsor[];
  n?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [tier, setTier] = useState<SponsorTier>("partner");
  const [busy, setBusy] = useState(false);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml|gif)$/.test(f.type))
      return toast.error("Use a PNG, JPG, WEBP, SVG or GIF image");
    if (f.size > MAX_BYTES) return toast.error("Logo must be under 3 MB");
    setFile(f);
    setPreview(URL.createObjectURL(f));
    if (!name) setName(f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
  };

  const add = async () => {
    if (!file) return;
    setBusy(true);
    const ext = (file.name.split(".").pop() || "png").toLowerCase();
    const path = `${auction.id}/${crypto.randomUUID()}.${ext}`;
    const up = await supabase.storage
      .from("sponsor-logos")
      .upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) {
      setBusy(false);
      return toast.error(errMsg(up.error));
    }
    const { error } = await supabase.from("auction_sponsors").insert({
      auction_id: auction.id,
      name: name.trim(),
      tier,
      image_path: path,
      position: sponsors.length,
    });
    setBusy(false);
    if (error) {
      await supabase.storage.from("sponsor-logos").remove([path]);
      return toast.error(errMsg(error));
    }
    toast.success(`${name.trim() || "Logo"} added`);
    setFile(null);
    setPreview(null);
    setName("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const remove = async (s: Sponsor) => {
    const { error } = await supabase.from("auction_sponsors").delete().eq("id", s.id);
    if (error) return toast.error(errMsg(error));
    await supabase.storage.from("sponsor-logos").remove([s.image_path]);
  };

  return (
    <section>
      <SectionHead
        n={n}
        title="Sponsors"
        aside={<span className="text-sm text-muted-foreground">{sponsors.length} logos</span>}
      />
      <p className="max-w-md text-[15px] leading-relaxed text-muted-foreground">
        Logos appear along the bottom of the auction screen. The title sponsor also sits beside the
        player on the big screen.
      </p>

      <div className="mt-6 grid gap-6 sm:grid-cols-[160px_1fr]">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick(e.dataTransfer.files?.[0]);
          }}
          className="press flex aspect-square items-center justify-center rounded-2xl border-2 border-dashed border-[#d6ccff] bg-white text-center text-sm font-semibold text-violet hover:border-violet"
        >
          {preview ? (
            <img
              src={preview}
              alt="New logo preview"
              className="max-h-[70%] max-w-[80%] object-contain"
            />
          ) : (
            <span className="px-4">
              Choose logo
              <br />
              <span className="text-xs font-medium text-muted-foreground">
                PNG, SVG, JPG · 3 MB
              </span>
            </span>
          )}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
          className="hidden"
          onChange={(e) => pick(e.target.files?.[0])}
        />
        <div className="space-y-5">
          <Field label="Sponsor name">
            <input
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Acme Telecom"
            />
          </Field>
          <div>
            <span className="label-caps">Tier</span>
            <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Sponsor tier">
              {TIERS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={tier === t.id}
                  onClick={() => setTier(t.id)}
                  className={`press rounded-full px-4 py-2 text-sm font-semibold ${tier === t.id ? "bg-ink text-white" : "bg-lilac text-violet-deep hover:bg-[#ddd4ff]"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <button className={btnPrimary} disabled={!file || busy} onClick={add}>
            {busy ? "Uploading…" : "Add sponsor"}
          </button>
        </div>
      </div>

      {sponsors.length > 0 && (
        <ul className="mt-8 hairline-t">
          {sponsors.map((s, i) => (
            <li
              key={s.id}
              className="enter flex items-center gap-5 hairline-b py-4"
              style={{ ["--d" as string]: i }}
            >
              <span className="flex h-14 w-24 items-center justify-center">
                <img
                  src={s.url}
                  alt={s.name || "Sponsor logo"}
                  className="max-h-full max-w-full object-contain"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink">
                  {s.name || "Untitled sponsor"}
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                  {TIER_LABEL[s.tier]}
                </span>
              </span>
              <button className={btnText} onClick={() => remove(s)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Full-width band of logos, title sponsor first and largest. */
export function SponsorBand({
  sponsors,
  compact = false,
}: {
  sponsors: Sponsor[];
  compact?: boolean;
}) {
  if (!sponsors.length) return null;
  const order: SponsorTier[] = ["title", "gold", "silver", "partner"];
  const sorted = [...sponsors].sort(
    (a, b) => order.indexOf(a.tier) - order.indexOf(b.tier) || a.position - b.position,
  );
  const title = sorted.filter((s) => s.tier === "title");
  const rest = sorted.filter((s) => s.tier !== "title");
  return (
    <footer className={`hairline-t ${compact ? "py-6" : "py-10"}`}>
      <div className="flex flex-wrap items-center gap-x-14 gap-y-8">
        {title.length > 0 && (
          <div className="flex items-center gap-6">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              Presented by
            </span>
            {title.map((s) => (
              <img
                key={s.id}
                src={s.url}
                alt={s.name || "Title sponsor"}
                className={`${compact ? "h-10" : "h-14"} w-auto max-w-[220px] object-contain`}
              />
            ))}
          </div>
        )}
        {rest.length > 0 && (
          <div className="flex flex-1 flex-wrap items-center gap-x-10 gap-y-6">
            {rest.map((s) => (
              <img
                key={s.id}
                src={s.url}
                alt={s.name || "Sponsor"}
                title={s.name}
                className={`${s.tier === "gold" ? (compact ? "h-9" : "h-11") : compact ? "h-7" : "h-9"} w-auto max-w-[160px] object-contain opacity-80 transition-opacity duration-300 hover:opacity-100`}
              />
            ))}
          </div>
        )}
      </div>
    </footer>
  );
}

export function TitleSponsorMark({ sponsors }: { sponsors: Sponsor[] }) {
  const t = sponsors.find((s) => s.tier === "title");
  if (!t) return null;
  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/70">
        Presented by
      </span>
      <span className="flex h-10 items-center rounded-lg bg-white px-3">
        <img
          src={t.url}
          alt={t.name || "Title sponsor"}
          className="h-7 w-auto max-w-[140px] object-contain"
        />
      </span>
    </div>
  );
}

export function SponsorsEmptyHint({ onAdd }: { onAdd: () => void }) {
  return (
    <button className={btnGhost} onClick={onAdd}>
      Add sponsor logos
    </button>
  );
}
