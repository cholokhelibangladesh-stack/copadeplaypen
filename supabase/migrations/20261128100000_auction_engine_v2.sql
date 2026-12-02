-- =====================================================================
-- Copa De Playpen Auction — Engine v2 (Season IV)
--
-- Why: v1 let each browser decide who won a player, using whatever bid
-- list it had cached. With many captains bidding at once those caches
-- disagreed, so players were sold to the wrong team, ceiling players
-- looped, skips vanished players and the room froze from re-fetch storms.
--
-- v2 makes the database the single referee:
--   * every action locks the auction row, so bids are strictly ordered
--   * the current price, leader and countdown deadline live on the
--     auction row (one source of truth for every screen)
--   * bids after the deadline are rejected; any client may call
--     finalize_lot() once the clock hits zero and only the first call
--     sells the player — the rest are harmless no-ops
--   * reaching the max price always sends the player to the back of the
--     queue; the auctioneer sets a higher max before he returns
--   * a short cool-down after each bid stops simultaneous taps from
--     racing the price to the ceiling in a single instant
--   * skip sends a player to the back of the queue instead of
--     deleting them; the auction ends only when every player is sold
-- =====================================================================

-- v1 functions replaced below (return types / arguments change).
DROP FUNCTION IF EXISTS public.reschedule_player(uuid);
DROP FUNCTION IF EXISTS public.place_bid(uuid, uuid);
DROP FUNCTION IF EXISTS public.release_player(uuid);

-- ---------- Auction settings & live lot state ----------
ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS bid_increment numeric NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS countdown_seconds int NOT NULL DEFAULT 8,
  ADD COLUMN IF NOT EXISTS squad_size int NOT NULL DEFAULT 9,
  ADD COLUMN IF NOT EXISTS default_purse numeric NOT NULL DEFAULT 1100,
  ADD COLUMN IF NOT EXISTS bid_cooldown_ms int NOT NULL DEFAULT 1500,
  ADD COLUMN IF NOT EXISTS last_bid_at timestamptz,
  ADD COLUMN IF NOT EXISTS lot_round int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lot_deadline timestamptz,
  ADD COLUMN IF NOT EXISTS lot_remaining_ms int,
  ADD COLUMN IF NOT EXISTS current_bid numeric,
  ADD COLUMN IF NOT EXISTS current_bidder uuid,
  ADD COLUMN IF NOT EXISTS last_result jsonb;

ALTER TABLE public.auctions DROP CONSTRAINT IF EXISTS auctions_settings_check;
ALTER TABLE public.auctions ADD CONSTRAINT auctions_settings_check CHECK (
  bid_increment > 0 AND countdown_seconds BETWEEN 3 AND 120 AND squad_size BETWEEN 1 AND 50
  AND default_purse >= 0 AND bid_cooldown_ms BETWEEN 0 AND 10000
);

-- ---------- Players: free-form details from CSV + appearance counters ----------
ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS skip_count int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS appearances int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS needs_reprice boolean NOT NULL DEFAULT false;

ALTER TABLE public.players DROP CONSTRAINT IF EXISTS players_status_check;
ALTER TABLE public.players ADD CONSTRAINT players_status_check
  CHECK (status IN ('pending','sold','rescheduled','skipped','withdrawn'));

-- v1 'skipped' players were dropped from the queue for good; bring them back.
UPDATE public.players SET status = 'pending' WHERE status IN ('skipped','rescheduled');

-- ---------- Participants: per-auction team name ----------
ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS display_name text;

-- ---------- Bids: tag with the lot they belong to ----------
ALTER TABLE public.bids
  ADD COLUMN IF NOT EXISTS lot_round int NOT NULL DEFAULT 0;

-- Bids may only be written by place_bid() from now on.
DROP POLICY IF EXISTS "bids_insert_approved" ON public.bids;
REVOKE INSERT ON public.bids FROM authenticated;

CREATE INDEX IF NOT EXISTS bids_auction_lot_idx ON public.bids(auction_id, lot_round, amount DESC);

-- Purse is set by the auctioneer, never by the captain joining.
CREATE OR REPLACE FUNCTION public.participants_set_purse()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT default_purse INTO NEW.wallet FROM auctions WHERE id = NEW.auction_id;
  IF NEW.wallet IS NULL THEN NEW.wallet := 1100; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_participants_set_purse ON public.participants;
CREATE TRIGGER trg_participants_set_purse BEFORE INSERT ON public.participants
FOR EACH ROW EXECUTE FUNCTION public.participants_set_purse();

-- Only the host may change approval / purse; a captain may only edit their name.
CREATE POLICY "participants_self_update_name" ON public.participants FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE OR REPLACE FUNCTION public.participants_guard_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auctions WHERE id = NEW.auction_id AND host_id = auth.uid()) THEN
    NEW.approved := OLD.approved;
    NEW.wallet := OLD.wallet;
    NEW.user_id := OLD.user_id;
    NEW.auction_id := OLD.auction_id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_participants_guard_update ON public.participants;
CREATE TRIGGER trg_participants_guard_update BEFORE UPDATE ON public.participants
FOR EACH ROW EXECUTE FUNCTION public.participants_guard_update();

-- Allow everyone in the room to see the other captains (names, squads).
DROP POLICY IF EXISTS "participants_select_involved" ON public.participants;
CREATE POLICY "participants_select_involved" ON public.participants FOR SELECT TO authenticated
  USING (public.is_host(auction_id) OR public.is_any_participant(auction_id));

-- =====================================================================
-- Internal helpers (not callable by clients)
-- =====================================================================

-- Money a captain has committed to sold players.
CREATE OR REPLACE FUNCTION public._team_spent(_auction uuid, _uid uuid)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(SUM(sold_price), 0) FROM players
  WHERE auction_id = _auction AND sold_to = _uid AND status = 'sold';
$$;

CREATE OR REPLACE FUNCTION public._team_size(_auction uuid, _uid uuid)
RETURNS int LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COUNT(*)::int FROM players
  WHERE auction_id = _auction AND sold_to = _uid AND status = 'sold';
$$;

-- Put the next pending player on the block (or end the auction).
-- Caller must already hold the auction row lock.
CREATE OR REPLACE FUNCTION public._advance(_auction uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _next uuid;
BEGIN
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
      lot_deadline = NULL, lot_remaining_ms = NULL, current_bid = NULL, current_bidder = NULL, last_bid_at = NULL,
      paused = false, paused_at = NULL, pause_offset_ms = 0
    WHERE id = _auction;
  END IF;
  RETURN _next;
END $$;

-- Send a player to the back of the queue, clearing their bids.
CREATE OR REPLACE FUNCTION public._to_back(_player uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _auction uuid; _maxpos int;
BEGIN
  SELECT auction_id INTO _auction FROM players WHERE id = _player;
  SELECT COALESCE(MAX(position), 0) INTO _maxpos FROM players WHERE auction_id = _auction;
  UPDATE players SET position = _maxpos + 1, status = 'pending', sold_to = NULL, sold_price = NULL
    WHERE id = _player;
  DELETE FROM bids WHERE player_id = _player;
END $$;

CREATE OR REPLACE FUNCTION public._sell(_auction uuid, _player uuid, _buyer uuid, _price numeric, _how text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _res jsonb; _name text;
BEGIN
  UPDATE players SET status = 'sold', sold_to = _buyer, sold_price = _price
    WHERE id = _player RETURNING name INTO _name;
  _res := jsonb_build_object('result', 'sold', 'how', _how, 'player_id', _player, 'player_name', _name,
    'buyer', _buyer, 'amount', _price, 'at', now());
  UPDATE auctions SET last_result = _res WHERE id = _auction;
  PERFORM public._advance(_auction);
  RETURN _res;
END $$;

REVOKE ALL ON FUNCTION public._team_spent(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._team_size(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._advance(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._to_back(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._sell(uuid, uuid, uuid, numeric, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.participants_set_purse() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.participants_guard_update() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._require_host(_auction uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM auctions WHERE id = _auction AND host_id = auth.uid()) THEN
    RAISE EXCEPTION 'Only the auctioneer can do that';
  END IF;
END $$;
REVOKE ALL ON FUNCTION public._require_host(uuid) FROM PUBLIC, anon, authenticated;

-- =====================================================================
-- Public RPCs
-- =====================================================================

-- Replace or append the player list (CSV import). Rows are sorted A→Z.
-- _rows: [{ "name": text, "base_price": num, "max_price": num, "details": {..} }]
CREATE OR REPLACE FUNCTION public.import_players(_auction_id uuid, _rows jsonb, _replace boolean DEFAULT true)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _status text; _start int; _n int;
BEGIN
  PERFORM public._require_host(_auction_id);
  SELECT status INTO _status FROM auctions WHERE id = _auction_id FOR UPDATE;
  IF _replace AND _status <> 'lobby' THEN
    RAISE EXCEPTION 'The player list can only be replaced before the auction starts. Use "append" instead.';
  END IF;
  IF jsonb_typeof(_rows) <> 'array' OR jsonb_array_length(_rows) = 0 THEN
    RAISE EXCEPTION 'No players found in the file';
  END IF;

  IF _replace THEN
    DELETE FROM players WHERE auction_id = _auction_id;
    _start := 0;
  ELSE
    SELECT COALESCE(MAX(position), -1) + 1 INTO _start FROM players WHERE auction_id = _auction_id;
  END IF;

  INSERT INTO players (auction_id, name, base_price, max_price, position, details)
  SELECT _auction_id,
         trim(r->>'name'),
         (r->>'base_price')::numeric,
         (r->>'max_price')::numeric,
         _start + (row_number() OVER (ORDER BY lower(trim(r->>'name')), trim(r->>'name')))::int - 1,
         COALESCE(r->'details', '{}'::jsonb)
  FROM jsonb_array_elements(_rows) r
  WHERE COALESCE(trim(r->>'name'), '') <> '';
  GET DIAGNOSTICS _n = ROW_COUNT;

  -- Appending to a finished auction re-opens it.
  IF NOT _replace AND _status = 'ended' THEN
    PERFORM public._advance(_auction_id);
  END IF;
  RETURN _n;
END $$;

-- Re-sort the waiting queue alphabetically (lobby only).
CREATE OR REPLACE FUNCTION public.sort_players_alphabetically(_auction_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public._require_host(_auction_id);
  UPDATE players p SET position = s.rn - 1
  FROM (SELECT id, row_number() OVER (ORDER BY lower(name), name) AS rn
        FROM players WHERE auction_id = _auction_id) s
  WHERE p.id = s.id;
END $$;

CREATE OR REPLACE FUNCTION public.update_auction_settings(
  _auction_id uuid, _bid_increment numeric, _countdown_seconds int,
  _squad_size int, _default_purse numeric, _bid_cooldown_ms int)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _old_purse numeric;
BEGIN
  PERFORM public._require_host(_auction_id);
  SELECT default_purse INTO _old_purse FROM auctions WHERE id = _auction_id FOR UPDATE;
  UPDATE auctions SET bid_increment = _bid_increment, countdown_seconds = _countdown_seconds,
    squad_size = _squad_size, default_purse = _default_purse, bid_cooldown_ms = _bid_cooldown_ms
  WHERE id = _auction_id;
  -- Captains still on the old default follow the new default purse.
  UPDATE participants SET wallet = _default_purse
    WHERE auction_id = _auction_id AND wallet = _old_purse;
END $$;

CREATE OR REPLACE FUNCTION public.set_captain_purse(_participant_id uuid, _wallet numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _auction uuid; _uid uuid;
BEGIN
  SELECT auction_id, user_id INTO _auction, _uid FROM participants WHERE id = _participant_id;
  PERFORM public._require_host(_auction);
  IF _wallet < public._team_spent(_auction, _uid) THEN
    RAISE EXCEPTION 'Purse cannot be lower than what this captain has already spent';
  END IF;
  UPDATE participants SET wallet = _wallet WHERE id = _participant_id;
END $$;

-- Auctioneer edits a player's name / prices / details. Works any time for
-- players waiting in the queue, so a re-auctioned player can come back at
-- a new base or ceiling. The player on the block can only be edited before
-- the first bid lands.
CREATE OR REPLACE FUNCTION public.update_player(
  _player_id uuid, _name text, _base_price numeric, _max_price numeric, _details jsonb DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _auction uuid; _status text; _cur uuid; _bid numeric;
BEGIN
  SELECT auction_id, status INTO _auction, _status FROM players WHERE id = _player_id;
  IF _auction IS NULL THEN RAISE EXCEPTION 'Player not found'; END IF;
  PERFORM public._require_host(_auction);
  SELECT current_player_id, current_bid INTO _cur, _bid FROM auctions WHERE id = _auction FOR UPDATE;
  IF _status <> 'pending' THEN RAISE EXCEPTION 'Only unsold players can be edited'; END IF;
  IF _cur = _player_id AND _bid IS NOT NULL THEN
    RAISE EXCEPTION 'Bidding has started on this player. Skip them first, then edit.';
  END IF;
  IF _base_price < 0 OR _max_price < _base_price THEN
    RAISE EXCEPTION 'Max price must be at least the base price';
  END IF;
  UPDATE players SET name = COALESCE(NULLIF(trim(_name), ''), name),
    base_price = _base_price, max_price = _max_price,
    details = COALESCE(_details, details),
    needs_reprice = false
  WHERE id = _player_id;
END $$;

CREATE OR REPLACE FUNCTION public.delete_player(_player_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _auction uuid; _status text;
BEGIN
  SELECT auction_id INTO _auction FROM players WHERE id = _player_id;
  IF _auction IS NULL THEN RETURN; END IF;
  PERFORM public._require_host(_auction);
  SELECT status INTO _status FROM auctions WHERE id = _auction FOR UPDATE;
  IF _status <> 'lobby' THEN RAISE EXCEPTION 'Players can only be deleted before the auction starts'; END IF;
  DELETE FROM players WHERE id = _player_id;
END $$;

CREATE OR REPLACE FUNCTION public.start_auction(_auction_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _status text;
BEGIN
  PERFORM public._require_host(_auction_id);
  SELECT status INTO _status FROM auctions WHERE id = _auction_id FOR UPDATE;
  IF _status <> 'lobby' THEN RAISE EXCEPTION 'Auction already started'; END IF;
  IF NOT EXISTS (SELECT 1 FROM players WHERE auction_id = _auction_id AND status = 'pending') THEN
    RAISE EXCEPTION 'Upload players first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM participants WHERE auction_id = _auction_id AND approved) THEN
    RAISE EXCEPTION 'Approve at least one captain';
  END IF;
  PERFORM public._advance(_auction_id);
END $$;

-- Captain bids. _expected is the price shown on their button: if someone
-- else got in first the bid is refused instead of silently costing more.
CREATE OR REPLACE FUNCTION public.place_bid(_auction_id uuid, _player_id uuid, _expected numeric DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  a record;
  p record;
  _wallet numeric;
  _amount numeric;
  _ceiling boolean;
  _res jsonb;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO a FROM auctions WHERE id = _auction_id FOR UPDATE;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Auction not found'; END IF;
  IF a.status <> 'live' THEN RAISE EXCEPTION 'Auction is not live'; END IF;
  IF a.paused THEN RAISE EXCEPTION 'Auction is paused'; END IF;
  IF a.current_player_id IS DISTINCT FROM _player_id THEN RAISE EXCEPTION 'That player is no longer on the block'; END IF;
  IF a.lot_deadline IS NOT NULL AND now() > a.lot_deadline THEN RAISE EXCEPTION 'Too late — bidding has closed'; END IF;
  IF a.last_bid_at IS NOT NULL AND now() < a.last_bid_at + make_interval(secs => a.bid_cooldown_ms / 1000.0) THEN
    RAISE EXCEPTION 'Hold on — the next bid opens in a moment';
  END IF;

  SELECT wallet INTO _wallet FROM participants WHERE auction_id = _auction_id AND user_id = _uid AND approved;
  IF _wallet IS NULL THEN RAISE EXCEPTION 'You are not an approved captain'; END IF;
  IF a.current_bidder = _uid THEN RAISE EXCEPTION 'You already hold the highest bid'; END IF;

  SELECT * INTO p FROM players WHERE id = _player_id;

  IF a.current_bid IS NULL THEN
    _amount := p.base_price;            -- opening bid = base price
  ELSE
    _amount := a.current_bid + a.bid_increment;
  END IF;
  IF _amount > p.max_price THEN _amount := p.max_price; END IF;
  IF a.current_bid IS NOT NULL AND _amount <= a.current_bid THEN
    RAISE EXCEPTION 'Ceiling already reached';
  END IF;

  IF _expected IS NOT NULL AND _expected <> _amount THEN
    RAISE EXCEPTION 'Price moved to %. Tap again to bid.', _amount;
  END IF;
  IF public._team_size(_auction_id, _uid) >= a.squad_size THEN RAISE EXCEPTION 'Your squad is full'; END IF;
  IF _amount > _wallet - public._team_spent(_auction_id, _uid) THEN RAISE EXCEPTION 'Not enough purse left'; END IF;

  INSERT INTO bids (auction_id, player_id, user_id, amount, lot_round)
    VALUES (_auction_id, _player_id, _uid, _amount, a.lot_round);

  _ceiling := _amount >= p.max_price AND p.max_price < 1000000;

  IF NOT _ceiling THEN
    UPDATE auctions SET current_bid = _amount, current_bidder = _uid, last_bid_at = now(),
      lot_deadline = now() + make_interval(secs => a.countdown_seconds + a.bid_cooldown_ms / 1000.0)
    WHERE id = _auction_id;
    RETURN jsonb_build_object('result', 'bid', 'amount', _amount);
  END IF;

  -- Max price reached: always back to the end of the queue for a re-auction.
  -- The auctioneer is prompted to set a higher max price before he returns.
  UPDATE players SET reschedule_count = reschedule_count + 1, needs_reprice = true WHERE id = _player_id;
  PERFORM public._to_back(_player_id);
  _res := jsonb_build_object('result', 'requeued', 'player_id', _player_id, 'player_name', p.name,
    'amount', _amount, 'buyer', _uid, 'at', now());
  UPDATE auctions SET last_result = _res WHERE id = _auction_id;
  PERFORM public._advance(_auction_id);
  RETURN _res;
END $$;

-- Called by any screen when the countdown reaches zero. Only the first call
-- after the deadline sells; every other call is a no-op.
CREATE OR REPLACE FUNCTION public.finalize_lot(_auction_id uuid, _lot_round int DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO a FROM auctions WHERE id = _auction_id FOR UPDATE;
  IF a.id IS NULL OR a.status <> 'live' OR a.paused THEN RETURN jsonb_build_object('result', 'noop'); END IF;
  IF _lot_round IS NOT NULL AND _lot_round <> a.lot_round THEN RETURN jsonb_build_object('result', 'noop'); END IF;
  IF a.host_id <> auth.uid() AND NOT public.is_participant(_auction_id) THEN
    RETURN jsonb_build_object('result', 'noop');
  END IF;
  IF a.lot_deadline IS NULL OR now() < a.lot_deadline OR a.current_bidder IS NULL THEN
    RETURN jsonb_build_object('result', 'noop');
  END IF;
  RETURN public._sell(_auction_id, a.current_player_id, a.current_bidder, a.current_bid, 'timer');
END $$;

-- Auctioneer: hammer down now to the current leader.
CREATE OR REPLACE FUNCTION public.sell_now(_auction_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a record;
BEGIN
  PERFORM public._require_host(_auction_id);
  SELECT * INTO a FROM auctions WHERE id = _auction_id FOR UPDATE;
  IF a.status <> 'live' OR a.current_player_id IS NULL THEN RAISE EXCEPTION 'Nothing on the block'; END IF;
  IF a.current_bidder IS NULL THEN RAISE EXCEPTION 'No bids yet'; END IF;
  RETURN public._sell(_auction_id, a.current_player_id, a.current_bidder, a.current_bid, 'auctioneer');
END $$;

-- Auctioneer: skip — player goes to the back of the queue (never lost).
CREATE OR REPLACE FUNCTION public.skip_player(_auction_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a record; _res jsonb; _name text;
BEGIN
  PERFORM public._require_host(_auction_id);
  SELECT * INTO a FROM auctions WHERE id = _auction_id FOR UPDATE;
  IF a.status <> 'live' OR a.current_player_id IS NULL THEN RAISE EXCEPTION 'Nothing on the block'; END IF;
  UPDATE players SET skip_count = skip_count + 1 WHERE id = a.current_player_id RETURNING name INTO _name;
  PERFORM public._to_back(a.current_player_id);
  _res := jsonb_build_object('result', 'skipped', 'player_id', a.current_player_id, 'player_name', _name, 'at', now());
  UPDATE auctions SET last_result = _res WHERE id = _auction_id;
  PERFORM public._advance(_auction_id);
  RETURN _res;
END $$;

-- Auctioneer: take a player out of the auction completely (e.g. injured).
CREATE OR REPLACE FUNCTION public.withdraw_player(_player_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _auction uuid; a record;
BEGIN
  SELECT auction_id INTO _auction FROM players WHERE id = _player_id;
  PERFORM public._require_host(_auction);
  SELECT * INTO a FROM auctions WHERE id = _auction FOR UPDATE;
  UPDATE players SET status = 'withdrawn' WHERE id = _player_id AND status = 'pending';
  DELETE FROM bids WHERE player_id = _player_id;
  IF a.status = 'live' AND a.current_player_id = _player_id THEN
    PERFORM public._advance(_auction);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.restore_player(_player_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _auction uuid; _status text;
BEGIN
  SELECT auction_id INTO _auction FROM players WHERE id = _player_id;
  PERFORM public._require_host(_auction);
  SELECT status INTO _status FROM auctions WHERE id = _auction FOR UPDATE;
  PERFORM public._to_back(_player_id);
  IF _status = 'ended' THEN PERFORM public._advance(_auction); END IF;
END $$;

-- Captain (or auctioneer) releases a bought player: full refund, player
-- goes to the back of the queue. Re-opens the auction if it had ended.
CREATE OR REPLACE FUNCTION public.release_player(_player_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); p record; a record;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT * INTO p FROM players WHERE id = _player_id;
  IF p.id IS NULL OR p.status <> 'sold' THEN RAISE EXCEPTION 'That player is not on a team'; END IF;
  SELECT * INTO a FROM auctions WHERE id = p.auction_id FOR UPDATE;
  IF p.sold_to <> _uid AND a.host_id <> _uid THEN RAISE EXCEPTION 'You do not own that player'; END IF;
  PERFORM public._to_back(_player_id);
  IF a.status = 'ended' THEN PERFORM public._advance(a.id); END IF;
  RETURN jsonb_build_object('result', 'released', 'refund', p.sold_price, 'captain', p.sold_to);
END $$;

-- Pause freezes the clock; resume gives back the time that was left
-- (at least 3 seconds so nobody is caught out).
CREATE OR REPLACE FUNCTION public.toggle_pause(_auction_id uuid, _pause boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a record;
BEGIN
  PERFORM public._require_host(_auction_id);
  SELECT * INTO a FROM auctions WHERE id = _auction_id FOR UPDATE;
  IF _pause AND NOT a.paused THEN
    UPDATE auctions SET paused = true, paused_at = now(),
      lot_remaining_ms = CASE WHEN a.lot_deadline IS NULL THEN NULL
        ELSE GREATEST(0, (EXTRACT(EPOCH FROM (a.lot_deadline - now())) * 1000)::int) END,
      lot_deadline = NULL
    WHERE id = _auction_id;
  ELSIF (NOT _pause) AND a.paused THEN
    UPDATE auctions SET paused = false, paused_at = NULL,
      lot_deadline = CASE WHEN a.lot_remaining_ms IS NULL THEN NULL
        ELSE now() + make_interval(secs => GREATEST(a.lot_remaining_ms, 3000) / 1000.0) END,
      lot_remaining_ms = NULL
    WHERE id = _auction_id;
  END IF;
END $$;


GRANT EXECUTE ON FUNCTION public.import_players(uuid, jsonb, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sort_players_alphabetically(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_auction_settings(uuid, numeric, int, int, numeric, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_captain_purse(uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_player(uuid, text, numeric, numeric, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_player(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_auction(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.place_bid(uuid, uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_lot(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sell_now(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.skip_player(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_player(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_player(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.release_player(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_pause(uuid, boolean) TO authenticated;

-- Players / participants / auctions must only change through the RPCs above
-- while live, but the host keeps direct write access for lobby housekeeping.
