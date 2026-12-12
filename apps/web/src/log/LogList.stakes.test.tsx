import type { GymClimb, GymWall } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { cleared } from '../filters/climbFilter';
import { LogList } from './LogList';

const walls = [{ id: 'a', name: 'Arch', regionId: null }, { id: 'b', name: 'Geo', regionId: null }] as unknown as GymWall[];
const climb = (id: string, wallId: string) => ({ id, wallId, spatialIndex: 0, isFeature: false, grade: 'V3', holdColor: '#389867', holdColor2: null }) as unknown as GymClimb;
const byWall = new Map([['a', [climb('a1', 'a')]], ['b', [climb('b1', 'b')]]]);
const noop = () => {};
const render = (extra: Partial<Parameters<typeof LogList>[0]>) =>
  renderToStaticMarkup(
    <LogList gymName="Silver Street" walls={walls} byWall={byWall} zoneId={null} wallId={null} picked={null} filter={cleared({} as never)} filterCount={0} signedIn onFilter={noop} onFilters={noop} onClear={noop} onRow={noop} {...extra} />,
  );

describe('the Log list with the game on', () => {
  it('ends each row with its wall stake, yours marked', () => {
    const html = render({ stakes: new Map([['a', { text: 'Yours', yours: true }], ['b', { text: '2 to take', yours: false }]]) });
    expect(html).toMatch(/data-log-stake="yours"[^>]*>Yours</);
    expect(html).toContain('2 to take');
  });

  it('puts the picked wall’s race under the title', () => {
    const html = render({ wallId: 'a', race: 'Lena holds the Arch with 590.', stakes: new Map([['a', { text: '2 to take', yours: false }]]) });
    expect(html).toContain('data-log-race');
    // Said once, under the title: the rows leave it out.
    expect(html).not.toContain('data-log-stake');
  });

  it('game off: no stakes and no race', () => {
    const html = render({});
    expect(html).not.toContain('data-log-stake');
    expect(html).not.toContain('data-log-race');
  });
});
