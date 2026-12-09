import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterClimb, SetterDay, WallKind } from '@vekt/shared';
import { KEYS, SetterError } from '../api';
import { SwapButton } from './SwapButton';
import { dateOfSet, startColour, swapError, swapPartners } from './swaps';

const climb = (id: string, over: Partial<SetterClimb> = {}): SetterClimb =>
  ({ id, setId: 's1', wallId: 'w1', colorId: 'orange', grade: 5, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over }) as SetterClimb;

type W = SetterDay['walls'][number];
const wall = (id: string, wallOrder: number, setId: string, climbs: SetterClimb[], status: 'pending' | 'current' = 'pending'): W =>
  ({ id, name: id, wallOrder, stretchSize: 4, set: { id: setId, status, climbs } }) as unknown as W;

const dayOf = (date: string, walls: W[]): SetterDay => ({ date, me: 'ana', walls, colors: [], names: { ana: 'Ana', ben: 'Ben' } }) as unknown as SetterDay;

const boulders = (): WallKind => 'boulder';

describe('dateOfSet', () => {
  it('finds the date of the day holding the set', () => {
    const days = [dayOf('2026-12-07', [wall('w1', 0, 'old', [])]), dayOf('2026-12-08', [wall('w1', 0, 's1', [])])];
    expect(dateOfSet(days, 's1')).toBe('2026-12-08');
  });
  it('returns undefined otherwise', () => {
    expect(dateOfSet([dayOf('2026-12-08', [wall('w1', 0, 's1', [])])], 'nope')).toBeUndefined();
    expect(dateOfSet([], 's1')).toBeUndefined();
  });
});

describe('swapPartners', () => {
  const mine = climb('me', { claimedBy: 'ana', grade: 5, colorId: 'orange', stretch: 0, pos: 0 });

  it('partners list yours first, then by wall order, stretch and place, pool last', () => {
    const day = dayOf('2026-12-08', [
      wall('w2', 1, 's2', [
        climb('ben-w2', { setId: 's2', wallId: 'w2', claimedBy: 'ben', grade: 1, stretch: 0, pos: 0 }),
        climb('pool-w2', { setId: 's2', wallId: 'w2', grade: 2 }),
      ]),
      wall('w1', 0, 's1', [
        mine,
        climb('pool-w1', { grade: 3 }),
        climb('ben-w1-late', { claimedBy: 'ben', grade: 4, stretch: 1, pos: 0 }),
        climb('ben-w1-early', { claimedBy: 'ben', grade: 6, stretch: 0, pos: 2 }),
        climb('ana-w1', { claimedBy: 'ana', grade: 7, stretch: 1, pos: 1 }),
      ]),
    ]);
    expect(swapPartners(day, mine, 'grade', boulders).map((c) => c.id)).toEqual(['ana-w1', 'ben-w1-early', 'ben-w1-late', 'ben-w2', 'pool-w1', 'pool-w2']);
  });

  it('partners leave out the climb itself, stripped climbs, climbs with no colour, current sets, and ones with the same grade', () => {
    const day = dayOf('2026-12-08', [
      wall('w1', 0, 's1', [
        mine,
        climb('stripped', { grade: 2, stripped: true }),
        climb('no-colour', { grade: 2, colorId: null }),
        climb('same-grade', { grade: 5, colorId: 'blue' }),
        climb('ok', { grade: 2 }),
      ]),
      wall('w2', 1, 's2', [climb('current', { setId: 's2', wallId: 'w2', grade: 2 })], 'current'),
    ]);
    expect(swapPartners(day, mine, 'grade', boulders).map((c) => c.id)).toEqual(['ok']);
  });

  it('colour partners leave out ones with the same colour', () => {
    const day = dayOf('2026-12-08', [wall('w1', 0, 's1', [mine, climb('same-colour', { grade: 2 }), climb('blue', { grade: 5, colorId: 'blue' })])]);
    expect(swapPartners(day, mine, 'colour', boulders).map((c) => c.id)).toEqual(['blue']);
  });

  it('a colour swap from a climb with no colour has no partners', () => {
    const bare = climb('bare', { claimedBy: 'ana', grade: 5, colorId: null, stretch: 0, pos: 0 });
    const day = dayOf('2026-12-08', [wall('w1', 0, 's1', [bare, climb('blue', { grade: 5, colorId: 'blue' })])]);
    expect(swapPartners(day, bare, 'colour', boulders)).toEqual([]);
  });

  it('grade partners leave out walls of the other kind', () => {
    const day = dayOf('2026-12-08', [
      wall('w1', 0, 's1', [mine, climb('boulder', { grade: 2 })]),
      wall('rope', 1, 's2', [climb('route', { setId: 's2', wallId: 'rope', grade: 2, colorId: 'blue' })]),
    ]);
    const kindOf = (id: string): WallKind => (id === 'rope' ? 'rope' : 'boulder');
    expect(swapPartners(day, mine, 'grade', kindOf).map((c) => c.id)).toEqual(['boulder']);
    expect(swapPartners(day, mine, 'colour', kindOf).map((c) => c.id)).toEqual(['route']);
  });
});

describe('swapError', () => {
  it('says what happened, short', () => {
    expect(swapError(new SetterError(409, 'stale'), 'swap')).toBe('Someone changed one of these. Here’s the latest.');
    expect(swapError(new SetterError(409, 'not_pending'), 'change')).toBe('Someone changed this climb. Here’s the latest.');
    expect(swapError(new SetterError(404, 'climb_not_found'), 'swap')).toBe('Someone changed one of these. Here’s the latest.');
    expect(swapError(new SetterError(404, 'climb_not_found'), 'change')).toBe('Someone changed this climb. Here’s the latest.');
    expect(swapError(new SetterError(403, 'not_yours', [], 'Ben'), 'swap')).toBe('This one is Ben’s.');
    expect(swapError(new SetterError(400, 'different_day'), 'swap')).toBe('That swap isn’t possible.');
    expect(swapError(new SetterError(400, 'color_retired'), 'change')).toBe('That colour isn’t available.');
    expect(swapError(new SetterError(400, 'color_not_found'), 'change')).toBe('That colour isn’t available.');
    expect(swapError(new SetterError(400, 'bad_grade'), 'change')).toBe('That change isn’t possible.');
    expect(swapError(new TypeError('fetch failed'), 'swap')).toBe('That didn’t save. Check your connection and try again.');
  });
});

describe('startColour', () => {
  it('starts on the climb’s colour when the gym offers it, none when it is retired or missing', () => {
    const colors = [{ id: 'orange' }, { id: 'blue' }];
    expect(startColour(colors, 'orange')).toBe('orange');
    expect(startColour(colors, 'retired-pink')).toBeNull();
    expect(startColour(colors, null)).toBeNull();
  });
});

describe('SwapButton', () => {
  const noop = () => undefined;
  const mine = climb('me', { claimedBy: 'ana', stretch: 0, pos: 0 });
  const render = (qc: QueryClient) =>
    renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <SwapButton slug="sst" climb={mine} onDone={noop} />
      </QueryClientProvider>,
    );

  it('renders Swap and Change when the day is cached', () => {
    const qc = new QueryClient();
    qc.setQueryData(KEYS.day('sst', '2026-12-08'), dayOf('2026-12-08', [wall('w1', 0, 's1', [mine])]));
    const out = render(qc);
    expect(out).toContain('>Swap</button>');
    expect(out).toContain('>Change</button>');
  });

  it('renders nothing without the day', () => {
    expect(render(new QueryClient())).toBe('');
  });
});
