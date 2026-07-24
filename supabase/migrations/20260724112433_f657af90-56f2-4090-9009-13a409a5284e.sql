CREATE OR REPLACE FUNCTION public.reschedule_player(_player_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _auction uuid;
  _maxpos int;
  _rc int;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT auction_id, reschedule_count INTO _auction, _rc
    FROM players WHERE id = _player_id AND status = 'pending';
  IF _auction IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM auctions WHERE id = _auction AND host_id = _uid) THEN
    RAISE EXCEPTION 'Only the host can reschedule';
  END IF;
  SELECT COALESCE(MAX(position),0) INTO _maxpos FROM players WHERE auction_id = _auction;
  UPDATE players SET position = _maxpos + 1, reschedule_count = _rc + 1 WHERE id = _player_id AND status = 'pending';
  DELETE FROM bids WHERE player_id = _player_id;
  IF (SELECT current_player_id FROM auctions WHERE id = _auction) = _player_id THEN
    UPDATE auctions SET
      current_player_id = (SELECT id FROM players WHERE auction_id = _auction AND status = 'pending' AND id <> _player_id ORDER BY position ASC LIMIT 1),
      pause_offset_ms = 0, paused_at = NULL, paused = false
    WHERE id = _auction;
    IF (SELECT current_player_id FROM auctions WHERE id = _auction) IS NULL THEN
      UPDATE auctions SET status = 'ended' WHERE id = _auction;
    END IF;
  END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.reschedule_player(uuid) TO authenticated;