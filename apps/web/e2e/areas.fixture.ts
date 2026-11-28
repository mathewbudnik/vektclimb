import type { Page } from '@playwright/test';
import type { CrewMapDTO, LayerStateDTO, Territory } from '@vekt/shared';
import { gym, gymFixture, layer } from './crew.fixture';

const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

/** Region names as the seed stores them: the walls' names joined with " / ". */
const rawName = (regionId: string) => gym.walls.filter((w) => w.regionId === regionId).map((w) => w.name).join(' / ');
export const regionIds = [...new Set(gym.walls.map((w) => w.regionId).filter((r): r is string => r !== null))];
export const wallsIn = (regionId: string) => gym.walls.filter((w) => w.regionId === regionId);

/** The end of the current month in UTC: close enough to the gym's zone for copy that counts days. */
const endsAt = () => {
  const n = new Date();
  return Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1);
};

/** Crew1 (you: 'Low Tide') holds Arch's area 2 of 4; Ana's crew holds the 7-wall zones area 4 of 7; the rest are open or split. */
export const SIDES = { crew1: { name: 'Low Tide', crew: true }, cA: { name: 'Ana', crew: false }, cB: { name: 'Bo', crew: false } };

export function territoryBase(): Territory {
  const [arch, port, z45, big, six, four] = ['sst-r4488', 'sst-r4503', 'sst-r4490', 'sst-r4487', 'sst-r4500', 'sst-r4507'];
  const area = (id: string, counts: Record<string, number>, holder: string | null, ranked: string[] = []): Territory['areas'][number] => ({
    regionId: id,
    name: rawName(id),
    holder,
    counts,
    open: wallsIn(id).length - Object.values(counts).reduce((n, c) => n + c, 0),
    ranked, // best first, as the Monday payout reads it
  });
  const areas = [
    area(arch!, { crew1: 2, cA: 1 }, 'crew1', ['crew1', 'cA']),
    area(port!, { cA: 1, cB: 1 }, 'cA'), // tied: stays with Ana
    area(z45!, {}, null),
    area(big!, { cA: 4, crew1: 1 }, 'cA'),
    area(six!, { crew1: 2 }, 'crew1'),
    area(four!, { cB: 2 }, 'cB'),
  ];
  const sum = (k: string) => areas.reduce((n, a) => n + (a.counts[k] ?? 0), 0);
  return { tier: 'BASE', areas, gym: { holder: 'cA', counts: { cA: sum('cA'), crew1: sum('crew1'), cB: sum('cB') }, endsAt: endsAt() } };
}

export const territoryState = (t = territoryBase()) => ({
  territory: [t, ...(['CORE', 'PRIME', 'APEX'] as const).map((tier) => ({ ...t, tier, areas: t.areas.map((a) => ({ ...a, holder: null, counts: {}, open: wallsIn(a.regionId).length })), gym: { ...t.gym, holder: null, counts: {} } }))],
  sides: SIDES,
  timeZone: 'Europe/London',
});

/** Layers whose holders match `territoryBase` closely enough for the sheet rows: Arch is yours, Zone 1 is Ana's. */
export const areaLayers = (): LayerStateDTO[] => [
  layer('Arch', 'BASE', 'Mat', { holder: { userId: 'me', displayName: 'Mat' } }),
  layer('Zone 1', 'BASE', 'Ana', { holder: { userId: 'cA', displayName: 'Ana' } }),
  layer('Zone 2', 'BASE', 'Ada', { holder: { userId: 'u2', displayName: 'Ada' }, contested: true, standings: [{ userId: 'u2', displayName: 'Ada', live: 500 }, { userId: 'me', displayName: 'Mat', live: 300 }] }),
];

/** The map with layers and a territory summary. */
export async function mockAreas(page: Page, layers: LayerStateDTO[] = areaLayers(), state: Record<string, unknown> = territoryState()) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill(json({ layers, asOf: Date.now(), ...state })));
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
}

/** Crew Map sides: you ('Low Tide', crew1), Granite (cA) and Driftwood (cB), all crews. */
export const CREW_SIDES = { crew1: { name: 'Low Tide', crew: true }, cA: { name: 'Granite', crew: true }, cB: { name: 'Driftwood', crew: true } };

/** Six sections: Arch is contested (Low Tide holds, Granite within 100), Zones 4–5 is open, the rest are held. */
export function crewMapBase(): CrewMapDTO {
  const [arch, port, z45, big, six, four] = ['sst-r4488', 'sst-r4503', 'sst-r4490', 'sst-r4487', 'sst-r4500', 'sst-r4507'];
  const std = (side: string, raw: number, held = 1) => ({ side, raw, repeat: 0, adjusted: raw / held, held });
  const section = (regionId: string, holder: string | null, standings: ReturnType<typeof std>[], contested = false, challenger: string | null = null) => ({
    regionId, name: rawName(regionId), holder, contested, challenger, standings,
    contributions: holder === 'crew1' ? [{ userId: 'me', side: 'crew1', displayName: 'Mat', points: 120 }, { userId: 'u2', side: 'crew1', displayName: 'Ada', points: 60 }] : [],
  });
  const sections = [
    section(arch!, 'crew1', [std('crew1', 480, 2), std('cA', 420)], true, 'cA'),
    section(port!, 'cA', [std('cA', 300, 2)]),
    section(z45!, null, []),
    section(big!, 'cA', [std('cA', 600, 2), std('cB', 100)]),
    section(six!, 'crew1', [std('crew1', 250, 2)]),
    section(four!, 'cB', [std('cB', 200)]),
  ];
  return { sections, gym: { holder: 'crew1', counts: { crew1: 2, cA: 2, cB: 1 }, endsAt: endsAt() } };
}

/** The territory state with a Crew Map and three crews. `ink` sets Low Tide's picked ink, as the server would send it. */
export const crewMapState = (inks: Record<string, string | null> = {}) => {
  const base = territoryState();
  const sides = Object.fromEntries(Object.entries(CREW_SIDES).map(([k, v]) => [k, { ...v, ink: inks[k] ?? null }]));
  return { ...base, sides, crewMap: crewMapBase() };
};
