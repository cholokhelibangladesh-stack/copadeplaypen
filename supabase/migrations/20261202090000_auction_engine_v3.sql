-- =====================================================================
-- Copa De Playpen Auction — Engine v3 (Season IV hardening)
--
-- Apply AFTER 20261128100000_auction_engine_v2.sql.
--
--   * Database-level money guard: a captain can never own more players
--     than the squad size or spend more than their purse, whatever path
--     the sale takes. Purses cannot be cut below what is committed.
--   * Auctioneer authority: reset the bidding on the current player,
--     hand a player to a captain directly, remove captains safely.
--   * Sync revision: every change in a room bumps auctions.rev, so each
--     screen can confirm with one tiny query that it is up to date.
--   * Sponsor logos uploaded by the auctioneer (table + storage bucket).
--   * Big-buy threshold for the celebration animation.
-- =====================================================================

-- ---------------- Settings ----------------
ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS marquee_price numeric NOT NULL DEFAULT 300,
  ADD COLUMN IF NOT EXISTS rev bigint NOT NULL DEFAULT 0;

DROP FUNCTION IF EXISTS public.update_auction_settings(uuid, numeric, int, int, numeric, int);
CREATE OR REPLACE FUNCTION public.update_auction_settings(
  _auction_id uuid, _bid_increment numeric, _countdown_seconds int,
  _squad_size int, _default_purse numeric, _bid_cooldown_ms int, _marquee_price numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _old_purse numeric; _status text;
BEGIN
  PERFORM public._require_host(_auction_id);
  SELECT default_purse, status INTO _old_purse, _status FROM auctions WHERE id = _auction_id FOR UPDATE;
  IF _status = 'live' AND _squad_size < (
       SELECT COALESCE(MAX(c), 0) FROM (
         SELECT COUNT(*) c FROM players WHERE auction_id = _auction_id AND status = 'sold' GROUP BY sold_to) t) THEN
    RAISE EXCEPTION 'A captain already has more players than that squad size';
  END IF;
  UPDATE auctions SET bid_increment = _bid_increment, countdown_seconds = _countdown_seconds,
    squad_size = _squad_size, default_purse = _default_purse, bid_cooldown_ms = _bid_cooldown_ms,
    marquee_price = _marquee_price
  WHERE id = _auction_id;
  -- Captains still on the old default follow the new default, unless that
  -- would put them below what they have already spent.
  UPDATE participants p SET wallet = _default_purse
    WHERE p.auction_id = _auction_id AND p.wallet = _old_purse
      AND public._team_spent(_auction_id, p.user_id) <= _default_purse;
END $$;
GRANT EXECUTE ON FUNCTION public.update_auction_settings(uuid, numeric, int, int, numeric, int, numeric) TO authenticated;

-- ---------------- Reveal pause before each player ----------------
-- Every new player is shown for 2 seconds before bidding opens, so every
-- captain has seen his name and details first. After a big-money sale the
-- pause is 5.6 seconds while the celebration plays on every screen.
CREATE OR REPLACE FUNCTION public._advance(_auction uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _next uuid; _cool int;
BEGIN
  SELECT bid_cooldown_ms INTO _cool FROM auctions WHERE id = _auction;
  SELECT id INTO _next FROM players
    WHERE auction_id = _auction AND status = 'pending'
    ORDER BY position ASC, lower(name) ASC
    LIMIT 1;
  IF _next IS NULL THEN
    UPDATE auctions SET status = 'ended', current_player_id = NULL,
      lot_deadline = NULL, lot_remaining_ms = NULL, current_bid = NULL, current_bidder = NULL, last_bid_at = NULL,
      paused = false, paused_at = NULL
    WHERE id = _auction;
  ELSE
    UPDATE players SET appearances = appearances + 1 WHERE id = _next;
    UPDATE auctions SET status = 'live', current_player_id = _next, lot_round = lot_round + 1,
      lot_deadline = NULL, lot_remaining_ms = NULL, current_bid = NULL, current_bidder = NULL,
      last_bid_at = now() + make_interval(secs => (2000 - _cool) / 1000.0),
      paused = false, paused_at = NULL, pause_offset_ms = 0
    WHERE id = _auction;
  END IF;
  RETURN _next;
END $$;

CREATE OR REPLACE FUNCTION public._sell(_auction uuid, _player uuid, _buyer uuid, _price numeric, _how text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _res jsonb; _name text; _base numeric; _marquee numeric; _cool int; _record boolean;
BEGIN
  SELECT marquee_price, bid_cooldown_ms INTO _marquee, _cool FROM auctions WHERE id = _auction;
  _record := _price > COALESCE((SELECT MAX(sold_price) FROM players
                                WHERE auction_id = _auction AND status = 'sold' AND id <> _player), 0);
  UPDATE players SET status = 'sold', sold_to = _buyer, sold_price = _price, needs_reprice = false
    WHERE id = _player RETURNING name, base_price INTO _name, _base;
  _res := jsonb_build_object('result', 'sold', 'how', _how, 'player_id', _player, 'player_name', _name,
    'buyer', _buyer, 'amount', _price, 'base', _base, 'big', _price >= _marquee, 'record', _record, 'at', now());
  UPDATE auctions SET last_result = _res WHERE id = _auction;
  PERFORM public._advance(_auction);
  IF _price >= _marquee THEN
    UPDATE auctions SET last_bid_at = now() + make_interval(secs => (5600 - _cool) / 1000.0)
      WHERE id = _auction AND status = 'live';
  END IF;
  RETURN _res;
END $$;
REVOKE ALL ON FUNCTION public._advance(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._sell(uuid, uuid, uuid, numeric, text) FROM PUBLIC, anon, authenticated;

-- ---------------- Money & squad guard (last line of defence) ----------------
CREATE OR REPLACE FUNCTION public.players_guard_sale()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _wallet numeric; _spent numeric; _size int; _squad int;
BEGIN
  IF NEW.status <> 'sold' THEN
    IF NEW.status = 'pending' THEN NEW.sold_to := NULL; NEW.sold_price := NULL; END IF;
    RETURN NEW;
  END IF;
  IF NEW.sold_to IS NULL OR NEW.sold_price IS NULL OR NEW.sold_price < 0 THEN
    RAISE EXCEPTION 'A sold player needs a buyer and a price';
  END IF;
  SELECT wallet INTO _wallet FROM participants
    WHERE auction_id = NEW.auction_id AND user_id = NEW.sold_to AND approved;
  IF _wallet IS NULL THEN RAISE EXCEPTION 'Buyer is not an approved captain'; END IF;
  SELECT squad_size INTO _squad FROM auctions WHERE id = NEW.auction_id;
  SELECT COALESCE(SUM(sold_price), 0), COUNT(*) INTO _spent, _size FROM players
    WHERE auction_id = NEW.auction_id AND sold_to = NEW.sold_to AND status = 'sold' AND id <> NEW.id;
  IF _spent + NEW.sold_price > _wallet THEN
    RAISE EXCEPTION 'This sale would take the captain past their purse';
  END IF;
  IF _size + 1 > _squad THEN RAISE EXCEPTION 'This captain''s squad is full'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_players_guard_sale ON public.players;
CREATE TRIGGER trg_players_guard_sale BEFORE INSERT OR UPDATE ON public.players
FOR EACH ROW EXECUTE FUNCTION public.players_guard_sale();

CREATE OR REPLACE FUNCTION public.set_captain_purse(_participant_id uuid, _wallet numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _auction uuid; _uid uuid; _need numeric; a record;
BEGIN
  SELECT auction_id, user_id INTO _auction, _uid FROM participants WHERE id = _participant_id;
  IF _auction IS NULL THEN RAISE EXCEPTION 'Captain not found'; END IF;
  PERFORM public._require_host(_auction);
  SELECT * INTO a FROM auctions WHERE id = _auction FOR UPDATE;
  _need := public._team_spent(_auction, _uid);
  IF a.current_bidder = _uid AND a.current_bid IS NOT NULL THEN _need := _need + a.current_bid; END IF;
  IF _wallet < _need THEN
    RAISE EXCEPTION 'Purse cannot be lower than % (already committed)', _need;
  END IF;
  UPDATE participants SET wallet = _wallet WHERE id = _participant_id;
END $$;

-- A captain who owns players cannot be removed (release them first).
CREATE OR REPLACE FUNCTION public.participants_guard_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM players WHERE auction_id = OLD.auction_id AND sold_to = OLD.user_id AND status = 'sold') THEN
    RAISE EXCEPTION 'Release this captain''s players before removing them';
  END IF;
  IF EXISTS (SELECT 1 FROM auctions WHERE id = OLD.auction_id AND current_bidder = OLD.user_id) THEN
    RAISE EXCEPTION 'This captain is leading the current bid. Reset the bidding first';
  END IF;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS trg_participants_guard_delete ON public.participants;
CREATE TRIGGER trg_participants_guard_delete BEFORE DELETE ON public.participants
FOR EACH ROW EXECUTE FUNCTION public.participants_guard_delete();

-- ---------------- Auctioneer authority ----------------
-- Wipe the bidding on the player on the block and start him again.
CREATE OR REPLACE FUNCTION public.reset_lot(_auction_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a record;
BEGIN
  PERFORM public._require_host(_auction_id);
  SELECT * INTO a FROM auctions WHERE id = _auction_id FOR UPDATE;
  IF a.status <> 'live' OR a.current_player_id IS NULL THEN RAISE EXCEPTION 'Nothing on the block'; END IF;
  DELETE FROM bids WHERE player_id = a.current_player_id;
  UPDATE auctions SET current_bid = NULL, current_bidder = NULL, lot_deadline = NULL,
    lot_remaining_ms = NULL, last_bid_at = NULL, lot_round = lot_round + 1
  WHERE id = _auction_id;
END $$;

-- Hand an unsold player straight to a captain at a set price (e.g. nobody
-- bid on him). Purse and squad limits still apply.
CREATE OR REPLACE FUNCTION public.assign_player(_player_id uuid, _captain uuid, _price numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p record; a record; _res jsonb;
BEGIN
  SELECT * INTO p FROM players WHERE id = _player_id;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Player not found'; END IF;
  PERFORM public._require_host(p.auction_id);
  SELECT * INTO a FROM auctions WHERE id = p.auction_id FOR UPDATE;
  IF a.status = 'lobby' THEN RAISE EXCEPTION 'Start the auction first'; END IF;
  IF p.status <> 'pending' THEN RAISE EXCEPTION 'Only unsold players can be assigned'; END IF;
  IF _price IS NULL OR _price < 0 THEN RAISE EXCEPTION 'Enter a price'; END IF;
  DELETE FROM bids WHERE player_id = _player_id;
  IF a.current_player_id = _player_id THEN
    RETURN public._sell(p.auction_id, _player_id, _captain, _price, 'assigned');
  END IF;
  UPDATE players SET status = 'sold', sold_to = _captain, sold_price = _price, needs_reprice = false
    WHERE id = _player_id;
  _res := jsonb_build_object('result', 'sold', 'how', 'assigned', 'player_id', _player_id, 'player_name', p.name,
    'buyer', _captain, 'amount', _price, 'at', now());
  UPDATE auctions SET last_result = _res WHERE id = p.auction_id;
  IF a.status = 'ended' THEN PERFORM public._advance(p.auction_id); END IF;
  IF NOT EXISTS (SELECT 1 FROM players WHERE auction_id = p.auction_id AND status = 'pending') THEN
    PERFORM public._advance(p.auction_id);
  END IF;
  RETURN _res;
END $$;

-- Sorting now takes the room lock like every other change.
CREATE OR REPLACE FUNCTION public.sort_players_alphabetically(_auction_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._require_host(_auction_id);
  PERFORM 1 FROM auctions WHERE id = _auction_id FOR UPDATE;
  UPDATE players p SET position = s.rn - 1
  FROM (SELECT id, row_number() OVER (ORDER BY lower(name), name) AS rn
        FROM players WHERE auction_id = _auction_id AND status = 'pending') s
  WHERE p.id = s.id;
END $$;

GRANT EXECUTE ON FUNCTION public.reset_lot(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assign_player(uuid, uuid, numeric) TO authenticated;
REVOKE ALL ON FUNCTION public.players_guard_sale() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.participants_guard_delete() FROM PUBLIC, anon, authenticated;

-- ---------------- Sync revision ----------------
CREATE OR REPLACE FUNCTION public.auctions_bump_rev()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.rev := OLD.rev + 1; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS trg_auctions_bump_rev ON public.auctions;
CREATE TRIGGER trg_auctions_bump_rev BEFORE UPDATE ON public.auctions
FOR EACH ROW EXECUTE FUNCTION public.auctions_bump_rev();

CREATE OR REPLACE FUNCTION public.touch_auction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE auctions SET rev = rev WHERE id = COALESCE(NEW.auction_id, OLD.auction_id);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.touch_auction() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_players_touch ON public.players;
CREATE TRIGGER trg_players_touch AFTER INSERT OR UPDATE OR DELETE ON public.players
FOR EACH ROW EXECUTE FUNCTION public.touch_auction();
DROP TRIGGER IF EXISTS trg_participants_touch ON public.participants;
CREATE TRIGGER trg_participants_touch AFTER INSERT OR UPDATE OR DELETE ON public.participants
FOR EACH ROW EXECUTE FUNCTION public.touch_auction();

-- ---------------- Sponsors ----------------
CREATE TABLE IF NOT EXISTS public.auction_sponsors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id uuid NOT NULL REFERENCES public.auctions(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '',
  tier text NOT NULL DEFAULT 'partner' CHECK (tier IN ('title','gold','silver','partner')),
  image_path text NOT NULL,
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS auction_sponsors_auction_idx ON public.auction_sponsors(auction_id, position);
ALTER TABLE public.auction_sponsors ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sponsors_select_involved" ON public.auction_sponsors;
CREATE POLICY "sponsors_select_involved" ON public.auction_sponsors FOR SELECT TO authenticated
  USING (public.is_host(auction_id) OR public.is_any_participant(auction_id));
DROP POLICY IF EXISTS "sponsors_host_insert" ON public.auction_sponsors;
CREATE POLICY "sponsors_host_insert" ON public.auction_sponsors FOR INSERT TO authenticated
  WITH CHECK (public.is_host(auction_id));
DROP POLICY IF EXISTS "sponsors_host_update" ON public.auction_sponsors;
CREATE POLICY "sponsors_host_update" ON public.auction_sponsors FOR UPDATE TO authenticated
  USING (public.is_host(auction_id)) WITH CHECK (public.is_host(auction_id));
DROP POLICY IF EXISTS "sponsors_host_delete" ON public.auction_sponsors;
CREATE POLICY "sponsors_host_delete" ON public.auction_sponsors FOR DELETE TO authenticated
  USING (public.is_host(auction_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auction_sponsors TO authenticated;
ALTER TABLE public.auction_sponsors REPLICA IDENTITY FULL;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.auction_sponsors;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

DROP TRIGGER IF EXISTS trg_sponsors_touch ON public.auction_sponsors;
CREATE TRIGGER trg_sponsors_touch AFTER INSERT OR UPDATE OR DELETE ON public.auction_sponsors
FOR EACH ROW EXECUTE FUNCTION public.touch_auction();

-- Public bucket for logos: anyone can view, only the auction's host can
-- write, under a folder named after the auction id.
DO $$ BEGIN
  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES ('sponsor-logos', 'sponsor-logos', true, 3145728,
          ARRAY['image/png','image/jpeg','image/webp','image/svg+xml','image/gif'])
  ON CONFLICT (id) DO UPDATE SET public = true;
END $$;

DROP POLICY IF EXISTS "sponsor_logos_read" ON storage.objects;
CREATE POLICY "sponsor_logos_read" ON storage.objects FOR SELECT
  USING (bucket_id = 'sponsor-logos');
DROP POLICY IF EXISTS "sponsor_logos_host_insert" ON storage.objects;
CREATE POLICY "sponsor_logos_host_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'sponsor-logos' AND public.is_host(((storage.foldername(name))[1])::uuid));
DROP POLICY IF EXISTS "sponsor_logos_host_update" ON storage.objects;
CREATE POLICY "sponsor_logos_host_update" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'sponsor-logos' AND public.is_host(((storage.foldername(name))[1])::uuid));
DROP POLICY IF EXISTS "sponsor_logos_host_delete" ON storage.objects;
CREATE POLICY "sponsor_logos_host_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'sponsor-logos' AND public.is_host(((storage.foldername(name))[1])::uuid));

NOTIFY pgrst, 'reload schema';
