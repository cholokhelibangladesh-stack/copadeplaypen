
ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS wallet numeric NOT NULL DEFAULT 1100;

CREATE OR REPLACE FUNCTION public.place_bid(_auction_id uuid, _player_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  _wallet numeric;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT current_player_id, paused INTO _cur, _paused FROM auctions WHERE id = _auction_id;
  IF _paused THEN RAISE EXCEPTION 'Auction is paused'; END IF;
  IF _cur IS NULL OR _cur <> _player_id THEN RAISE EXCEPTION 'Player is not on the block'; END IF;
  SELECT wallet INTO _wallet FROM participants
    WHERE auction_id = _auction_id AND user_id = _uid AND approved;
  IF _wallet IS NULL THEN RAISE EXCEPTION 'Not an approved bidder'; END IF;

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
  IF _amount > (_wallet - _spent) THEN RAISE EXCEPTION 'Insufficient balance'; END IF;

  INSERT INTO bids(auction_id, player_id, user_id, amount)
    VALUES (_auction_id, _player_id, _uid, _amount);

  UPDATE auctions SET pause_offset_ms = 0, paused_at = CASE WHEN paused THEN now() ELSE NULL END
    WHERE id = _auction_id;
END $function$;
