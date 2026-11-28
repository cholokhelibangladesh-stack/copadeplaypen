import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Auction, Bid, Participant, Player } from "@/lib/auction-types";

/**
 * Live state for one auction room.
 *
 * v1 re-downloaded the whole room (auction, players, captains, bids,
 * profiles) on every single realtime event. With ten captains bidding,
 * each bid fanned out into dozens of queries per screen and responses
 * arrived out of order, overwriting fresh data with stale data — the
 * "freeze" and the wrong-team assignments.
 *
 * v2 applies each realtime row change directly to local state, and only
 * does a full refresh on (re)connect, on tab focus and every 20 seconds
 * as a safety net. Stale full refreshes are discarded by sequence number.
 */
export function useAuctionRoom(id: string) {
  const [auction, setAuction] = useState<Auction | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [bids, setBids] = useState<Bid[]>([]);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [connected, setConnected] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const seq = useRef(0);
  const lotRef = useRef<number>(-1);
  const knownProfiles = useRef<Set<string>>(new Set());

  const syncClock = useCallback(async () => {
    const t0 = Date.now();
    const { data } = await supabase.rpc("get_server_time");
    const t1 = Date.now();
    if (data) setServerOffsetMs(Date.parse(data as string) - (t0 + (t1 - t0) / 2));
  }, []);

  const fetchProfiles = useCallback(async (ids: string[]) => {
    const missing = ids.filter((x) => x && !knownProfiles.current.has(x));
    if (!missing.length) return;
    missing.forEach((x) => knownProfiles.current.add(x));
    const { data } = await supabase.from("profiles").select("id,display_name").in("id", missing);
    if (data?.length) {
      setProfileNames((prev) => {
        const next = { ...prev };
        data.forEach((p) => {
          next[p.id] = p.display_name;
        });
        return next;
      });
    }
  }, []);

  const loadAll = useCallback(async () => {
    const mine = ++seq.current;
    const { data: a } = await supabase.from("auctions").select("*").eq("id", id).maybeSingle();
    if (mine !== seq.current) return;
    if (!a) {
      setLoaded(true);
      return;
    }
    const auc = a as unknown as Auction;
    const [{ data: pl }, { data: pa }, { data: b }] = await Promise.all([
      supabase.from("players").select("*").eq("auction_id", id).order("position"),
      supabase.from("participants").select("*").eq("auction_id", id),
      supabase
        .from("bids")
        .select("*")
        .eq("auction_id", id)
        .eq("lot_round", auc.lot_round)
        .order("amount", { ascending: false })
        .limit(40),
    ]);
    if (mine !== seq.current) return;
    lotRef.current = auc.lot_round;
    setAuction(auc);
    setPlayers((pl ?? []) as unknown as Player[]);
    setParticipants((pa ?? []) as unknown as Participant[]);
    setBids((b ?? []) as unknown as Bid[]);
    setLoaded(true);
    fetchProfiles([auc.host_id, ...((pa ?? []) as { user_id: string }[]).map((p) => p.user_id)]);
  }, [id, fetchProfiles]);

  useEffect(() => {
    syncClock();
    const clock = setInterval(syncClock, 60_000);

    const upsert = <T extends { id: string }>(list: T[], row: T) => {
      const i = list.findIndex((x) => x.id === row.id);
      if (i === -1) return [...list, row];
      const next = list.slice();
      next[i] = { ...next[i], ...row };
      return next;
    };

    const ch = supabase
      .channel(`auction-room-${id}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "auctions", filter: `id=eq.${id}` },
        (payload) => {
          const row = payload.new as unknown as Auction;
          setAuction((prev) => (prev ? { ...prev, ...row } : row));
          if (row.lot_round !== lotRef.current) {
            lotRef.current = row.lot_round;
            setBids([]);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `auction_id=eq.${id}` },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const old = payload.old as { id?: string };
            if (old?.id) setPlayers((prev) => prev.filter((p) => p.id !== old.id));
            return;
          }
          setPlayers((prev) => upsert(prev, payload.new as unknown as Player));
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "participants", filter: `auction_id=eq.${id}` },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const old = payload.old as { id?: string };
            if (old?.id) setParticipants((prev) => prev.filter((p) => p.id !== old.id));
            return;
          }
          const row = payload.new as unknown as Participant;
          setParticipants((prev) => upsert(prev, row));
          fetchProfiles([row.user_id]);
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "bids", filter: `auction_id=eq.${id}` },
        (payload) => {
          const row = payload.new as unknown as Bid;
          if (row.lot_round !== lotRef.current) return;
          setBids((prev) =>
            prev.some((b) => b.id === row.id) ? prev : [row, ...prev].slice(0, 40),
          );
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnected(true);
          loadAll();
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED")
          setConnected(false);
      });

    const safety = setInterval(() => {
      if (document.visibilityState === "visible") loadAll();
    }, 20_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        loadAll();
        syncClock();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    return () => {
      clearInterval(clock);
      clearInterval(safety);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      supabase.removeChannel(ch);
    };
  }, [id, loadAll, syncClock, fetchProfiles]);

  // Team names: the per-auction team name wins over the account name.
  const names = useMemo(() => {
    const m: Record<string, string> = { ...profileNames };
    participants.forEach((p) => {
      if (p.display_name) m[p.user_id] = p.display_name;
    });
    return m;
  }, [participants, profileNames]);

  const sortedPlayers = useMemo(
    () => [...players].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)),
    [players],
  );

  return {
    auction,
    players: sortedPlayers,
    participants,
    bids,
    names,
    serverOffsetMs,
    connected,
    loaded,
    reload: loadAll,
  };
}

/** Ticking clock aligned to the server; re-renders only the component that uses it. */
export function useServerNow(serverOffsetMs: number, intervalMs = 100) {
  const [now, setNow] = useState(() => Date.now() + serverOffsetMs);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + serverOffsetMs), intervalMs);
    return () => clearInterval(t);
  }, [serverOffsetMs, intervalMs]);
  return now;
}
