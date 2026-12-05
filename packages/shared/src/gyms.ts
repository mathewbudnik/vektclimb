export type GymSlug = 'sst' | 'memorial' | 'katy';

export type Discipline = 'boulder' | 'rope';

export interface GymInfo {
  slug: GymSlug;
  name: string;
  plasticId: string;
  plasticSlug: string;
  lat: number;
  lng: number;
  disciplines: Discipline[];
  /** Seeded and ready to climb. Unplayable gyms still resolve (links, stored choices) but aren't offered to pick. */
  playable: boolean;
  /** Plastic wall ids hidden from VEKT. Found with `npx tsx tools/plastic-snapshot.ts --gym <slug> --list-walls`, 2026-11-27. */
  excludeWallIds: string[];
  /** The map's opening angle, in 45° steps clockwise from the shared default (negative turns the other way). Each flat top-down view is 2 steps apart; -2 matches Plastic's plan. */
  mapTurns: number;
}

// Coordinates: Silver Street is copied from GYM_META in apps/worker/src/db/snapshot.ts.
// Memorial City and Katy were looked up on OpenStreetMap Nominatim on 2026-11-27.
// Memorial: query "10516 Katy Freeway, Houston, TX 77043", house-level match (OSM way 125523527).
// Katy: query "25410 Katy Mills Parkway, Katy, TX 77494", named match "Momentum Indoor Climbing" (OSM node 13354400401).
export const GYMS: readonly GymInfo[] = [
  {
    slug: 'sst',
    name: 'Silver Street',
    plasticId: '37',
    plasticSlug: 'momentumsilverstreet',
    lat: 29.7712244,
    lng: -95.3774621,
    disciplines: ['boulder'],
    playable: true,
    excludeWallIds: [],
    // One step clockwise from the flat view. Flat, Comp Wall 15 and 16 run straight up the screen and draw
    // edge-on as a bare line; this diagonal shows every wall face (owner 2026-12-04, same fix as Memorial).
    mapTurns: 1,
  },
  {
    slug: 'memorial',
    name: 'Memorial City',
    plasticId: '1331',
    plasticSlug: 'momentummemorialcity',
    lat: 29.785187,
    lng: -95.5588956,
    disciplines: ['boulder'],
    playable: true,
    excludeWallIds: ['9589'], // kaya grade list
    // One step clockwise from Plastic's plan (-2). Memorial's walls run square to the plan, so a square view looks
    // straight along half of them and they draw edge-on; the diagonal shows every wall face (owner 2026-11-27).
    mapTurns: -1,
  },
  {
    slug: 'katy',
    name: 'Katy',
    plasticId: '40',
    plasticSlug: 'momentumkaty',
    lat: 29.7751278,
    lng: -95.8161609,
    disciplines: ['boulder', 'rope'],
    playable: false, // until a later plan imports Katy from Plastic
    excludeWallIds: ['4033', '4453', '4454', '4450'], // Speed Wall, Left Horseshoe, Right Horseshoe, The O.I.
    mapTurns: 0,
  },
];

/** The gyms a climber can pick today. */
export const PLAYABLE_GYMS: readonly GymInfo[] = GYMS.filter((gym) => gym.playable);

export const DEFAULT_GYM: GymSlug = 'sst';

export const isGymSlug = (s: unknown): s is GymSlug => GYMS.some((gym) => gym.slug === s);

export const gymInfo = (slug: GymSlug): GymInfo => {
  const gym = GYMS.find((candidate) => candidate.slug === slug);
  if (!gym) throw new Error(`unknown gym '${slug}'`);
  return gym;
};
