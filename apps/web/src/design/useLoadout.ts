import { useCallback, useSyncExternalStore } from 'react';
import {
  DEFAULT_LOADOUT,
  findBanner,
  findEmblem,
  findTitle,
  findTrim,
  STARTER_BANNERS,
  STARTER_EMBLEMS,
  STARTER_TITLES,
  type StarterLoadout,
} from './identityCatalog';

const STORAGE_KEY = 'vekt.loadout.v3';

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedValue: StarterLoadout = DEFAULT_LOADOUT;

function sanitize(raw: Partial<StarterLoadout> | null | undefined): StarterLoadout {
  if (!raw) return DEFAULT_LOADOUT;
  return {
    emblemId: findEmblem(raw.emblemId ?? DEFAULT_LOADOUT.emblemId).id,
    bannerId: findBanner(raw.bannerId ?? DEFAULT_LOADOUT.bannerId).id,
    titleId: findTitle(raw.titleId ?? DEFAULT_LOADOUT.titleId).id,
    trimId: findTrim(raw.trimId ?? DEFAULT_LOADOUT.trimId).id,
  };
}

function readStored(): StarterLoadout {
  if (typeof localStorage === 'undefined') return DEFAULT_LOADOUT;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedValue;
    cachedRaw = raw;
    cachedValue = raw ? sanitize(JSON.parse(raw) as Partial<StarterLoadout>) : DEFAULT_LOADOUT;
    return cachedValue;
  } catch {
    return cachedValue;
  }
}

function writeStored(next: StarterLoadout) {
  const clean = sanitize(next);
  const serialized = JSON.stringify(clean);
  cachedRaw = serialized;
  cachedValue = clean;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      /* storage disabled or full; in-memory state still updates cleanly */
    }
  }
  for (const fn of listeners) fn();
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Persistent starter identity loadout (emblem, banner plate, title, surface trim). */
export function useLoadout(): readonly [StarterLoadout, (patch: Partial<StarterLoadout>) => void] {
  const loadout = useSyncExternalStore(subscribe, readStored, () => DEFAULT_LOADOUT);
  const update = useCallback((patch: Partial<StarterLoadout>) => {
    writeStored({ ...readStored(), ...patch });
  }, []);
  return [loadout, update] as const;
}

/** Deterministic starter preset for fellow climbers until server-side loadout sync ships. */
function pickIndexed<T>(list: readonly T[], index: number): T {
  return list[index % list.length] ?? (list[0] as T);
}

export function starterLoadoutFor(seed: string): StarterLoadout {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash >>>= 0;
  return {
    emblemId: pickIndexed(STARTER_EMBLEMS, hash).id,
    bannerId: pickIndexed(STARTER_BANNERS, hash >>> 5).id,
    titleId: pickIndexed(STARTER_TITLES, hash >>> 11).id,
    trimId: 'auto',
  };
}
