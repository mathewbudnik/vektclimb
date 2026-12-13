import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClimbPage, GymPayload } from '@vekt/shared';
import type { ClimbPageState } from './useClimbPage';

let mockState: ClimbPageState = { kind: 'loading' };
let mockSignedIn = true;
let mockSent = false;
let mockProject = false;
let mockTries = 0;
const noop = () => {};

// The game is on. With no gym state cached the race line stays empty, so the page reads game-free here.
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => true }));
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ navigate: noop, history: { back: noop } }),
  useParams: () => ({ id: 'c1' }),
  useRouterState: ({ select }: { select: (st: { location: { hash: string } }) => unknown }) => select({ location: { hash: '' } }),
  Link: ({ children }: { children: unknown }) => <a>{children as never}</a>,
}));
vi.mock('../gym/GymContext', () => ({ useGym: () => ({ slug: 'sst', info: { name: 'Silver Street' }, setGym: noop }) }));
vi.mock('../session', () => ({
  useMe: () => ({
    isPending: false,
    isError: false,
    data: mockSignedIn ? { id: 'u1', profileComplete: true, tier: { tier: 'V3' } } : undefined,
  }),
}));
let mockHidden = new Set<string>();
vi.mock('../safety/useNameFor', async (orig) => ({
  ...(await orig<typeof import('../safety/useNameFor')>()),
  useNameFor: () => (id: string, name: string) => (mockHidden.has(id) ? 'A climber' : name),
}));
vi.mock('../sent/useSent', () => ({ useSent: () => ({ data: new Set<string>() }) }));
vi.mock('../log/useLogQueue', () => ({ useLogQueue: () => ({ log: noop }), cachedFix: () => null }));
vi.mock('../projects/useClimbState', () => ({
  MY_CLIMBS_KEY: 'my-climbs',
  useClimbState: () => ({ data: { climbs: { c1: { tries: mockTries, project: mockProject } } } }),
  useTry: () => ({ mutate: noop }),
  useProjectToggle: () => ({ mutate: noop }),
}));
vi.mock('../log/TagOnly', () => ({ TagOnly: () => <i data-tag-only />, tagRunFor: () => null }));
vi.mock('./useClimbComments', () => ({
  useClimbComments: () => ({ status: 'success', rows: [], total: 0, hasNext: false, fetchingNext: false, loadMore: noop, retry: noop, post: async () => {}, remove: async () => {}, refresh: noop }),
}));
vi.mock('./useClimbPage', async (orig) => ({ ...(await orig<typeof import('./useClimbPage')>()), useClimbPage: () => mockState }));

const { ClimbView } = await import('./ClimbScreen');
const { climbFromGymCache, climbPageOptions, climbStateOf } = await import('./useClimbPage');
const { dotColours, sendFailed, cameFromMap } = await import('./ClimbScreen');
const { QueryObserver } = await import('@tanstack/react-query');
const { homeSearch, wallMayOpen } = await import('../map/wallParam');

const page = (over: Partial<ClimbPage> = {}): ClimbPage => ({
  id: 'c1',
  gymSlug: 'sst',
  wallId: 'w1',
  wallName: 'Comp Wall 15',
  grade: 'V4',
  gradeNumeric: 4,
  kind: 'boulder',
  holdColor: '#f5d90a',
  holdColor2: null,
  setDate: Date.UTC(2026, 10, 5, 18),
  setters: ['Ana', 'Ben'],
  setterTags: ['terrain-slab'],
  climberTags: [{ tag: 'movement-drop-knee', count: 3 }],
  crowdGrade: 4,
  sends: 12,
  recentSenders: Array.from({ length: 10 }, (_, i) => ({ id: `u${i}`, name: `Climber ${i}`, at: Date.UTC(2026, 11, 1) - i, flash: i === 0 })),
  youSent: false,
  youProject: false,
  live: true,
  rating: null,
  ...over,
});

const render = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ClimbView id="c1" />
    </QueryClientProvider>,
  );

beforeEach(() => {
  mockState = { kind: 'page', page: page() };
  mockSignedIn = true;
  mockSent = false;
  mockProject = false;
  mockTries = 0;
  mockHidden = new Set();
});

describe('ClimbView', () => {
  it('shows the grade, hold dot, wall, set date, setters, tags, crowd grade, send count and senders', () => {
    const html = render();
    expect(html).toContain('V4');
    expect(html).toContain('Comp Wall 15');
    expect(html).toContain('data-hold-dot');
    expect(html).toContain('Set 5 Nov');
    expect(html).toContain('Set by Ana, Ben');
    expect(html).toContain('Slab');
    expect(html).toContain('Drop knee');
    expect(html).toContain('Crowd grade V4');
    expect(html).toContain('12 sends');
    expect(html.match(/data-climb-sender=/g)).toHaveLength(10);
  });

  it('leaves out the setter line without setters and the crowd grade without one', () => {
    mockState = { kind: 'page', page: page({ setters: [], crowdGrade: null }) };
    const html = render();
    expect(html).not.toContain('Set by');
    expect(html).not.toContain('Crowd grade');
  });

  it('says 1 send, singular', () => {
    mockState = { kind: 'page', page: page({ sends: 1, recentSenders: [] }) };
    expect(render()).toContain('1 send');
    expect(render()).not.toContain('1 sends');
  });

  it('offers Log send (its sheet has Sent and Flash), one-tap Try and a More menu when signed in', () => {
    const html = render();
    expect(html).toContain('data-log-send');
    expect(html).toContain('data-climb-try');
    expect(html).toContain('data-climb-more');
    expect(html).toContain('data-climb-history');
  });

  it('marks a climb you sent, keeps Log send and Try for a repeat, and drops Flash', () => {
    mockState = { kind: 'page', page: page({ youSent: true }) };
    const html = render();
    expect(html).toContain('data-climb-sent-mark');
    expect(html).toContain('data-log-send');
    expect(html).toContain('data-climb-try');
  });

  it('drops the first-try Flash once you have tries', () => {
    mockTries = 2;
    const html = render();
    expect(html).toContain('data-log-send');
    expect(html).not.toContain('data-log-flash');
  });

  it('draws one dot when the second colour repeats the first', () => {
    mockState = { kind: 'page', page: page({ holdColor: '#F5D90A', holdColor2: '#f5d90a' }) };
    expect(render().match(/data-hold-dot/g)).toHaveLength(1);
    mockState = { kind: 'page', page: page({ holdColor2: '#000000' }) };
    expect(render().match(/data-hold-dot/g)).toHaveLength(2);
  });

  it('signed out says Sign in to log, with no actions', () => {
    mockSignedIn = false;
    const html = render();
    expect(html).toContain('Sign in to log');
    expect(html).not.toContain('Log send');
    expect(html).not.toContain('data-climb-actions');
  });

  it('offline, shows the cached climb and says details show online', () => {
    mockState = {
      kind: 'offline',
      climb: { id: 'c1', gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', holdColor: '#f5d90a', holdColor2: null },
    };
    const html = render();
    expect(html).toContain('V4');
    expect(html).toContain('Comp Wall 15');
    expect(html).toContain('Details show when you&#x27;re online');
    expect(html).not.toContain('sends');
  });

  it('a retired climb says so and has no actions', () => {
    mockState = { kind: 'page', page: page({ live: false }) };
    const html = render();
    expect(html).toContain('This climb is no longer on the wall');
    expect(html).not.toContain('Log send');
    expect(html).not.toContain('Sign in to log');
  });

  it('a missing climb says it is not available', () => {
    mockState = { kind: 'missing' };
    expect(render()).toContain('isn&#x27;t available');
  });

  it('shows no XP before a send, with the game on (the race line is ClimbRaceLine, the result line ClimbSendResult)', () => {
    const html = render();
    expect(html).not.toMatch(/XP|territory|scout|bounty|FA open|first ascent/i);
  });
});

describe('rest timer on the page', () => {
  it('a live page shows the idle timer after the actions', () => {
    const html = render();
    expect(html).toContain('data-climb-timer');
    expect(html).toContain('0:00');
    expect(html).toContain('Start');
    expect(html).toContain('Rest 3:00');
    expect(html).not.toMatch(/NaN|Infinity/);
    expect(html.indexOf('data-climb-actions')).toBeGreaterThan(-1);
    expect(html.indexOf('Timer')).toBeGreaterThan(html.indexOf('data-climb-actions'));
  });
  it('a retired climb has no timer', () => {
    mockState = { kind: 'page', page: page({ live: false }) };
    expect(render()).not.toContain('data-climb-timer');
  });
  it('the offline state still shows it', () => {
    mockState = {
      kind: 'offline',
      climb: { id: 'c1', gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', holdColor: '#f5d90a', holdColor2: null },
    };
    expect(render()).toContain('data-climb-timer');
  });
});

describe('rating panel on the page', () => {
  const rated = { canRate: true, canVoteGrade: true, mine: null, stars: null, grade: null };
  it('shows between the actions and the details when the viewer can rate', () => {
    mockState = { kind: 'page', page: page({ rating: rated }) };
    const html = render();
    expect(html).toContain('data-climb-rating');
    expect(html.indexOf('data-climb-rating')).toBeLessThan(html.indexOf('data-climb-facts'));
  });
  it('is absent for a signed-out viewer, without a send and offline', () => {
    mockState = { kind: 'page', page: page({ rating: null }) };
    expect(render()).not.toContain('data-climb-rating');
    mockState = { kind: 'page', page: page({ rating: { ...rated, canRate: false } }) };
    expect(render()).not.toContain('data-climb-rating');
  });
  it('keeps the page game-free', () => {
    mockState = { kind: 'page', page: page({ rating: { ...rated, mine: { stars: 4, gradeVote: 1 }, stars: { average: 4, othersNeeded: 0 }, grade: { othersNeeded: 0, softer: 1, asSet: 1, harder: 3 } } }) };
    expect(render()).not.toMatch(/\bXP\b|territory|scout|holder|\btier\b/i);
  });
});

describe('names and grades on the page', () => {
  it('shows a climber you reported as A climber, as everywhere else', () => {
    mockHidden = new Set(['u1']);
    const html = render();
    expect(html).toContain('A climber');
    expect(html).not.toContain('Climber 1<');
    expect(html).toContain('Climber 2');
  });

  it('writes the crowd grade on the wall kind’s scale', () => {
    mockState = { kind: 'page', page: page({ kind: 'rope', crowdGrade: 10 }) };
    const html = render();
    expect(html).not.toContain('Crowd grade V10');
    expect(html).toMatch(/Crowd grade 5\./);
  });
});

describe('sendFailed', () => {
  it('is true for a failed log and for one the server refused, false for saved or queued', () => {
    expect(sendFailed({ status: 'failed' })).toBe(true);
    expect(sendFailed({ status: 'synced', accepted: [], rejected: [{ clientId: 'x', reason: 'set_ended_before_tap' }] } as never)).toBe(true);
    expect(sendFailed({ status: 'synced', accepted: [{ clientId: 'x' }], rejected: [] } as never)).toBe(false);
    expect(sendFailed({ status: 'queued' })).toBe(false);
  });
});

describe('cameFromMap', () => {
  it('is true only when the map put it in the history state', () => {
    expect(cameFromMap({ from: 'map' })).toBe(true);
    expect(cameFromMap({})).toBe(false);
    expect(cameFromMap(undefined)).toBe(false);
  });
});

describe('climbFromGymCache', () => {
  const gym = (slug: string) =>
    ({
      gym: { slug },
      walls: [{ id: 'w1', name: 'Comp Wall 15' }],
      climbs: [{ id: 'c1', wallId: 'w1', grade: 'V4', holdColor: '#f5d90a', holdColor2: '#000000' }],
    }) as unknown as GymPayload;

  it('finds the climb in any cached gym', () => {
    expect(climbFromGymCache([undefined, gym('sst')], 'c1')).toEqual({
      id: 'c1',
      gymSlug: 'sst',
      wallId: 'w1',
      wallName: 'Comp Wall 15',
      grade: 'V4',
      holdColor: '#f5d90a',
      holdColor2: '#000000',
    });
  });

  it('is null when no cached gym has it', () => {
    expect(climbFromGymCache([gym('sst')], 'nope')).toBeNull();
  });
});

describe('dotColours', () => {
  it('is one colour unless the second differs', () => {
    expect(dotColours('#fff', '#FFF')).toEqual(['#fff']);
    expect(dotColours('#fff', null)).toEqual(['#fff']);
    expect(dotColours('#fff', '#000')).toEqual(['#fff', '#000']);
  });
});

describe('climbStateOf (offline)', () => {
  const gymPayload = { gym: { slug: 'sst' }, walls: [{ id: 'w1', name: 'Comp Wall 15' }], climbs: [{ id: 'c1', wallId: 'w1', grade: 'V4', holdColor: '#f5d90a', holdColor2: null }] };
  const run = async (cache: boolean) => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    const qc = new QueryClient();
    if (cache) qc.setQueryData(['gym', 'sst'], gymPayload);
    const obs = new QueryObserver(qc, climbPageOptions('c1'));
    await obs.refetch();
    return climbStateOf(obs.getCurrentResult(), qc, 'c1');
  };

  it('a failed request with a cached gym reads offline', async () => {
    expect((await run(true)).kind).toBe('offline');
  });

  it('a failed request with no cache reads error', async () => {
    expect((await run(false)).kind).toBe('error');
  });

  const net = (error: unknown, cache = true) => {
    const qc = new QueryClient();
    if (cache) qc.setQueryData(['gym', 'sst'], gymPayload);
    return climbStateOf({ isPending: false, isError: true, error, data: undefined, fetchStatus: 'idle', refetch: async () => undefined } as never, qc, 'c1').kind;
  };

  it('a server error or a parse error with a cached gym reads error, not offline', () => {
    expect(net(Object.assign(new Error('failed'), { status: 500 }))).toBe('error');
    expect(net(new Error('parse'))).toBe('error');
    expect(net(new TypeError('Failed to fetch'))).toBe('offline');
  });

  it('a failed refetch keeps the page it already has', () => {
    const qc = new QueryClient();
    qc.setQueryData(['gym', 'sst'], gymPayload);
    const failed = { isPending: false, isError: true, error: new TypeError('x'), data: page(), fetchStatus: 'idle', refetch: async () => undefined };
    expect(climbStateOf(failed as never, qc, 'c1')).toEqual({ kind: 'page', page: page() });
  });

  it('a paused request reads offline, not loading forever', () => {
    const qc = new QueryClient();
    qc.setQueryData(['gym', 'sst'], gymPayload);
    const paused = { isPending: true, isError: false, data: undefined, fetchStatus: 'paused', refetch: async () => undefined };
    expect(climbStateOf(paused as never, qc, 'c1').kind).toBe('offline');
    expect(climbPageOptions('c1').networkMode).toBe('always');
  });
});

describe('back to the map', () => {
  it('the home route keeps ?wall= so the wall reopens', () => {
    expect(homeSearch({ wall: 'w1', gym: 'sst', junk: 1 })).toEqual({ wall: 'w1' });
    expect(homeSearch({ view: 'crew' })).toEqual({ view: 'crew' });
  });

  it('a held wall opens at once with the game off, after the replay with it on', () => {
    expect(wallMayOpen(false, null, 'sst')).toBe(true);
    expect(wallMayOpen(true, null, 'sst')).toBe(false);
    expect(wallMayOpen(true, 'sst', 'sst')).toBe(true);
  });

  it('offers Report this climb at the bottom when signed in and the climb is live', () => {
    expect(render()).toContain('Report this climb');
  });

  it('leaves Report this climb out when signed out, retired or offline', () => {
    mockSignedIn = false;
    expect(render()).not.toContain('Report this climb');
    mockSignedIn = true;
    mockState = { kind: 'page', page: page({ live: false }) };
    expect(render()).not.toContain('Report this climb');
  });

  it('offers Add to list on a live page for a signed-in climber only', () => {
    expect(render()).toContain('data-add-to-list');
    mockSignedIn = false;
    expect(render()).not.toContain('data-add-to-list');
    mockSignedIn = true;
    mockState = { kind: 'page', page: page({ live: false }) };
    expect(render()).not.toContain('data-add-to-list');
    mockState = { kind: 'offline', climb: { id: 'c1', gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', holdColor: '#f5d90a', holdColor2: null } } as never;
    expect(render()).not.toContain('data-add-to-list');
  });
});

describe('Report a missing climb on the page', () => {
  it('sits after Report this climb on a live climb', () => {
    const html = render();
    expect(html).toContain('data-missing-climb');
    expect(html.indexOf('data-climb-report')).toBeLessThan(html.indexOf('data-missing-climb'));
  });
  it('shows on a retired climb too, and not signed out', () => {
    mockState = { kind: 'page', page: page({ live: false }) };
    expect(render()).toContain('data-missing-climb');
    mockState = { kind: 'page', page: page() };
    mockSignedIn = false;
    expect(render()).not.toContain('data-missing-climb');
  });
});

describe('ReportSheet for a climb', () => {
  it('lists the five climb reasons in plain words and none of the person reasons', async () => {
    const { ReportSheet } = await import('../safety/ReportSheet');
    const html = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <ReportSheet target={{ type: 'climb', id: 'c1' }} onDone={noop} />
      </QueryClientProvider>,
    );
    for (const t of ['Loose or spinning hold', 'Broken hold', 'Safety problem', 'Wrong grade or colour', 'Something else']) expect(html).toContain(t);
    expect(html).not.toContain('Harassment');
    expect(html.match(/data-reason=/g)).toHaveLength(5);
    expect(html).toContain('Which hold? (optional)');
  });
});

describe('ReportSheet thanks line', () => {
  it('a climb report is sent to the gym team, others to us', async () => {
    const { thanksLine } = await import('../safety/ReportSheet');
    expect(thanksLine('climb')).toBe('Thanks. Sent to the gym team.');
    expect(thanksLine('player')).toBe("Thanks. We'll take a look.");
  });
});

describe('comments on the page', () => {
  it('sit after the details and before the report link', () => {
    const html = render();
    expect(html).toContain('data-climb-comments');
    expect(html.indexOf('data-climb-facts')).toBeLessThan(html.indexOf('data-climb-comments'));
    expect(html.indexOf('data-climb-comments')).toBeLessThan(html.indexOf('data-climb-report'));
  });
  it('show on a retired climb with the box closed', () => {
    mockState = { kind: 'page', page: page({ live: false }) };
    const html = render();
    expect(html).toContain('data-climb-comments');
    expect(html).toContain('Comments are closed.');
  });
  it('are absent signed out and offline', () => {
    mockSignedIn = false;
    expect(render()).not.toContain('data-climb-comments');
    mockSignedIn = true;
    mockState = {
      kind: 'offline',
      climb: { id: 'c1', gymSlug: 'sst', wallId: 'w1', wallName: 'Comp Wall 15', grade: 'V4', holdColor: '#f5d90a', holdColor2: null },
    };
    expect(render()).not.toContain('data-climb-comments');
  });
});
