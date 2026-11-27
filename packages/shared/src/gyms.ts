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
  /** Plastic wall ids hidden from VEKT. Empty until the wall-import tool (Task 4) lists them. */
  excludeWallIds: string[];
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
    excludeWallIds: [],
  },
  {
    slug: 'memorial',
    name: 'Memorial City',
    plasticId: '1331',
    plasticSlug: 'momentummemorialcity',
    lat: 29.785187,
    lng: -95.5588956,
    disciplines: ['boulder'],
    excludeWallIds: [],
  },
  {
    slug: 'katy',
    name: 'Katy',
    plasticId: '40',
    plasticSlug: 'momentumkaty',
    lat: 29.7751278,
    lng: -95.8161609,
    disciplines: ['boulder', 'rope'],
    excludeWallIds: [],
  },
];

export const DEFAULT_GYM: GymSlug = 'sst';

export const isGymSlug = (s: unknown): s is GymSlug => GYMS.some((gym) => gym.slug === s);

export const gymInfo = (slug: GymSlug): GymInfo => {
  const gym = GYMS.find((candidate) => candidate.slug === slug);
  if (!gym) throw new Error(`unknown gym '${slug}'`);
  return gym;
};
