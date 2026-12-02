export type AuctionStatus = "lobby" | "live" | "ended";

export type LastResult = {
  result: "sold" | "requeued" | "skipped";
  how?: "timer" | "auctioneer" | "ceiling" | "assigned";
  player_id: string;
  player_name: string;
  buyer?: string;
  amount?: number;
  at: string;
};

export type Auction = {
  id: string;
  name: string;
  host_id: string;
  status: AuctionStatus;
  current_player_id: string | null;
  join_code: string;
  paused: boolean;
  bid_increment: number;
  countdown_seconds: number;
  squad_size: number;
  default_purse: number;
  bid_cooldown_ms: number;
  marquee_price: number;
  rev: number;
  last_bid_at: string | null;
  lot_round: number;
  lot_deadline: string | null;
  lot_remaining_ms: number | null;
  current_bid: number | null;
  current_bidder: string | null;
  last_result: LastResult | null;
  created_at: string;
};

export type PlayerStatus = "pending" | "sold" | "withdrawn" | "rescheduled" | "skipped";

export type Player = {
  id: string;
  auction_id: string;
  name: string;
  base_price: number;
  max_price: number;
  position: number;
  status: PlayerStatus;
  sold_to: string | null;
  sold_price: number | null;
  reschedule_count: number;
  skip_count: number;
  appearances: number;
  needs_reprice: boolean;
  details: Record<string, string>;
};

export type Participant = {
  id: string;
  auction_id: string;
  user_id: string;
  approved: boolean;
  joined_at: string;
  wallet: number;
  display_name: string | null;
};

export type SponsorTier = "title" | "gold" | "silver" | "partner";

export type Sponsor = {
  id: string;
  auction_id: string;
  name: string;
  tier: SponsorTier;
  image_path: string;
  position: number;
  url: string;
};

export type Bid = {
  id: string;
  auction_id: string;
  player_id: string;
  user_id: string;
  amount: number;
  created_at: string;
  lot_round: number;
};

export type Team = {
  participant: Participant;
  name: string;
  roster: Player[];
  spent: number;
  purse: number;
  left: number;
};

export function buildTeams(
  participants: Participant[],
  players: Player[],
  names: Record<string, string>,
): Team[] {
  return participants
    .filter((p) => p.approved)
    .map((p) => {
      const roster = players
        .filter((pl) => pl.status === "sold" && pl.sold_to === p.user_id)
        .sort((a, b) => Number(b.sold_price ?? 0) - Number(a.sold_price ?? 0));
      const spent = roster.reduce((s, pl) => s + Number(pl.sold_price ?? 0), 0);
      const purse = Number(p.wallet ?? 0);
      return {
        participant: p,
        name: names[p.user_id] ?? "Captain",
        roster,
        spent,
        purse,
        left: purse - spent,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Opening bid is the base price; every later bid adds the increment, capped at the max price. */
export function nextBidAmount(auction: Auction, player: Player): number {
  const max = Number(player.max_price);
  const amount =
    auction.current_bid === null || auction.current_bid === undefined
      ? Number(player.base_price)
      : Number(auction.current_bid) + Number(auction.bid_increment);
  return Math.min(amount, max);
}

const PHOTO_KEYS = new Set([
  "photo",
  "photourl",
  "image",
  "imageurl",
  "picture",
  "pic",
  "avatar",
  "headshot",
]);
const isPhotoKey = (k: string) => PHOTO_KEYS.has(k.toLowerCase().replace(/[^a-z]/g, ""));

export function playerPhoto(p: Player): string | null {
  for (const [k, v] of Object.entries(p.details ?? {})) {
    if (isPhotoKey(k) && /^https?:\/\//i.test(v)) return v;
  }
  return null;
}

export function playerFacts(p: Player): [string, string][] {
  return Object.entries(p.details ?? {}).filter(([k]) => !isPhotoKey(k));
}

export function errMsg(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  return m.replace(/^.*?ERROR:\s*/i, "");
}
