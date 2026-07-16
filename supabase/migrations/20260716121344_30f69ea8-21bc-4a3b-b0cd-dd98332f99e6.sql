CREATE OR REPLACE FUNCTION public.get_server_time()
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT now();
$$;

REVOKE EXECUTE ON FUNCTION public.get_server_time() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.get_server_time() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_server_time() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_server_time() TO service_role;