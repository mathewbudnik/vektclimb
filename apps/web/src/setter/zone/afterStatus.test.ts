import { createMemoryHistory, createRootRoute, createRouter } from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';
import { setterRoutes } from '../routes';
import { QueryClient, QueryObserver, onlineManager } from '@tanstack/react-query';
import type { SetterClimb, SetterWall } from '@vekt/shared';
import { KEYS } from '../api';
import { afterStatus, canFill, seedClimbPage } from './afterStatus';

const pin = { x: 1, y: 2 };

describe('afterStatus', () => {
  it('opens Location when an unplaced climb moves past status 1', () => {
    expect(afterStatus({ status: 1, pin: null, tags: ['a'] }, 2)).toBe('location');
    expect(afterStatus({ status: 1, pin: null, tags: [] }, 5)).toBe('location');
  });

  it('opens Tags when a placed finished climb has no tags', () => {
    expect(afterStatus({ status: 2, pin, tags: [] }, 5)).toBe('tags');
    expect(afterStatus({ status: 2, pin, tags: [] }, 7)).toBe('tags');
  });

  it('opens nothing for status 1, an unfinished placed climb, or a placed and tagged one', () => {
    expect(afterStatus({ status: 2, pin: null, tags: [] }, 1)).toBeNull();
    expect(afterStatus({ status: 1, pin, tags: [] }, 4)).toBeNull();
    expect(afterStatus({ status: 2, pin, tags: ['crimp'] }, 5)).toBeNull();
  });
});

describe('the climb route’s ?row=', () => {
  const route = setterRoutes(createRootRoute()).find((r) => (r.options as { path?: string }).path === '/setter/$gym/climb/$climb')!;
  const parse = (search: Record<string, unknown>) => (route.options.validateSearch as (s: Record<string, unknown>) => unknown)(search);

  it('keeps a known row and ignores an unknown one', () => {
    expect(parse({ row: 'tags' })).toEqual({ row: 'tags' });
    expect(parse({ row: 'bogus' })).toEqual({});
  });

  // ClimbScreen navigates with { to: '.', search: {}, replace: true } once it has read ?row=, so a reload doesn't open the
  // row again. Node's router doesn't commit navigations, so this checks where that navigate leads.
  it('is dropped by the climb page’s navigate, which stays on the same climb', async () => {
    const root = createRootRoute();
    const history = createMemoryHistory({ initialEntries: ['/setter/sst/climb/c1?row=tags'] });
    const router = createRouter({ routeTree: root.addChildren(setterRoutes(root)), history });
    await router.load();
    expect(router.buildLocation({ to: '.', search: {} }).href).toBe('/setter/sst/climb/c1');
  });
});

// A queued (offline) status change still opens the climb page: it starts from the wall's copy of the climb.
describe('seedClimbPage', () => {
  const climb = { id: 'c1', setId: 's1', wallId: 'w1', colorId: 'red', grade: 4, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null, gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 3, claimedBy: null, stretch: null, pos: null } as SetterClimb;

  it('puts the wall’s copy, with the saved change, where the climb page reads it', () => {
    const qc = new QueryClient();
    seedClimbPage(qc, climb, { status: 5, setterIds: ['me'] });
    expect(qc.getQueryData(KEYS.climb('c1'))).toEqual({ ...climb, status: 5, setterIds: ['me'] });
  });

  it('gives it the wall too, which the page reads without naming a set', () => {
    const qc = new QueryClient();
    const wall = { id: 'w1', rev: '1' } as SetterWall;
    qc.setQueryData(KEYS.wall('w1', 's1'), wall); // the wall screen was opened on the planned set
    seedClimbPage(qc, climb, { status: 5 }, wall);
    expect(qc.getQueryData(KEYS.wall('w1'))).toBe(wall);
  });

  it('leaves a copy the page already has alone', () => {
    const qc = new QueryClient();
    const had = { ...climb, version: 9, notes: 'newer' };
    qc.setQueryData(KEYS.climb('c1'), had);
    seedClimbPage(qc, climb, { status: 5 });
    expect(qc.getQueryData(KEYS.climb('c1'))).toBe(had);
  });
});

// The climb page fills its form from a copy read since it opened; with no signal, from the copy it was given.
describe('canFill', () => {
  const opened = (online: boolean) => {
    onlineManager.setOnline(online);
    const qc = new QueryClient();
    qc.setQueryData(['climb'], 'the wall’s copy');
    const q = new QueryObserver(qc, { queryKey: ['climb'], queryFn: () => new Promise<string>(() => {}) });
    const stop = q.subscribe(() => {});
    const r = q.getCurrentResult();
    stop();
    onlineManager.setOnline(true);
    return r;
  };
  it('waits for the read while there is a connection', () => expect(canFill(opened(true))).toBe(false));
  it('takes the copy it has with no signal', () => expect(canFill(opened(false))).toBe(true));
});
