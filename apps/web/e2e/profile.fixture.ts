import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Dna, Profile } from '@vekt/shared';
import { MADE_UP_DNA } from '../src/profile/dna/fixtures';

export const ME = { id: 'me', displayName: 'Mat', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null as number | null, hardest: null as number | null } };
const T = Date.UTC(2026, 10, 12);

export const PROGRESS: Profile = {
  level: 7, xp: 3120, wallMap: true, xpToNext: 480,
  styles: { SLAB: 27, CRIMP: 12, OVERHANG: 41, COMPRESSION: 6, DYNAMIC: 3 },
  titles: ['SLAB II', 'CRIMP I', 'OVERHANG II'],
  banners: [
    { setId: 's3', wall: 'Arch', tier: 'CORE', champion: true, at: T },
    { setId: 's2', wall: 'Zone 4', tier: 'BASE', champion: false, at: T - 9 * 864e5 },
    { setId: 's1', wall: 'Portside', tier: 'CORE', champion: false, at: T - 21 * 864e5 },
  ],
  faNames: [{ climbId: 'f9', name: 'Sunday Drive', wall: 'Starboard' }],
  faRights: [],
  history: [
    { setId: 's3', wall: 'Arch', tier: 'CORE', xp: 340, champion: true, recap: true, at: T },
    { setId: 's2', wall: 'Zone 4', tier: 'BASE', xp: 120, champion: false, recap: true, at: T - 9 * 864e5 },
    { setId: 's1', wall: 'Portside', tier: 'CORE', xp: 95, champion: false, recap: false, at: T - 21 * 864e5 },
  ],
};
export const ZERO_PROFILE: Profile = { level: 1, xp: 0, xpToNext: 100, wallMap: false, styles: { SLAB: 0, CRIMP: 0, OVERHANG: 0, COMPRESSION: 0, DYNAMIC: 0 }, titles: [], banners: [], faNames: [], faRights: [], history: [] };
export const WITH_RIGHTS: Profile = { ...PROGRESS, faRights: [{ climbId: 'f1', grade: 'V4', wall: 'Zone 7' }, { climbId: 'f2', grade: 'V6', wall: 'Portside' }] };

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

const GYM = readFileSync(new URL('./fixtures/sst-gym.json', import.meta.url), 'utf8');
/** GET /api/gyms/sst, a gym with the game on. The game rows (level, XP, ink, the territory line of a private session) show only when the gym says the game is on (K1b: off while unknown). */
export const mockGameOn = (page: Page) => page.route('**/api/gyms/sst', (r) => r.fulfill({ contentType: 'application/json', body: GYM }));

/** The Monday of this week, then 11 before it, as YYYY-MM-DD. */
export const MONDAYS = (() => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 12 }, (_, i) => {
    const m = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * (11 - i));
    return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
  });
})();

/** GET /api/me/weeks: 12 weeks ending this one. `sessionsIn(i)` is week i's session count (default: 0, 1, 2, 3 cycling, 2 this week). */
export const weeksFixture = (goal: number | null, sessionsIn: (i: number) => number = (i) => (i === 11 ? 2 : i % 4)) => ({
  goal,
  nextGoal: null,
  streak: 0,
  bestStreak: 3,
  weeks: MONDAYS.map((weekStart, i) => {
    const sessions = sessionsIn(i);
    return {
      weekStart,
      goal,
      sessions,
      met: goal === null ? sessions > 0 : sessions >= goal,
      sessionDays: Array.from({ length: sessions }, (_, k) => {
        const [y, m, d] = weekStart.split('-').map(Number) as [number, number, number];
        return { day: new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10), gym: 'sst', ascentIds: [`a${i}-${k}`] };
      }),
      sends: sessions * 3,
      flashes: sessions,
      hardest: null,
    };
  }),
});

/** No goal, no climbing: 12 empty weeks. */
export const NO_WEEKS = { ...weeksFixture(null, () => 0), bestStreak: 0 };

export const NO_DNA: Dna = { state: 'no_cap', cap: null, taggedSends: 0, style: null, top: [], skills: [], links: [], halves: [] };

/** Mocks /api/me, GET /api/me/profile and GET /api/me/dna. `me` null = signed out; a number = that HTTP error. */
export async function mockProfile(page: Page, me: typeof ME | null | number, profile: Profile | number = PROGRESS, dna: Dna | number = MADE_UP_DNA) {
  await page.route('**/api/me/dna', (r) => r.fulfill(typeof dna === 'number' ? json({ error: 'boom' }, dna) : json(dna)));
  // The app asks for the check-in when a signed-in climber opens it; unanswered, the preview server logs a 502.
  await page.route('**/api/checkin*', (r) => r.fulfill(json({ state: 'not_at_gym', day: '2026-12-04' })));
  // Tries and project flags (map), projects and progress (You) load for a signed-in climber; empty unless a spec routes its own.
  const pyramid = { sends: 0, flashes: 0, hardest: null, rows: [] };
  await page.route('**/api/me/climbs?*', (r) => r.fulfill(json({ climbs: {} })));
  await page.route('**/api/me/projects', (r) => r.fulfill(json({ open: [], sent: [], tries: 0 })));
  await page.route('**/api/me/lists', (r) => r.fulfill(json({ lists: [] })));
  await page.route('**/api/me/progress', (r) =>
    r.fulfill(json({ pyramid: { d30: pyramid, d90: pyramid, all: pyramid }, bests: { hardestSend: null, hardestFlash: null, sessionSends: null, weekRun: null }, currentRun: 0 })),
  );
  // The week's goal (You, and the tick moment's Week goal row): none set, so nothing shows unless a spec routes its own.
  await page.route('**/api/me/weeks', (r) => r.fulfill(json(NO_WEEKS)));
  // The wall sheet and session page ask whether beta is on; off unless a spec routes its own (beta.spec.ts).
  await page.route('**/api/beta/status', (r) => r.fulfill(json({ enabled: false })));
  await page.route('**/api/me?gym=*', (r) => r.fulfill(typeof me === 'number' ? json({ error: 'boom' }, me) : me ? json(me) : json({ error: 'unauthorized' }, 401)));
  await page.route('**/api/me/profile', (r) => r.fulfill(typeof profile === 'number' ? json({ error: 'boom' }, profile) : json(profile)));
}
