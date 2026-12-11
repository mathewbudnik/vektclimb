import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { CrewMine, GymPayload, LayerStateDTO, ReplayEvent } from '@vekt/shared';

export const ME = { id: 'me', displayName: 'Mat', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'BASE', provisional: false }, kaya: { linked: false }, crewId: null as string | null, grade: { consistent: null as number | null, hardest: null as number | null } };
export const ME_IN_CREW = { ...ME, crewId: 'crew1' };

const H = 3_600_000;
const T = Date.now();
const zero = { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 };

export const CREW: CrewMine = {
  id: 'crew1',
  name: 'Low Tide',
  inviteCode: 'K7M2QX',
  score: 7,
  members: [
    { userId: 'me', displayName: 'Mat', held: 3, you: true },
    { userId: 'u2', displayName: 'Ada', held: 2, you: false },
    { userId: 'u3', displayName: 'Bo', held: 2, you: false },
    { userId: 'u4', displayName: 'Cy', held: 0, you: false },
  ],
  heldWalls: [
    { wall: 'Arch', tier: 'BASE', by: 'Mat', userId: 'me' },
    { wall: 'Zone 1', tier: 'BASE', by: 'Ada', userId: 'u2' },
    { wall: 'Portside', tier: 'BASE', by: 'Bo', userId: 'u3' },
    { wall: 'Arch', tier: 'CORE', by: 'Mat', userId: 'me' },
    { wall: 'Zone 4', tier: 'CORE', by: 'Ada', userId: 'u2' },
    { wall: 'Zone 2', tier: 'PRIME', by: 'Bo', userId: 'u3' },
    { wall: 'Starboard', tier: 'PRIME', by: 'Mat', userId: 'me' },
  ],
  feed: [
    { targetType: 'ascent', targetId: 'as1', who: 'Ada', own: false, wall: 'Zone 4', label: 'V4', at: T - 2 * H, counts: { ...zero, SEND: 2, RESPECT: 1 }, mine: ['SEND'] },
    { targetType: 'fa', targetId: 'cl9', who: 'Bo', own: false, wall: 'Portside', label: 'Sunday Drive', at: T - 9 * H, counts: { ...zero, RESPECT: 1 }, mine: [] },
    { targetType: 'ascent', targetId: 'as2', who: 'Mat', own: true, wall: 'Arch', label: 'V3', at: T - 20 * H, counts: { ...zero, CLEAN: 1 }, mine: [] },
    { targetType: 'banner', targetId: 'bn1', who: 'Cy', own: false, wall: 'Starboard', label: 'BASE', at: T - 30 * H, counts: zero, mine: [] },
  ],
};

export const EVENTS: ReplayEvent[] = [
  { type: 'banked', wall: 'Starboard', layerKey: null, tier: 'BASE', at: T - 5 * H },
  { type: 'contested', wall: 'Portside', layerKey: 'PORTSIDE:BASE', tier: 'BASE', at: T - 4 * H },
  { type: 'held', wall: 'Zone 4', layerKey: 'Z4:CORE', tier: 'CORE', at: T - 3 * H, by: 'Ada' },
  { type: 'lost', wall: 'Arch', layerKey: 'ARCH:BASE', tier: 'BASE', at: T - 2 * H, by: 'Bo' },
  { type: 'fa', wall: 'Zone 1', layerKey: null, tier: null, at: T - 1 * H, name: 'Low Tide' },
];

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** Mocks /api/me and GET /api/crews/mine, plus an empty feed. `me` null = signed out; a number = that HTTP error; crew null = 404. */
export async function mockCrew(page: Page, me: typeof ME | null | number, crew: CrewMine | null = null) {
  await mockFeed(page);
  await page.route('**/api/me?gym=*', (r) => r.fulfill(typeof me === 'number' ? json({ error: 'boom' }, me) : me ? json(me) : json({ error: 'unauthorized' }, 401)));
  await page.route('**/api/crews/mine*', (r) => r.fulfill(crew ? json(crew) : json({ error: 'not_in_crew' }, 404)));
}

/** The Feed's reads, empty: no cards (caught up), nobody followed, no private sessions. A spec that needs more routes it after. */
export async function mockFeed(page: Page) {
  await page.route('**/api/feed?*', (r) => r.fulfill(json({ cards: [], nextBefore: null, caughtUp: true, suggestions: null })));
  await page.route('**/api/me/following', (r) => r.fulfill(json({ people: [] })));
  await page.route('**/api/me/session-privacy', (r) => r.fulfill(json({ private: [] })));
  // The first-run setup list (K22): not shown unless a spec routes its own.
  await page.route('**/api/me/checklist', (r) => r.fulfill(json({ show: false, done: { notifications: false, follow: false, climb: false, invite: false } })));
}

export const gymFixture = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
export const gym = JSON.parse(gymFixture) as GymPayload;
const id = (name: string) => gym.walls.find((w) => w.name === name)!.id;
const who = (n: string) => ({ userId: n.toLowerCase(), displayName: n });
/** One wall's layer, as the server sends it: one per wall for every climber, keyed by the wall id. */
export const layer = (name: string, n: string, o: Partial<LayerStateDTO> = {}): LayerStateDTO => {
  const holder = o.holder === undefined ? who(n) : o.holder;
  // The default standings follow the final holder, so an overridden holder (e.g. the signed-in player) still leads them.
  const standings = o.standings ?? [{ ...(holder ?? who(n)), live: 140 }, { ...who('Zed'), live: 90 }];
  return { key: id(name), unit: id(name), unitKind: 'wall', heldPct: 0.7, contested: false, fading: false, ...o, holder, standings };
};
/** The replay events with real layer keys from the gym fixture. */
export const gymEvents = (): ReplayEvent[] =>
  EVENTS.map((e) => {
    const w = gym.walls.find((x) => x.name.toLowerCase() === e.wall.toLowerCase());
    return e.layerKey && w ? { ...e, wall: w.name, layerKey: w.id } : e;
  });

/** The map with its layers, for the replay. */
export async function mockMap(page: Page, layers: LayerStateDTO[]) {
  await page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: gymFixture }));
  await page.route('**/api/gyms/sst/state', (r) => r.fulfill(json({ layers, asOf: Date.now() })));
  await page.routeWebSocket('**/api/gyms/sst/live', (ws) => ws.close());
}

/** One Arch layer at BASE: Ada (pink) holds with 300 live over Bo (sunflower) on 200, a 0.60 share. */
export const blendLayers = (): LayerStateDTO[] => [
  layer('Arch', 'Ada', {
    holder: { userId: 'ua', displayName: 'Ada', ink: 'pink' },
    standings: [
      { userId: 'ua', displayName: 'Ada', live: 300, ink: 'pink' },
      { userId: 'ub', displayName: 'Bo', live: 200, ink: 'sunflower' },
    ],
  }),
];
