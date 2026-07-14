
REVOKE EXECUTE ON FUNCTION public.is_host(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_participant(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_any_participant(UUID) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_max_bidders() FROM PUBLIC, anon, authenticated;
ALTER FUNCTION public.enforce_max_bidders() SET search_path = public;
