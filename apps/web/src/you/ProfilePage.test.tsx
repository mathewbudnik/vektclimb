import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_GYM, type ClimberProfile, type Me, type PlayerSession, type Profile, type Progress, type Pyramid, type Sessions } from '@vekt/shared';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { climberKey } from '../climber/api';
import { ClimberView } from '../climber/ClimberScreen';
import { SheetContext } from '../design/sheetContext';
import { PROGRESS_KEY } from '../profile/progress/useProgress';
import { PROFILE_KEY } from '../profile/useProfile';
import { ME_KEY } from '../session';
import { SESSIONS_KEY } from '../sessions/useSessions';
import { FIRST_SESSIONS, ProfileBody, ProfileHeader } from './ProfilePage';

vi.mock('../gym/useGameOn', () => ({ useGameOn: () => true }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-15T18:00:00Z')); // a Tuesday afternoon in Houston
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const ME = { id: 'u-me', displayName: 'Mathew', profileComplete: true, crewId: null } as Me;

const pyr = (over: Partial<Pyramid> = {}): Pyramid => ({ sends: 0, flashes: 0, hardest: null, rows: [], ...over });
const ALL = pyr({ sends: 41, flashes: 12, hardest: 6, rows: [6, 5, 4, 3, 2, 1, 0].map((g) => ({ grade: g, sends: g === 6 ? 2 : 7 - Math.abs(g - 3), flashes: g < 3 ? 2 : 1 })) });
const best = (value: number, day: string) => ({ value, previous: null, ascentId: 'x', at: 0, gym: 'sst' as const, day });
const PROGRESS: Progress = {
  pyramid: { d30: pyr(), d90: pyr(), all: ALL },
  bests: { hardestSend: best(6, '2026-11-03'), hardestFlash: best(4, '2026-10-21'), sessionSends: null, weekRun: null },
  currentRun: 2,
  wallsSent: [
    { gym: 'sst', wall: 'Comp Wall 15' },
    { gym: 'sst', wall: 'Hummingbird 6' },
  ],
};
const session = (day: string, sends: number): PlayerSession => ({
  gym: 'sst',
  day,
  start: 0,
  end: 0,
  sends,
  flashes: 1,
  scored: sends,
  xp: 0,
  walls: [],
  climbs: [{ ascentId: `a-${day}`, at: 0, grade: 'V5', hold: 'Blue', wall: 'Pearl', flash: true, scored: true, reason: null }],
});
const SESSIONS: Sessions = {
  sessions: ['2026-12-14', '2026-12-10', '2026-12-03', '2026-11-28', '2026-11-20', '2026-11-12', '2026-11-05'].map((d, i) => session(d, i + 2)),
  weeks: [3, 0, 5, 8, 2, 6, 4, 2].map((sends, i) => ({ weekStart: `2026-10-${String(26 + i).padStart(2, '0')}`, sends })),
};

const client = (me: Me | null = ME) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData([...ME_KEY, DEFAULT_GYM], me);
  return qc;
};
const render = (node: ReactNode, qc: QueryClient) => renderToStaticMarkup(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
/** The session list's links, as SheetPages passes them (Show all not opened yet). */
const NAV = { onSession: () => {}, allSessions: false, onShowAll: () => {} };

describe('my profile', () => {
  const full = () => {
    const qc = client();
    qc.setQueryData(PROGRESS_KEY, PROGRESS);
    qc.setQueryData(SESSIONS_KEY, SESSIONS);
    return qc;
  };

  it('shows the three numbers, the weeks, the DNA frame, stats, grades and sessions', () => {
    const html = render(<ProfileBody {...NAV} />, full());
    const t = text(html);
    // Sends this month: the Dec 14, 10 and 3 sessions (2 + 3 + 4).
    expect(html).toMatch(/data-profile-stat="month"[^>]*><div class="type-number[^"]*">9</);
    expect(html).toMatch(/data-profile-stat="hardest"[^>]*><div class="type-number[^"]*">V6</);
    expect(html).toMatch(/data-profile-stat="walls"[^>]*><div class="type-number[^"]*">2</);
    expect(t).toContain('Last 8 weeks 2 this week');
    expect(html).toContain('data-helix-frame');
    expect(t).toContain('Stats All time');
    expect(t).toContain('Sends 41');
    expect(t).toContain('Hardest send First sent Nov 3 · Silver Street V6');
    expect(t).toContain('Next step V6 · 2 of 5 sends');
    expect(html).toContain('data-row="grade-0"');
    expect(t).toContain('Sessions Last 12 weeks');
    expect(t).toContain('Mon, Dec 14 Silver Street · 2 sends, 1 flash V5');
  });

  it(`lists the first ${FIRST_SESSIONS} sessions, then a row for all of them`, () => {
    const html = render(<ProfileBody {...NAV} />, full());
    expect([...html.matchAll(/data-row="session-([^"]+)"/g)].map((m) => m[1])).toHaveLength(FIRST_SESSIONS);
    expect(html).toContain('data-row="session-u-me:sst:2026-12-14"');
    expect(text(html)).toContain('Show all 7 sessions');
  });

  it('lists every session, with no Show all row, on a page where Show all was opened', () => {
    const html = render(<ProfileBody {...NAV} allSessions />, full());
    expect([...html.matchAll(/data-row="session-([^"]+)"/g)]).toHaveLength(7);
    expect(html).not.toContain('data-row="sessions-all"');
  });

  it('leads nowhere parked: no trophies, divisions or crew', () => {
    const t = text(render(<ProfileBody {...NAV} />, full()));
    for (const word of ['Trophies', 'Divisions', 'Crew', 'Inbox', 'Settings']) expect(t).not.toContain(word);
  });

  it('asks a signed-out climber to sign in, and someone without a profile to finish it', () => {
    expect(text(render(<ProfileBody {...NAV} />, client(null)))).toContain('Sign in to see your sends, your weeks and your Climber DNA. Sign in');
    const half = text(render(<ProfileBody {...NAV} />, client({ ...ME, profileComplete: false })));
    expect(half).toContain('Finish your profile to see your sends. Finish profile');
  });

  it('says it is reading while progress and sessions load', () => {
    const t = text(render(<ProfileBody {...NAV} />, client()));
    expect(t).toContain('Reading your progress.');
    expect(t).toContain('Reading your sessions.');
    expect(t).toContain('– Sends this month');
  });

  it('puts the name, gym, level and XP bar in the header', () => {
    const qc = client();
    qc.setQueryData(PROFILE_KEY, { level: 7, xp: 4420, xpToNext: 480, titles: ['SLAB II'] } as Profile);
    const html = render(<ProfileHeader collapsed={false} onClose={() => {}} />, qc);
    const t = text(html);
    // The You sheet's header (R7, mapfirst/YouSheet.tsx): the name as a title (800) at 20 px, so You and Profile read as one header.
    expect(html).toMatch(/<h2 class="type-title truncate text-\[20px\] leading-tight">Mathew<\/h2>/);
    expect(t).toContain('Silver Street');
    expect(html).toContain('data-profile-level="7"');
    expect(t).toContain('Level 7 480 XP to level 8');
    expect(html).toContain('aria-valuenow="63"'); // 820 of 1,300
    expect(t).not.toContain('SLAB'); // titles are removed for now
    expect(html).toContain('data-control="close"');
    expect(html).not.toContain('data-control="back"');
  });

  it('shows the first letter of the name, and the person icon instead of a letter when signed out', () => {
    expect(render(<ProfileHeader collapsed={false} onClose={() => {}} />, client())).toMatch(/rounded-full[^"]*font-semibold">M<\/span>/);
    const out = render(<ProfileHeader collapsed={false} onClose={() => {}} />, client(null));
    expect(out).toMatch(/rounded-full[^"]*font-semibold"><svg/);
    expect(out).toMatch(/<h2 class="type-title truncate text-\[20px\] leading-tight">You<\/h2>/);
  });

  it('folds the level row away when the page has scrolled', () => {
    const qc = client();
    qc.setQueryData(PROFILE_KEY, { level: 7, xp: 4420, xpToNext: 480, titles: [] } as unknown as Profile);
    expect(render(<ProfileHeader collapsed onClose={() => {}} />, qc)).toContain('data-collapsed="true"');
  });
});

describe("another climber's profile", () => {
  const lena = (over: Partial<ClimberProfile> = {}): ClimberProfile => ({
    userId: 'u-lena',
    name: 'Lena K.',
    own: false,
    privateAccount: false,
    followable: true,
    following: false,
    climbing: {
      hardest: 6,
      hardestFlash: 4,
      pyramid: { d30: pyr(), d90: pyr(), all: ALL },
      sessions: [{ id: 'u-lena:sst:2026-12-01', gym: 'sst', day: '2026-12-01', sends: 4, flashes: 1, hardest: 'V5' }],
    },
    ...over,
  });
  const withLena = (p: ClimberProfile | null) => {
    const qc = client();
    qc.setQueryData(climberKey('u-lena'), p);
    return qc;
  };

  it('has a filled Follow, their numbers, grades and recent sessions; no level, chart or DNA', () => {
    const html = render(<ProfileBody userId="u-lena" {...NAV} />, withLena(lena()));
    const t = text(html);
    expect(html).toMatch(/data-control="follow"[^>]*class="vekt-glass vekt-glass-fill/);
    expect(t).toContain('Follow');
    expect(t).toContain('41 Sends V6 Hardest V4 Best flash');
    expect(t).toContain('Recent sessions');
    expect(html).toContain('data-row="session-u-lena:sst:2026-12-01"');
    expect(html).not.toContain('data-helix-frame');
    expect(html).not.toContain('data-profile-chart');
  });

  it('shows Following as plain glass with a check once followed', () => {
    const html = render(<ProfileBody userId="u-lena" {...NAV} />, withLena(lena({ following: true })));
    expect(html).toMatch(/data-control="follow"[^>]*class="vekt-glass  /);
    expect(text(html)).toContain('Following');
  });

  it('says a private account is private, and a missing one is not available', () => {
    expect(text(render(<ProfileBody userId="u-lena" {...NAV} />, withLena(lena({ privateAccount: true, climbing: null }))))).toContain('This account is private.');
    expect(text(render(<ProfileBody userId="u-lena" {...NAV} />, withLena(null)))).toContain("This climber isn't available.");
  });

  it('puts their name and where they last climbed in the header, with Back when pushed', () => {
    const html = render(<ProfileHeader userId="u-lena" collapsed={false} onBack={() => {}} onClose={() => {}} />, withLena(lena()));
    expect(text(html)).toContain('Lena K. Last climbed Dec 1 at Silver Street');
    expect(html).toContain('data-control="back"');
    expect(html).not.toContain('data-profile-level');
  });

  it('is my own profile when the id is mine', () => {
    const qc = client();
    qc.setQueryData(PROGRESS_KEY, PROGRESS);
    qc.setQueryData(SESSIONS_KEY, SESSIONS);
    expect(render(<ProfileBody userId="u-me" {...NAV} />, qc)).toContain('data-profile-page="me"');
  });
});

describe('the old climber page inside a sheet', () => {
  const ready = { status: 'ready', profile: { userId: 'u-lena', name: 'Lena K.', own: false, privateAccount: false, followable: true, following: false, climbing: null } } as const;
  const view = (inSheet: boolean) =>
    render(
      <SheetContext.Provider value={{ inSheet, close: () => {} }}>
        <ClimberView state={ready} onRetry={() => {}} go={() => {}} back={<button type="button">Back</button>} />
      </SheetContext.Provider>,
      client(),
    );

  it('drops the app bar and back button in a sheet', () => {
    const html = view(true);
    expect(html).not.toContain('grid-cols-[3rem_1fr_3rem]'); // the Frame's app bar
    expect(html).not.toContain('>Back<');
    expect(html).toContain('data-climber-page="u-lena"');
  });

  it('keeps them outside one', () => {
    const html = view(false);
    expect(html).toContain('grid-cols-[3rem_1fr_3rem]');
    expect(html).toContain('>Back<');
  });
});
