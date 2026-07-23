
ALTER TABLE public.auctions
  ADD COLUMN IF NOT EXISTS paused BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS paused_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pause_offset_ms BIGINT NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.place_bid(_auction_id uuid, _player_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _current numeric;
  _base numeric;
  _last_bidder uuid;
  _amount numeric;
  _spent numeric;
  _wins int;
  _paused boolean;
  _cur uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT current_player_id, paused INTO _cur, _paused FROM auctions WHERE id = _auction_id;
  IF _paused THEN RAISE EXCEPTION 'Auction is paused'; END IF;
  IF _cur IS NULL OR _cur <> _player_id THEN RAISE EXCEPTION 'Player is not on the block'; END IF;
  IF NOT EXISTS (SELECT 1 FROM participants WHERE auction_id = _auction_id AND user_id = _uid AND approved) THEN
    RAISE EXCEPTION 'Not an approved bidder';
  END IF;

  SELECT base_price INTO _base FROM players WHERE id = _player_id;
  SELECT amount, user_id INTO _current, _last_bidder
    FROM bids WHERE player_id = _player_id
    ORDER BY amount DESC, created_at DESC LIMIT 1;

  IF _current IS NULL THEN
    _amount := _base + 10;
  ELSE
    IF _last_bidder = _uid THEN
      RAISE EXCEPTION 'Wait for another bidder before bidding again';
    END IF;
    _amount := _current + 10;
  END IF;

  SELECT COALESCE(SUM(sold_price),0), COUNT(*) INTO _spent, _wins
    FROM players WHERE auction_id = _auction_id AND sold_to = _uid AND status = 'sold';
  IF _wins >= 9 THEN RAISE EXCEPTION 'Squad full'; END IF;
  IF _amount > (1100 - _spent) THEN RAISE EXCEPTION 'Insufficient balance'; END IF;

  INSERT INTO bids(auction_id, player_id, user_id, amount)
    VALUES (_auction_id, _player_id, _uid, _amount);

  -- Reset pause offset so the countdown starts fresh on each new bid.
  UPDATE auctions SET pause_offset_ms = 0, paused_at = CASE WHEN paused THEN now() ELSE NULL END
    WHERE id = _auction_id;
END $$;

GRANT EXECUTE ON FUNCTION public.place_bid(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.release_player(_player_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _auction uuid;
  _maxpos int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT auction_id INTO _auction FROM players
    WHERE id = _player_id AND sold_to = _uid AND status = 'sold';
  IF _auction IS NULL THEN RAISE EXCEPTION 'You do not own that player'; END IF;
  SELECT MAX(position) INTO _maxpos FROM players WHERE auction_id = _auction;
  UPDATE players
    SET status = 'pending', sold_to = NULL, sold_price = NULL, position = _maxpos + 1
    WHERE id = _player_id;
  DELETE FROM bids WHERE player_id = _player_id;
END $$;

GRANT EXECUTE ON FUNCTION public.release_player(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.toggle_pause(_auction_id uuid, _pause boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _paused boolean;
  _paused_at timestamptz;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auctions WHERE id = _auction_id AND host_id = auth.uid()) THEN
    RAISE EXCEPTION 'Only host can pause';
  END IF;
  SELECT paused, paused_at INTO _paused, _paused_at FROM auctions WHERE id = _auction_id;
  IF _pause AND NOT _paused THEN
    UPDATE auctions SET paused = true, paused_at = now() WHERE id = _auction_id;
  ELSIF (NOT _pause) AND _paused THEN
    UPDATE auctions
      SET paused = false,
          paused_at = NULL,
          pause_offset_ms = pause_offset_ms + (EXTRACT(EPOCH FROM (now() - _paused_at)) * 1000)::bigint
      WHERE id = _auction_id;
  END IF;
END $$;

GRANT EXECUTE ON FUNCTION public.toggle_pause(uuid, boolean) TO authenticated;
