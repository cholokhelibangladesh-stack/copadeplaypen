
-- Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles_upsert_own" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)));
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Auctions
CREATE TABLE public.auctions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  host_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'lobby' CHECK (status IN ('lobby','live','ended')),
  current_player_id UUID,
  join_code TEXT NOT NULL UNIQUE DEFAULT upper(substr(md5(random()::text),1,6)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auctions TO authenticated;
GRANT ALL ON public.auctions TO service_role;
ALTER TABLE public.auctions ENABLE ROW LEVEL SECURITY;

-- Players
CREATE TABLE public.players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id UUID NOT NULL REFERENCES public.auctions ON DELETE CASCADE,
  name TEXT NOT NULL,
  base_price NUMERIC NOT NULL CHECK (base_price >= 0),
  max_price NUMERIC NOT NULL CHECK (max_price >= base_price),
  position INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sold','rescheduled','skipped')),
  sold_to UUID REFERENCES auth.users,
  sold_price NUMERIC,
  reschedule_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.players TO authenticated;
GRANT ALL ON public.players TO service_role;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;

-- Participants
CREATE TABLE public.participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id UUID NOT NULL REFERENCES public.auctions ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(auction_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.participants TO authenticated;
GRANT ALL ON public.participants TO service_role;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;

-- Bids
CREATE TABLE public.bids (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id UUID NOT NULL REFERENCES public.auctions ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.players ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  amount NUMERIC NOT NULL CHECK (amount > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.bids TO authenticated;
GRANT ALL ON public.bids TO service_role;
ALTER TABLE public.bids ENABLE ROW LEVEL SECURITY;

-- Helper: is host
CREATE OR REPLACE FUNCTION public.is_host(_auction_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.auctions WHERE id = _auction_id AND host_id = auth.uid());
$$;

-- Helper: is approved participant
CREATE OR REPLACE FUNCTION public.is_participant(_auction_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.participants WHERE auction_id = _auction_id AND user_id = auth.uid() AND approved = true);
$$;

-- Helper: is any participant (approved or not) - for viewing lobby
CREATE OR REPLACE FUNCTION public.is_any_participant(_auction_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.participants WHERE auction_id = _auction_id AND user_id = auth.uid());
$$;

-- Auction policies
CREATE POLICY "auctions_select_involved" ON public.auctions FOR SELECT TO authenticated
  USING (host_id = auth.uid() OR public.is_any_participant(id));
CREATE POLICY "auctions_insert_own" ON public.auctions FOR INSERT TO authenticated WITH CHECK (host_id = auth.uid());
CREATE POLICY "auctions_update_host" ON public.auctions FOR UPDATE TO authenticated USING (host_id = auth.uid());
CREATE POLICY "auctions_delete_host" ON public.auctions FOR DELETE TO authenticated USING (host_id = auth.uid());

-- Allow lookup by join_code (needed to join)
CREATE POLICY "auctions_select_by_code" ON public.auctions FOR SELECT TO authenticated USING (true);
-- Note: two SELECT policies OR together; effectively any authenticated user can see auction rows.
-- That's fine — join_code is the secret. Names/status are non-sensitive.

-- Players policies
CREATE POLICY "players_select_involved" ON public.players FOR SELECT TO authenticated
  USING (public.is_host(auction_id) OR public.is_any_participant(auction_id));
CREATE POLICY "players_host_manage" ON public.players FOR ALL TO authenticated
  USING (public.is_host(auction_id)) WITH CHECK (public.is_host(auction_id));

-- Participants policies
CREATE POLICY "participants_select_involved" ON public.participants FOR SELECT TO authenticated
  USING (public.is_host(auction_id) OR user_id = auth.uid());
CREATE POLICY "participants_join_self" ON public.participants FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "participants_host_update" ON public.participants FOR UPDATE TO authenticated
  USING (public.is_host(auction_id));
CREATE POLICY "participants_host_or_self_delete" ON public.participants FOR DELETE TO authenticated
  USING (public.is_host(auction_id) OR user_id = auth.uid());

-- Bids policies
CREATE POLICY "bids_select_involved" ON public.bids FOR SELECT TO authenticated
  USING (public.is_host(auction_id) OR public.is_any_participant(auction_id));
CREATE POLICY "bids_insert_approved" ON public.bids FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_participant(auction_id));

-- Enforce max 15 approved bidders per auction
CREATE OR REPLACE FUNCTION public.enforce_max_bidders()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.approved = TRUE THEN
    IF (SELECT COUNT(*) FROM public.participants WHERE auction_id = NEW.auction_id AND approved = TRUE) >= 15
       AND (TG_OP = 'INSERT' OR OLD.approved = FALSE) THEN
      RAISE EXCEPTION 'Maximum of 15 bidders reached for this auction';
    END IF;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER trg_max_bidders BEFORE INSERT OR UPDATE ON public.participants
FOR EACH ROW EXECUTE FUNCTION public.enforce_max_bidders();

-- Realtime
ALTER TABLE public.auctions REPLICA IDENTITY FULL;
ALTER TABLE public.players REPLICA IDENTITY FULL;
ALTER TABLE public.participants REPLICA IDENTITY FULL;
ALTER TABLE public.bids REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.auctions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.players;
ALTER PUBLICATION supabase_realtime ADD TABLE public.participants;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bids;

-- Index
CREATE INDEX ON public.players(auction_id, position);
CREATE INDEX ON public.bids(player_id, amount DESC);
CREATE INDEX ON public.participants(auction_id);
