// Live gym state: a WebSocket to the GymRoom (snapshot, then diffs) with reconnect backoff.
// While the socket is down it polls /state every 30 s, so the map is never more than that stale.
import { CHARACTER_LABEL, regionName, type GymSlug, type GymState, type LayerStateDTO, type LiveMessage, type TerritoryState } from '@vekt/shared';
import { useCallback, useEffect, useRef, useState } from 'react';

export type LiveState = {
  layers: Map<string, LayerStateDTO>;
  /** Bumped per layer key each time its holder flips, so the map can play the flip on that wall. */
  flips: Map<string, number>;
  /** Areas and the gym per tier, with the names of the sides; null until the server sends one. */
  territory: TerritoryState | null;
};

export const POLL_MS = 30_000;
const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
/** While /state is failing, retry at these gaps (the last repeats) whether or not the socket is up: a quiet gym sends nothing to clear the notice. */
export const RECOVER_MS = [5_000, 10_000, 20_000, 30_000];

export const emptyLive = (): LiveState => ({ layers: new Map(), flips: new Map(), territory: null });

// A game character is never shown as a climber (owner: no hidden bots). The label is put on the name here,
// where the state arrives, so every sheet, key and sentence that prints the name carries it.
const labelled = <T extends { displayName: string; character?: boolean }>(p: T): T => (p.character ? { ...p, displayName: `${p.displayName} (${CHARACTER_LABEL.toLowerCase()})` } : p);
export const shownLayer = (l: LayerStateDTO): LayerStateDTO =>
  l.holder?.character || l.standings.some((x) => x.character) ? { ...l, holder: l.holder && labelled(l.holder), standings: l.standings.map(labelled) } : l;
const shownSides = (sides: TerritoryState['sides']): TerritoryState['sides'] =>
  Object.fromEntries(Object.entries(sides).map(([id, x]) => [id, x.character ? { ...x, name: `${x.name} (${CHARACTER_LABEL.toLowerCase()})` } : x]));

/** Fold one server message into the state. Pure; a 'set' event is handled by the caller (refetch). */
export function applyLive(s: LiveState, msg: LiveMessage): LiveState {
  if (msg.type === 'snapshot') {
    const { territory, sides, timeZone, crewMap } = msg;
    return { layers: new Map(msg.layers.map((l) => [l.key, shownLayer(l)])), flips: s.flips, territory: territory && sides ? { territory, sides: shownSides(sides), timeZone, crewMap } : s.territory };
  }
  if (msg.type === 'territory') return { ...s, territory: { territory: msg.territory, sides: shownSides(msg.sides), timeZone: msg.timeZone, crewMap: msg.crewMap } };
  if (msg.type === 'diff') {
    const layers = new Map(s.layers);
    const flips = new Map(s.flips);
    for (const d of msg.diffs) {
      layers.set(d.key, shownLayer(d.after));
      if (d.flipped) flips.set(d.key, (flips.get(d.key) ?? 0) + 1);
    }
    return { layers, flips, territory: s.territory };
  }
  return s;
}

/** A territory payload with its region names as climbers say them ("Zone 13 / Zone 14" → "Comp Wall"). Done once, where the state arrives. */
export function shownTerritory<T extends Partial<Pick<TerritoryState, 'territory' | 'crewMap'>>>(slug: string, t: T): T {
  const s = slug as GymSlug;
  return {
    ...t,
    ...(t.territory ? { territory: t.territory.map((x) => ({ ...x, areas: x.areas.map((a) => ({ ...a, name: regionName(s, a.name) })) })) } : {}),
    ...(t.crewMap ? { crewMap: { ...t.crewMap, sections: t.crewMap.sections.map((x) => ({ ...x, name: regionName(s, x.name) })) } } : {}),
  };
}

const stateUrl = (slug: string) => `/api/gyms/${slug}/state`;

/**
 * `lastUpdate`: when a snapshot, diff or poll was last applied (0 before the first). `keepPolling`
 * (the TV) polls /state even while the socket is up, so a half-open socket can't pass for fresh data.
 */
export function useGymLive(
  slug: string,
  opts: { keepPolling?: boolean; /** False: no socket and no polling (the territory game is off); the state stays empty. Default true. */ enabled?: boolean } = {},
): { layers: Map<string, LayerStateDTO>; flips: Map<string, number>; territory: TerritoryState | null; connected: boolean; lastUpdate: number; /** The last /state request failed (cleared by the next one that answers). */ failed: boolean; /** ...and it never reached the server (fetch threw). */ unreachable: boolean; refetch: () => Promise<void> } {
  const keepPolling = opts.keepPolling ?? false;
  const enabled = opts.enabled ?? true;
  const [live, setLive] = useState<LiveState>(emptyLive);
  const [connected, setConnected] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(0);
  const [failed, setFailed] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const refetchRef = useRef<() => Promise<void>>(async () => {});
  const refetch = useCallback(() => refetchRef.current(), []);

  useEffect(() => {
    if (!enabled) return;
    let closed = false;
    let ws: WebSocket | null = null;
    let retry = 0;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let up = false;
    let recoverTimer: ReturnType<typeof setTimeout> | undefined;
    let misses = 0;

    const failedAgain = (thrown = false) => {
      if (closed) return;
      setFailed(true);
      setUnreachable(thrown);
      clearTimeout(recoverTimer);
      recoverTimer = setTimeout(() => void fetchState(), RECOVER_MS[Math.min(misses++, RECOVER_MS.length - 1)]);
    };

    const fetchState = async () => {
      try {
        const res = await fetch(stateUrl(slug));
        if (!res.ok) {
          failedAgain();
          return;
        }
        const body = (await res.json()) as GymState;
        if (!closed && Array.isArray(body.layers)) {
          setLive((s) => applyLive(s, { type: 'snapshot', layers: body.layers, asOf: body.asOf, sides: body.sides, timeZone: body.timeZone, ...shownTerritory(slug, { territory: body.territory, crewMap: body.crewMap }) }));
          setLastUpdate(Date.now());
          setFailed(false);
          setUnreachable(false);
          clearTimeout(recoverTimer);
          misses = 0;
        }
      } catch (e) {
        /* offline: the recovery timer (and the poll, while the socket is down) tries again */
        failedAgain(e instanceof TypeError);
      }
    };
    refetchRef.current = fetchState;
    const startPolling = () => {
      if (pollTimer) return;
      void fetchState();
      pollTimer = setInterval(() => void fetchState(), POLL_MS);
    };
    const stopPolling = () => {
      clearInterval(pollTimer);
      pollTimer = undefined;
    };

    const open = () => {
      if (closed) return;
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      try {
        ws = new WebSocket(`${proto}://${location.host}/api/gyms/${slug}/live`);
      } catch {
        schedule();
        return;
      }
      ws.onopen = () => {
        up = true;
        retry = 0;
        setConnected(true);
        if (!keepPolling) stopPolling();
      };
      ws.onmessage = (e) => {
        let msg: LiveMessage;
        try {
          msg = JSON.parse(String(e.data)) as LiveMessage;
        } catch {
          return;
        }
        // A new, reset or flipped set changes which layers exist: take a fresh snapshot.
        if (msg.type === 'set') void fetchState();
        else {
          const shown = msg.type === 'snapshot' || msg.type === 'territory' ? shownTerritory(slug, msg) : msg;
          setLive((s) => applyLive(s, shown));
          setLastUpdate(Date.now());
          // A live socket is live data, so a message clears `failed` even when the last /state request failed.
          setFailed(false);
          setUnreachable(false);
          clearTimeout(recoverTimer);
          misses = 0;
        }
      };
      ws.onclose = () => {
        ws = null;
        if (up) setConnected(false);
        up = false;
        if (!closed) {
          startPolling();
          schedule();
        }
      };
      ws.onerror = () => ws?.close();
    };
    const schedule = () => {
      if (closed || retryTimer) return;
      const wait = BACKOFF_MS[Math.min(retry++, BACKOFF_MS.length - 1)]!;
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        open();
      }, wait);
    };

    startPolling(); // first paint doesn't wait for the socket
    open();
    return () => {
      closed = true;
      clearTimeout(retryTimer);
      clearTimeout(recoverTimer);
      stopPolling();
      ws?.close();
    };
  }, [slug, keepPolling, enabled]);

  return { layers: live.layers, flips: live.flips, territory: live.territory, connected, lastUpdate, failed, unreachable, refetch };
}
