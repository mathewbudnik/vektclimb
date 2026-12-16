import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SetterClimb, SetterDay, SetterGym } from '@vekt/shared';
import { KEYS } from '../api';
import { SectionStrip, initialsOf, piecesOf } from './SectionStrip';
import { holdLook } from '../../map/holdLook';

type Wall = SetterDay['walls'][number];
const noop = () => undefined;
const climb = (id: string, stretch: number | null, pos: number | null, colorId: string | null, claimedBy: string | null): SetterClimb =>
  ({ id, stretch, pos, colorId, claimedBy, stripped: false }) as SetterClimb;

// Geo 20 on a day with 11 climbs in stretches of 4: three pieces. Ana Brooks has the left one with two climbs in it, I have the right.
const wall = {
  id: 'w', name: 'Geo 20', stretchSize: 4,
  stretches: [{ n: 0, staffId: 'ana' }, { n: 1, staffId: null }, { n: 2, staffId: 'me' }],
  set: { id: 's', status: 'pending', climbs: [climb('a', 0, 0, 'orange', 'ana'), climb('b', 0, 2, 'split', 'ana'), climb('c', 2, 1, null, 'me'), climb('d', null, null, 'orange', null)] },
} as unknown as Wall;
const gym = {
  staff: [{ id: 'ana', name: 'Ana Brooks' }, { id: 'me', name: 'Sam' }],
  colors: [{ id: 'orange', name: 'Orange', hex: '#fd9827', hex2: null }, { id: 'split', name: 'Blue/pink', hex: '#376bfb', hex2: '#fc28fc' }],
} as unknown as SetterGym;

const html = (w: Wall, seeded = true) => {
  const qc = new QueryClient();
  if (seeded) qc.setQueryData(KEYS.gym('sst'), gym);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <SectionStrip slug="sst" wall={w} me="me" admin={false} onClaim={noop} />
    </QueryClientProvider>,
  );
};
const count = (s: string, part: string) => s.split(part).length - 1;

describe('piecesOf', () => {
  it('gives one piece per stretch, named by where it is, with the climbs in its places', () => {
    expect(piecesOf(wall, 'me')).toEqual([
      { stretch: 0, place: 'left', holder: 'ana', mine: false, places: ['orange', undefined, 'split', undefined] },
      { stretch: 1, place: 'middle', holder: null, mine: false, places: [undefined, undefined, undefined, undefined] },
      { stretch: 2, place: 'right', holder: 'me', mine: true, places: [undefined, null, undefined, undefined] },
    ]);
  });
  it('leaves a stripped climb out of its place', () => {
    const w = { ...wall, set: { ...wall.set!, climbs: [{ ...climb('a', 0, 0, 'orange', 'ana'), stripped: true }] } } as Wall;
    expect(piecesOf(w, 'me')[0]!.places).toEqual([undefined, undefined, undefined, undefined]);
  });
});

describe('initialsOf', () => {
  it('takes two letters', () => {
    expect(initialsOf('Ana Brooks')).toBe('AB');
    expect(initialsOf('ana maria de la cruz')).toBe('AC');
    expect(initialsOf('sam')).toBe('Sa');
    expect(initialsOf(undefined)).toBe('?');
  });
});

describe('SectionStrip', () => {
  it('renders one piece per stretch and the initials', () => {
    const out = html(wall);
    expect(count(out, 'data-piece=')).toBe(3);
    expect(out).toContain('>AB<');
    expect(out).toContain('>Sa<');
    expect(out).toContain('aria-label="Geo 20, left: Ana Brooks"');
  });
  it('outlines yours and makes only the open piece a button', () => {
    const out = html(wall);
    expect(count(out, 'data-piece="mine"')).toBe(1);
    expect(out).toContain('aria-label="Geo 20, right: yours"');
    expect(count(out, '<button')).toBe(1);
    expect(out).toContain('aria-label="Geo 20, middle: open. Claim it."');
  });
  it('draws each place as a dot, filled with the hold colour where a climb sits', () => {
    const out = html(wall);
    expect(count(out, 'data-place=')).toBe(12);
    expect(count(out, 'data-place="taken"')).toBe(3);
    // In the map's colours for each hold (owner 2026-12-15).
    expect(out).toContain(`background:${holdLook('#fd9827').background}`);
    expect(out).toContain(`linear-gradient(135deg, ${holdLook('#376bfb').background} 50%, ${holdLook('#fc28fc').background} 50%)`);
  });
  it('still shows who holds what before the gym has loaded, and a holder who has left the staff list', () => {
    const out = html(wall, false);
    expect(count(out, 'data-piece=')).toBe(3);
    expect(out).toContain('aria-label="Geo 20, left: Someone"');
  });
  it('shows nothing on a wall that is already live or has no stretches', () => {
    expect(html({ ...wall, set: { ...wall.set!, status: 'current' } } as Wall)).toBe('');
    expect(html({ ...wall, stretches: [] } as Wall)).toBe('');
  });
});
