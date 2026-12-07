import type { Page } from '@playwright/test';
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
  await page.route('**/api/me/progress', (r) =>
    r.fulfill(json({ pyramid: { d30: pyramid, d90: pyramid, all: pyramid }, bests: { hardestSend: null, hardestFlash: null, sessionSends: null, weekRun: null }, currentRun: 0 })),
  );
  // The week's goal (You, and the tick moment's Week goal row): none set, so nothing shows unless a spec routes its own.
  await page.route('**/api/me/weeks', (r) => r.fulfill(json({ goal: null, nextGoal: null, streak: 0, bestStreak: 0, weeks: [] })));
  await page.route('**/api/me?gym=*', (r) => r.fulfill(typeof me === 'number' ? json({ error: 'boom' }, me) : me ? json(me) : json({ error: 'unauthorized' }, 401)));
  await page.route('**/api/me/profile', (r) => r.fulfill(typeof profile === 'number' ? json({ error: 'boom' }, profile) : json(profile)));
}
