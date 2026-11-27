// The gym the app is showing. Precedence: a URL ?gym= (or the /tv/:slug param), which then becomes
// the remembered gym; then the stored gym; then the pilot gym.
import { DEFAULT_GYM, gymInfo, isGymSlug, type GymInfo, type GymSlug } from '@vekt/shared';
import { useRouterState } from '@tanstack/react-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { readGym, writeGym } from './storage';

type GymCtx = { slug: GymSlug; info: GymInfo; setGym: (slug: GymSlug) => void };

const make = (slug: GymSlug, setGym: (slug: GymSlug) => void): GymCtx => ({ slug, info: gymInfo(slug), setGym });

// Without a provider (unit tests of single components) the pilot gym holds.
const GymContext = createContext<GymCtx>(make(DEFAULT_GYM, () => {}));

export const useGym = () => useContext(GymContext);

/** The gym a URL names: `?gym=` anywhere, or the `/tv/:slug` segment. Null when absent or unknown. */
export function gymFromUrl(pathname: string, search: unknown): GymSlug | null {
  const fromSearch = (search as { gym?: unknown } | null)?.gym;
  if (isGymSlug(fromSearch)) return fromSearch;
  const fromPath = /^\/tv\/([^/]+)/.exec(pathname)?.[1];
  return isGymSlug(fromPath) ? fromPath : null;
}

/** The gym to show: the URL's, else the remembered one, else the pilot gym. */
export const resolveGym = (fromUrl: GymSlug | null): GymSlug => fromUrl ?? readGym() ?? DEFAULT_GYM;

export function GymProvider({ children }: { children: ReactNode }) {
  const urlGym = useRouterState({ select: (s) => gymFromUrl(s.location.pathname, s.location.search) });
  const [slug, setSlug] = useState<GymSlug>(() => resolveGym(urlGym));
  const setGym = useCallback((next: GymSlug) => {
    writeGym(next);
    setSlug(next);
  }, []);
  useEffect(() => {
    if (urlGym) setGym(urlGym);
  }, [urlGym, setGym]);
  const value = useMemo(() => make(slug, setGym), [slug, setGym]);
  return <GymContext.Provider value={value}>{children}</GymContext.Provider>;
}
