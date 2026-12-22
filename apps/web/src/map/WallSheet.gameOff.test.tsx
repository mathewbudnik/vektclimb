import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { GymClimb, GymWall } from '@vekt/shared';

let mockGameOn = true;
let mockSignedIn = true;
let mockTier = 'V3';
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
    data: mockSignedIn ? { id: 'u1', crewId: null, profileComplete: true, tier: { tier: mockTier } } : undefined,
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

const { LogResultLine, hasLitMarks } = await import('./WallSheet');
const { WallSheet } = await import('./WallSheetView');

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

const shown = (extra: Record<string, unknown> = {}) => {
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
        {...extra}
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

  it('rows show the grade squircle and where the climb sits on the wall; the set date sits in the header once', () => {
    mockGameOn = false;
    const html = shown();
    expect(html).toContain('data-grade-squircle');
    expect(html).toMatch(/data-climb-location[^>]*>[^<]+ · 1st from left/);
    expect(html.match(/data-wall-set-date/g)).toHaveLength(1);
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

describe('WallSheet missing climb link', () => {
  it('shows for a signed-in climber with a finished profile, game on or off, and not signed out', () => {
    mockSignedIn = true;
    for (const on of [false, true]) {
      mockGameOn = on;
      expect(shown()).toContain('data-missing-climb');
    }
    mockGameOn = false;
    mockSignedIn = false;
    expect(shown()).not.toContain('data-missing-climb');
    mockSignedIn = true;
  });
});

describe('WallSheet with a filter', () => {
  const some = climbs.filter((c) => c.id === 'c6' || c.id === 'c1');
  it('order grade: rows run easiest to hardest, ungraded last, ties by wall spot', () => {
    mockGameOn = false;
    mockSignedIn = true;
    // grades by id: c0=5 c1=3 c2=1 c3=? c4=3 c5=5 c6=1 c7=?  spots: c7=0 ... c0=7
    expect(rowIds(shown({ order: 'grade' }))).toEqual(['c6', 'c2', 'c4', 'c1', 'c5', 'c0', 'c7', 'c3']);
    expect(rowIds(shown({ order: 'wall' }))).toEqual(['c7', 'c6', 'c5', 'c4', 'c3', 'c2', 'c1', 'c0']);
  });

  it('filtered: says "Showing 2 of 14 climbs" with a Clear filters button', () => {
    mockGameOn = false;
    const html = shown({ climbs: some, allCount: 14, filtered: true, onClearFilter: noop });
    expect(html).toContain('data-filter-line');
    expect(html).toContain('Showing 2 of 14 climbs');
    expect(html).toContain('data-clear-filters');
    expect(html).toContain('Clear filters');
    expect(rowIds(html)).toEqual(['c6', 'c1']);
  });

  it('not filtered: no filter line', () => {
    mockGameOn = false;
    const html = shown({ allCount: 8, filtered: false });
    expect(html).not.toContain('data-filter-line');
    expect(html).not.toContain('Clear filters');
  });

  it('the sent count counts the shown climbs', () => {
    mockGameOn = false;
    mockSignedIn = true;
    // c2 is sent, c6 and c1 are not
    expect(shown({ climbs: climbs.filter((c) => c.id === 'c2' || c.id === 'c6' || c.id === 'c1'), allCount: 8, filtered: true, onClearFilter: noop })).toContain('1 of 3 sent');
  });

  it('no matches: the list is replaced by the message and the same button', () => {
    mockGameOn = false;
    const html = shown({ climbs: [], allCount: 14, filtered: true, onClearFilter: noop });
    expect(html).toContain('No climbs match your filters');
    expect(html).toContain('Showing 0 of 14 climbs');
    expect(html.match(/Clear filters/g)).toHaveLength(1);
    expect(html).not.toContain('data-climbs=');
  });

  it('game off: no XP, territory, tier or holder words in the filter copy', () => {
    mockGameOn = false;
    const html = shown({ climbs: [], allCount: 14, filtered: true, onClearFilter: noop }).replace(/<[^>]+>/g, ' ');
    expect(html).not.toMatch(/\b(XP|territory|tier|holder|holds)\b/i);
  });

  it('game on: tier groups still apply to the filtered rows, and order sorts inside each group', () => {
    mockGameOn = true;
    const html = shown({ climbs: climbs.filter((c) => c.id !== 'c4'), allCount: 8, filtered: true, order: 'grade', onClearFilter: noop });
    expect(html).toContain('data-climbs="mine"');
    expect(html).toContain('data-climbs="harder"');
    expect(rowIds(html).slice(0, 1)).toEqual(['c1']); // the only V3 left
    expect(html).toContain('Showing 7 of 8 climbs');
    mockGameOn = true;
  });

  it('game on: a filter that empties your tier group says none match, not that the wall has none', () => {
    mockGameOn = true;
    mockSignedIn = true;
    const onlyHard = climbs.filter((c) => c.gradeNumeric === 5);
    const filteredHtml = shown({ climbs: onlyHard, allClimbs: climbs, allCount: 8, filtered: true, onClearFilter: noop });
    expect(filteredHtml).not.toContain('climbs on this wall right now');
    expect(filteredHtml).toContain('None match your filters');
    // Unfiltered, a tier with no climbs still says so.
    expect(shown({ climbs: onlyHard, allClimbs: onlyHard, allCount: 2, filtered: false })).toContain('climbs on this wall right now');
  });

  it('Unsent only: "n of m sent" reads the progress climbs, while the list keeps the unsent ones', () => {
    mockGameOn = false;
    mockSignedIn = true;
    // c2 is sent; the list shows c6 and c1 (unsent), progress is all three of the wall's matching climbs.
    const html = shown({ climbs: some, progressClimbs: climbs.filter((c) => c.id === 'c2' || c.id === 'c6' || c.id === 'c1'), allCount: 14, filtered: true, onClearFilter: noop });
    expect(html).toContain('1 of 3 sent');
    expect(html).toContain('Showing 2 of 14 climbs');
    expect(rowIds(html)).toEqual(['c6', 'c1']);
  });

  it('game on: the stand-in tier reads the whole wall, not the filtered rows', () => {
    mockGameOn = true;
    mockSignedIn = true;
    const onlyEasy = climbs.filter((c) => c.gradeNumeric === 1);
    // Real tier names here: the stand-in rule works on the engine's tier order.
    mockTier = 'CORE';
    const realBands = [{ tier: 'BASE', min: 0, max: 2 }, { tier: 'CORE', min: 3, max: 4 }, { tier: 'PRIME', min: 5, max: 6 }];
    const base = { climbs: onlyEasy, allCount: 8, filtered: true, onClearFilter: noop, bands: realBands };
    // The whole wall has V3 climbs, so the filter hiding them must not bring the stand-in line in.
    expect(shown({ ...base, allClimbs: climbs })).not.toContain('data-stand-in');
    // A wall that really has nothing at V3 shows it (allClimbs omitted: the list stands for the wall).
    expect(shown(base)).toContain('data-stand-in');
    mockTier = 'V3';
  });

  it('a wall with no climbs at all uses the normal empty state, not the no-match message', () => {
    mockGameOn = false;
    mockSignedIn = true;
    const html = shown({ climbs: [], allCount: 0, filtered: true, onClearFilter: noop });
    expect(html).not.toContain('No climbs match your filters');
  });

  it('no matches: the "0 of 0 sent" line is hidden', () => {
    mockGameOn = false;
    mockSignedIn = true;
    const html = shown({ climbs: [], allCount: 14, filtered: true, onClearFilter: noop });
    expect(html).not.toContain('data-sent-count');
    expect(html).toContain('Showing 0 of 14 climbs');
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
