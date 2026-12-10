import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { GymClimb, GymWall } from '@vekt/shared';

let mockGameOn = true;
let mockSignedIn = true;
let mockSent: Set<string> | undefined = new Set(['c0', 'c2', 'c5']);
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => mockGameOn }));

const noop = () => {};
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => noop,
  useRouter: () => ({ state: { location: { pathname: '/', search: {} } }, navigate: noop }),
  useRouterState: () => null,
  Link: ({ children }: { children: unknown }) => <a>{children as never}</a>,
}));
vi.mock('../gym/GymContext', () => ({ useGym: () => ({ slug: 'sst', info: { name: 'Silver Street' }, setGym: noop }) }));
vi.mock('../session', () => ({
  useMe: () => ({
    isPending: false,
    isSuccess: true,
    data: mockSignedIn ? { id: 'u1', crewId: null, profileComplete: true, tier: { tier: 'V3' } } : undefined,
  }),
}));
vi.mock('../sent/useSent', () => ({ useSent: () => ({ data: mockSent }) }));
vi.mock('../safety/useNameFor', () => ({
  useNameFor: () => (_id: string, name: string) => name,
  useMyReports: () => ({ player: new Set(), fa: new Set() }),
}));
vi.mock('../safety/PersonMenu', () => ({ PersonMenu: () => <i data-holder-menu />, ReportMenu: () => null }));
vi.mock('../log/useLogQueue', () => ({ useLogQueue: () => ({ log: noop }), cachedFix: () => null, getFix: async () => null }));
vi.mock('../log/CheckInStatus', () => ({ CheckInStatus: () => <i data-checkin-status />, useCheckIn: () => ({ state: null, closed: noop }) }));
vi.mock('../projects/useClimbState', () => ({
  MY_CLIMBS_KEY: ['my-climbs'],
  useClimbState: () => ({ data: undefined }),
  useTry: () => ({ mutate: noop }),
  useProjectToggle: () => ({ mutate: noop }),
}));
vi.mock('../beta/useBeta', () => ({ useBetaStatus: () => ({ enabled: false }), useBetaCounts: () => ({ data: undefined }) }));
vi.mock('../beta/BetaStrip', () => ({ BetaStrip: () => null }));
vi.mock('../profile/useProfile', () => ({ useProfile: () => ({ data: undefined }) }));
vi.mock('./useRecaps', () => ({ useRecaps: () => ({ data: undefined }) }));

const { WallSheet, LogResultLine, hasLitMarks } = await import('./WallSheet');

let mockSetStatus = 'turf';
const wallNow = () => ({ id: 'w1', name: 'Wall 1', setStatus: mockSetStatus, setStartedAt: null, freshProgress: 0, freshTarget: null }) as unknown as GymWall;
// Grades V3 (own tier), V5 (harder), V1 and ungraded (easier), set out of wall order on purpose.
const grades: (number | null)[] = [5, 3, 1, null, 3, 5, 1, null];
const climbs = grades.map((g, i) => ({
  id: `c${i}`, wallId: 'w1', setId: 's', grade: g === null ? 'V?' : `V${g}`, gradeNumeric: g, holdColor: '#ff0000', holdColor2: null,
  spatialIndex: 7 - i, isFeature: false, faName: null, scout: { scouts: 0, lockedAt: null, canScout: true },
})) as unknown as GymClimb[];
const bands = [
  { tier: 'BASE', min: 0, max: 2 },
  { tier: 'V3', min: 3, max: 4 },
  { tier: 'V5', min: 5, max: 6 },
] as never;
const layer = {
  key: 'wall:w1', unit: 'w1', unitKind: 'wall', holder: { userId: 'u9', displayName: 'Rival', ink: 'teal' },
  standings: [{ userId: 'u9', displayName: 'Rival', live: 9, ink: 'teal' }, { userId: 'u1', displayName: 'Me', live: 4, ink: 'teal' }],
} as never;

const shown = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <WallSheet
        wall={wallNow()}
        climbs={climbs}
        layer={layer}
        area={{ name: 'Zones 6–12', line: 'Holds the area' }}
        bounties={[{ kind: 'hold' }, { kind: 'climb', climbId: 'c1' }] as never}
        bands={bands}
        perSend={3}
        viewer={{ userId: 'u1', sideId: 'u1', crewUserIds: new Set(), inks: {} } as never}
        picked={null}
        onPick={noop}
        onClose={noop}
        onPayoff={noop}
      />
    </QueryClientProvider>,
  );
};
const rowIds = (html: string) => [...html.matchAll(/data-climb="(c\d)"/g)].map((m) => m[1]);

describe('WallSheet with the game off', () => {
  it('game off: one list of every climb, left to right, no tier headings', () => {
    mockGameOn = false;
    mockSignedIn = true;
    const html = shown();
    expect(html).toContain('aria-label="Climbs, left to right on the wall"');
    expect(html.match(/<ul aria-label="[^"]*" data-climbs/g)).toHaveLength(1);
    expect(rowIds(html)).toEqual(['c7', 'c6', 'c5', 'c4', 'c3', 'c2', 'c1', 'c0']);
    expect(html).not.toContain('Harder than');
    expect(html).not.toContain('Easier and ungraded');
    expect(html).not.toContain('data-more-climbs');
  });

  it('game off: no race sentence, duel bar or holder', () => {
    mockGameOn = false;
    const html = shown();
    for (const marker of ['data-race', 'data-segment-duel', 'data-holder-menu', 'data-stand-in', 'data-bounty-hold', 'data-climb-bounty', 'data-area-line']) {
      expect(html).not.toContain(marker);
    }
    expect(html).not.toContain('Open. One send takes it');
    expect(html).not.toContain('This month');
  });

  it('game off: a sent climb shows a Sent mark', () => {
    mockGameOn = false;
    const html = shown();
    const row = (id: string) => html.split(`data-climb="${id}"`)[1]!.split('</li>')[0]!;
    expect(row('c2')).toMatch(/data-climb-sent-mark[^>]*text-fg-muted[^>]*>Sent</);
    expect(row('c1')).not.toContain('data-climb-sent-mark');
  });

  it('game off: the header reads "3 of 8 sent"', () => {
    mockGameOn = false;
    mockSignedIn = true;
    expect(shown()).toContain('3 of 8 sent');
    mockSignedIn = false;
    expect(shown()).not.toContain('of 8 sent');
    mockSignedIn = true;
  });

  it('game off: no check-in status in the sheet', () => {
    mockGameOn = false;
    expect(shown()).not.toContain('data-checkin-status');
    mockGameOn = true;
    expect(shown()).toContain('data-checkin-status');
  });

  it('game off: no "FA open" on a fresh wall; game on still shows it', () => {
    mockSetStatus = 'fresh';
    mockGameOn = false;
    expect(shown()).not.toContain('data-climb-fa');
    mockGameOn = true;
    expect(shown()).toContain('data-climb-fa');
    mockSetStatus = 'turf';
  });

  it('game off: no "of N sent" count while the sent list loads', () => {
    mockGameOn = false;
    mockSent = undefined;
    expect(shown()).not.toContain('data-sent-count');
    mockSent = new Set(['c0', 'c2', 'c5']);
    expect(shown()).toContain('data-sent-count');
  });

  it('game on: tier groups are unchanged', () => {
    mockGameOn = true;
    const html = shown();
    expect(html).toContain('data-climbs="mine"');
    expect(html).toContain('data-climbs="harder"');
    expect(html).toContain('Harder than V3');
    expect(html).toContain('data-more-climbs');
    expect(html).toContain('data-race');
    expect(html).toContain('This month');
    expect(html).not.toContain('data-climb-sent-mark');
    expect(html).not.toContain('of 8 sent');
  });
});

describe('the result line after logging', () => {
  const acc = (id: string) => ({ clientId: id, climbId: id, counts: false, reason: 'game_off', xp: 0 });
  const synced = { sends: 3, xp: 0, state: 'saved', outcome: { status: 'synced', accepted: [acc('a'), acc('b'), acc('c')], rejected: [] } } as never;
  const queued = { sends: 3, xp: 0, state: 'queued', outcome: { status: 'queued' } } as never;
  const line = (result: never) => renderToStaticMarkup(<LogResultLine result={result} gameOn={mockGameOn} />);

  it('game off: logging 3 shows "Logged 3" as a status line, with no XP', () => {
    mockGameOn = false;
    const html = line(synced);
    expect(html).toContain('role="status"');
    expect(html).toContain('Logged 3');
    expect(html).not.toContain('XP');
  });

  it('game off: a queued (offline) log keeps the sheet\'s queued text', () => {
    mockGameOn = false;
    const html = line(queued);
    expect(html).toContain('3 sent, queued');
    expect(html).not.toContain('Logged');
  });

  it('game on: the line is unchanged', () => {
    mockGameOn = true;
    const html = line({ ...(synced as object), xp: 40 } as never);
    expect(html).toContain('+40 XP');
    expect(html).toContain('3 sent, saved');
    expect(html).not.toContain('Logged 3');
  });
});

describe('climb page chevrons', () => {
  it('are hidden while any mark is lit, since leaving for the page would drop the marks', () => {
    expect(hasLitMarks({})).toBe(false);
    expect(hasLitMarks({ c1: 'idle' })).toBe(false);
    expect(hasLitMarks({ c1: 'idle', c2: 'sent' })).toBe(true);
    expect(hasLitMarks({ c3: 'flash' })).toBe(true);
  });
});
