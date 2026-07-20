
-- Restrict profiles visibility to users who share an auction
DROP POLICY IF EXISTS profiles_select_all ON public.profiles;

CREATE POLICY profiles_select_self ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid());

CREATE POLICY profiles_select_shared_auction ON public.profiles
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.auctions a
      WHERE a.host_id = profiles.id
        AND (a.host_id = auth.uid() OR public.is_any_participant(a.id))
    )
    OR EXISTS (
      SELECT 1
      FROM public.participants p
      JOIN public.auctions a ON a.id = p.auction_id
      WHERE p.user_id = profiles.id
        AND (a.host_id = auth.uid() OR public.is_any_participant(a.id))
    )
  );

-- Revoke PUBLIC/anon EXECUTE on security-definer helpers; keep authenticated where required
REVOKE EXECUTE ON FUNCTION public.is_host(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_participant(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_any_participant(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.lookup_auction_by_code(text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_host(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_participant(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_any_participant(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_auction_by_code(text) TO authenticated;
