DROP POLICY IF EXISTS "auctions_select_by_code" ON public.auctions;

CREATE OR REPLACE FUNCTION public.lookup_auction_by_code(_code text)
RETURNS TABLE (id uuid, name text, host_id uuid, status text, join_code text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id, a.name, a.host_id, a.status, a.join_code
  FROM public.auctions a
  WHERE a.join_code = upper(_code)
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.lookup_auction_by_code(text) TO authenticated;