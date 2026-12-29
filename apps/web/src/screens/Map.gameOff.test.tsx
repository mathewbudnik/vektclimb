import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// Crews, divisions and the feed are paused in a normal build (parked.ts); these tests are about them being on.
vi.stubEnv('VITE_EXTRAS_DEFAULT', '1');

let mockGameOn = true;
let mockTerritory = true;
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => mockGameOn }));

const noop = () => {};
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => ({ view: 'crew' }),
  useNavigate: () => noop,
  useRouter: () => ({
    state: { location: { pathname: '/', search: {} } },
    navigate: noop,
    // useBackLayers reads the history the map's layers sit on.
    history: { location: { pathname: '/', href: '/', state: {} }, push: noop, go: noop, back: noop, flush: noop, subscribe: () => noop },
  }),
  useRouterState: () => null,
  Link: ({ children }: { children: unknown }) => <a>{children as never}</a>,
}));
vi.mock('../gym/GymContext', () => ({ useGym: () => ({ slug: 'sst', info: { name: 'Silver Street' } }) }));
vi.mock('../gym/GymPicker', () => ({ GymPicker: () => null }));
vi.mock('../inbox/InboxBell', () => ({ InboxBell: () => null }));
vi.mock('../log/CheckInStatus', () => ({ CheckInStatus: () => <i data-checkin-status />, useCheckIn: () => ({ state: 'unknown', closed: false }) }));
vi.mock('../replay/SinceLastVisit', () => ({ SinceLastVisit: () => <i data-since-last-visit /> }));
vi.mock('../design/Frame', () => ({ Frame: ({ children, caption }: { children: unknown; caption?: unknown }) => <div>{caption as never}{children as never}</div> }));
vi.mock('../session', () => ({ useMe: () => ({ data: { id: 'u1', crewId: null, profileComplete: true, tier: { tier: 'v3' } } }) }));
vi.mock('../crew/useCrew', () => ({ useCrew: () => ({ data: undefined }) }));
vi.mock('../sent/useSent', () => ({ useSent: () => ({ data: new Set(['c1']) }) }));
vi.mock('../safety/useNameFor', () => ({ mapSides: () => ({}), useNameFor: () => (_: string, shown: string) => shown, useMyReports: () => ({ player: new Set() }) }));
vi.mock('../push/usePush', () => ({ usePush: () => ({ state: 'off', checked: true, busy: false, enable: noop }), pushDenied: async () => false }));
vi.mock('../log/useLogQueue', () => ({ useLogQueue: () => ({ lateBounties: null, queuedSent: new Map() }), cachedFix: () => null, getFix: async () => null }));
vi.mock('../map/WallSheet', () => ({ useWide: () => true }));
vi.mock('../map/WallSheetView', () => ({ WallSheet: () => null }));
vi.mock('../map/GymSheet', () => ({ GymSheet: () => null }));
vi.mock('../map/GymMap', () => ({
  GymMap: (p: { layers: unknown[]; flips: Map<string, number>; territory?: unknown; bounties?: unknown; crewMap?: unknown; keyExtra?: unknown; view: string; sentIds?: Set<string>; tools?: unknown }) => (
    <div data-gym-map data-layers={p.layers.length} data-flips={p.flips.size} data-territory={String(p.territory !== undefined)} data-bounties={String(p.bounties !== undefined)} data-crewmap={String(p.crewMap !== undefined)} data-keyextra={String(p.keyExtra !== undefined)} data-view={p.view} data-sent={p.sentIds?.size}>
      {p.tools as never}
    </div>
  ),
}));
vi.mock('../live/useGymLive', () => ({
  useGymLive: () => ({
    layers: new Map([['wall:w1', { key: 'wall:w1', unit: 'w1', unitKind: 'wall', holder: null, standings: [] }]]),
    flips: new Map([['wall:w1', 1]]),
    territory: mockTerritory ? { territory: [{ areas: [], gym: {} }], sides: {}, timeZone: 'America/Chicago', crewMap: { sections: [], gym: {} } } : null,
    lastUpdate: 1,
    failed: false,
    refetch: async () => {},
  }),
}));

const { MapScreen } = await import('./Map');

const payload = {
  gym: { slug: 'sst', name: 'Silver Street', floorLines: [], config: { atTierPoints: 3, tierBands: [] }, game: true },
  walls: [{ id: 'w1', name: 'Wall 1', regionId: null }],
  climbs: [],
  bounties: [],
};

const shown = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(['gym', 'sst'], payload);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <MapScreen />
    </QueryClientProvider>,
  );
};

describe('MapScreen with the game off', () => {
  it('game off: no view switch, crew legend or crown line', () => {
    mockGameOn = false;
    const html = shown();
    expect(html).not.toContain('data-map-view');
    expect(html).not.toContain('Map view');
    expect(html).not.toContain('data-map-hud');
    expect(html).not.toContain('data-crown-line');
    expect(html).not.toContain('data-since-last-visit');
    expect(html).not.toContain('data-checkin-status');
    expect(html).toContain('data-view="individual"');
    expect(html).toContain('data-layers="0"');
    expect(html).toContain('data-flips="0"');
    expect(html).toContain('data-territory="false"');
    expect(html).toContain('data-bounties="false"');
    expect(html).toContain('data-crewmap="false"');
    expect(html).toContain('data-keyextra="false"');
    expect(html).toContain('data-sent="1"');
  });

  it('game off: the Walls button shows without live territory', () => {
    mockGameOn = false;
    mockTerritory = false;
    const html = shown();
    mockTerritory = true;
    expect(html).toContain('data-open-zones');
  });

  it('game on: the view switch is there', () => {
    mockGameOn = true;
    const html = shown();
    expect(html).toContain('data-map-view');
    expect(html).toContain('data-map-hud');
    expect(html).toContain('data-checkin-status');
    expect(html).toContain('data-layers="1"');
    expect(html).toContain('data-territory="true"');
  });
});
