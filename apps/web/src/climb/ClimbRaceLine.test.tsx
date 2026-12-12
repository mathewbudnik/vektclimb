import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let mockGame = true;
let mockMe: { id: string; profileComplete: boolean } | undefined = { id: 'me', profileComplete: true };
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => mockGame }));
vi.mock('../session', () => ({ useMe: () => ({ data: mockMe }) }));
vi.mock('../safety/useNameFor', () => ({ useMyReports: () => ({ player: new Set(['lena']) }) }));

const { ClimbRaceLine, gymStateKey } = await import('./ClimbRaceLine');

const layer = { key: 'w1', unit: 'w1', unitKind: 'wall', holder: { userId: 'lena', displayName: 'Lena' }, heldPct: 1, contested: false, fading: false, standings: [{ userId: 'lena', displayName: 'Lena', live: 300 }, { userId: 'me', displayName: 'Me', live: 200 }] };
const render = (status = 'turf') => {
  const qc = new QueryClient();
  qc.setQueryData(['gym', 'sst'], { gym: { config: { atTierPoints: 100 } }, walls: [{ id: 'w1', name: 'Arch', setStatus: status }] });
  qc.setQueryData(gymStateKey('sst'), { layers: [layer], asOf: 0 });
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <ClimbRaceLine wallId="w1" wallName="Arch" gymSlug="sst" />
    </QueryClientProvider>,
  );
};

describe('the race line on the climb page', () => {
  it('game on: what it takes, and a climber you reported reads A climber', () => {
    mockGame = true;
    mockMe = { id: 'me', profileComplete: true };
    expect(render()).toContain('2 sends take the Arch from A climber');
  });
  it('nothing on a fresh or stripped wall', () => {
    expect(render('fresh')).toBe('');
    expect(render('stripped')).toBe('');
  });
  it('nothing with the game off or signed out', () => {
    mockGame = false;
    expect(render()).toBe('');
    mockGame = true;
    mockMe = undefined;
    expect(render()).toBe('');
  });
});
