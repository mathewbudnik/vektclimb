// The map-first map's layer choice and the data behind it (owner 2026-12-14). One layer at a time, none until the climber picks
// one; the choice lives for the session (a module variable: gone on reload, kept while the map is left and come back to).
// Popularity is fetched when it is first turned on; Friends tonight and Projects when the menu is first opened (their rows say
// how many); Mine reads the sends the map already has.
import type { GymSlug } from '@vekt/shared';
import { useCallback, useMemo, useState } from 'react';
import { useProjects } from '../projects/useProjects';
import { useFriendsTonight } from './useFriendsTonight';
import type { LayerRow } from './MapFirstHud';
import { popularSends, type MapLayer } from './mapLayers';
import { usePopularity } from './usePopularity';

let sessionLayer: MapLayer | null = null;
/** For tests: a fresh visit. */
export const resetSessionLayer = () => {
  sessionLayer = null;
};

/** The layers a viewer can pick: Popularity and Territory (only where the game is on) are public, the rest need a sign-in. */
export const layersFor = (signedIn: boolean, gameOn: boolean): MapLayer[] => ['popularity', ...(gameOn ? (['territory'] as const) : []), ...(signedIn ? (['friends', 'mine', 'projects'] as const) : [])];

export type LayerData = {
  /** The layer on, or null. A layer the viewer cannot have (signed out, or the game off) reads as none. */
  layer: MapLayer | null;
  setLayer: (l: MapLayer | null) => void;
  /** The menu was opened: start fetching what its rows count. */
  menuOpened: () => void;
  popularity: Readonly<Record<string, number>> | undefined;
  popularityTotal: number | null;
  friends: Readonly<Record<string, number>> | undefined;
  friendsSends: number | null;
  /** Open projects at this gym. */
  projects: ReadonlySet<string> | undefined;
};

export function useMapLayers(slug: GymSlug, signedIn: boolean, gameOn: boolean): LayerData {
  const [picked, setPicked] = useState<MapLayer | null>(sessionLayer);
  const [seen, setSeen] = useState(false);
  const layer = picked && layersFor(signedIn, gameOn).includes(picked) ? picked : null;
  const setLayer = useCallback((l: MapLayer | null) => {
    sessionLayer = l;
    setPicked(l);
  }, []);
  const menuOpened = useCallback(() => setSeen(true), []);
  // Popularity: only once it has been on, and kept after (the answer is cached for 30 s, so turning it off and on does not refetch).
  const [popularityWanted, setPopularityWanted] = useState(layer === 'popularity');
  if (layer === 'popularity' && !popularityWanted) setPopularityWanted(true);
  const pop = usePopularity(slug, popularityWanted);
  const friends = useFriendsTonight(slug, signedIn, seen || layer === 'friends');
  const projects = useProjects(signedIn && (seen || layer === 'projects'));
  const open = useMemo(() => (projects.data ? new Set(projects.data.open.filter((r) => r.gym === slug).map((r) => r.climbId)) : undefined), [projects.data, slug]);
  return {
    layer,
    setLayer,
    menuOpened,
    popularity: pop.data?.climbs,
    popularityTotal: pop.data ? popularSends(pop.data.climbs) : null,
    friends: friends.data?.climbs,
    friendsSends: friends.data ? friends.data.sends : null,
    projects: open,
  };
}

/**
 * The menu's rows, in the mock-up's order and with its icons (lab R7.tsx `menus8.layers`): Traffic (owner 2026-12-15; was
 * Thermal, Popularity and Heat before that; the infrared swatch, or "No sends"; the fire icon kept), Territory, Friends tonight (was Crew
 * tonight; the group icon), Mine, Projects. A row with no data yet has no detail. The layer's id stays `popularity`.
 * Details are short so every label fits the mock-up's 272 px menu: counts are bare numbers ("12", not "12 sends", which
 * cut "Friends tonight" short), and an empty week is "No sends".
 */
export function layerRows(signedIn: boolean, gameOn: boolean, d: LayerData, mine: number): LayerRow[] {
  const all: Record<MapLayer, LayerRow> = {
    popularity: d.popularityTotal === 0 ? { id: 'popularity', label: 'Traffic', detail: 'No sends', icon: 'fire' } : { id: 'popularity', label: 'Traffic', swatch: true, icon: 'fire' },
    territory: { id: 'territory', label: 'Territory', icon: 'map' },
    friends: { id: 'friends', label: 'Friends tonight', detail: d.friendsSends === null ? undefined : String(d.friendsSends), icon: 'group' },
    mine: { id: 'mine', label: 'Mine', detail: String(mine), icon: 'you' },
    projects: { id: 'projects', label: 'Projects', detail: d.projects ? String(d.projects.size) : undefined, icon: 'flag' },
  };
  return layersFor(signedIn, gameOn).map((id) => all[id]);
}
