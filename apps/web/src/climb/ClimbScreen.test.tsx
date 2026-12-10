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

// The game is on: the page must still read game-free.
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => true }));
vi.mock('@tanstack/react-router', () => ({
  useRouter: () => ({ navigate: noop, history: { back: noop } }),
  useParams: () => ({ id: 'c1' }),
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
vi.mock('../sent/useSent', () => ({ useSent: () => ({ data: new Set<string>() }) }));
vi.mock('../log/useLogQueue', () => ({ useLogQueue: () => ({ log: noop }), cachedFix: () => null }));
vi.mock('../projects/useClimbState', () => ({
  MY_CLIMBS_KEY: 'my-climbs',
  useClimbState: () => ({ data: { climbs: { c1: { tries: mockTries, project: mockProject } } } }),
  useTry: () => ({ mutate: noop }),
  useProjectToggle: () => ({ mutate: noop }),
}));
vi.mock('../log/TagOnly', () => ({ TagOnly: () => <i data-tag-only />, tagRunFor: () => null }));
vi.mock('./useClimbPage', async (orig) => ({ ...(await orig<typeof import('./useClimbPage')>()), useClimbPage: () => mockState }));

const { ClimbView } = await import('./ClimbScreen');
const { climbFromGymCache } = await import('./useClimbPage');

const page = (over: Partial<ClimbPage> = {}): ClimbPage => ({
  id: 'c1',
  gymSlug: 'sst',
  wallId: 'w1',
  wallName: 'Comp Wall 15',
  grade: 'V4',
  gradeNumeric: 4,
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

  it('offers Log send, Flash, Try and Project when signed in', () => {
    const html = render();
    expect(html).toContain('Log send');
    expect(html).toContain('Flash');
    expect(html).toContain('Try');
    expect(html).toContain('Project');
  });

  it('marks a climb you sent, and drops the first-try Flash once you have tries', () => {
    mockState = { kind: 'page', page: page({ youSent: true }) };
    expect(render()).toContain('data-climb-sent-mark');
    mockState = { kind: 'page', page: page() };
    mockTries = 2;
    expect(render()).not.toContain('data-log-flash');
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

  it('is game-free with the game on', () => {
    const html = render();
    expect(html).not.toMatch(/XP|territory|scout|bounty|FA open|first ascent/i);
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
