import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { LayerStateDTO } from '@vekt/shared';
import type { LogResult } from '../map/WallSheet';

let mockGame = true;
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => mockGame }));
vi.mock('../gym/GymContext', () => ({ useGym: () => ({ slug: 'sst', info: { name: 'Silver Street' } }) }));
vi.mock('../map/GymMap', () => ({ GymMap: (p: { selectedWallId: string; layers: unknown[] }) => <i data-map-wall={p.selectedWallId} data-map-layers={p.layers.length} /> }));
vi.mock('../session', () => ({ useMe: () => ({ data: { id: 'me', profileComplete: true } }) }));

const { ClimbSendResult } = await import('./ClimbSendResult');

const wall = (holder: string, standings: [string, number][]): LayerStateDTO => ({
  key: 'w1', unit: 'w1', unitKind: 'wall', holder: { userId: holder, displayName: holder === 'me' ? 'Me' : 'Lena' },
  heldPct: 1, contested: false, fading: false,
  standings: standings.map(([userId, live]) => ({ userId, displayName: userId === 'me' ? 'Me' : 'Lena', live })),
});
const saved = (extra: object = {}): LogResult => ({
  sends: 1, xp: 0, state: 'saved',
  outcome: { status: 'synced', accepted: [{ clientId: 'c', ascentId: 'a', points: 100, kind: 'at', countsForTerritory: true, xp: 10 }], rejected: [], ...extra },
});
const render = (result: LogResult) => {
  const qc = new QueryClient();
  qc.setQueryData(['gym', 'sst'], { gym: { config: { atTierPoints: 100 } }, walls: [{ id: 'w1', name: 'Arch' }] });
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <ClimbSendResult result={result} climbId="c1" wallId="w1" wallName="Arch" gymSlug="sst" what="Green V4" />
    </QueryClientProvider>,
  );
};

describe('the line after a send on the climb page', () => {
  it('game on: XP and what the send did to the wall', () => {
    mockGame = true;
    const html = render(saved({ walls: [wall('lena', [['lena', 300], ['me', 200]])] }));
    expect(html).toContain('+10 XP');
    expect(html).toContain('2 more sends take the Arch from Lena');
  });

  it('game on, a take: the line and the capture moment over the page', () => {
    mockGame = true;
    const html = render(saved({ takes: [{ wallId: 'w1', from: { userId: 'lena', name: 'Lena' }, mine: 220, theirs: 200, heldSince: null }], walls: [wall('me', [['me', 220], ['lena', 200]])] }));
    expect(html).toContain('You took the Arch from Lena');
    expect(html).toContain('data-capture-moment');
    // The wall in its new ink behind the panel, from the answer's walls.
    expect(html).toContain('data-map-wall="w1" data-map-layers="1"');
    expect(html).toContain('Lena needs 1 send to take it back.');
  });

  it('game on, still syncing: the plain line, no numbers yet', () => {
    mockGame = true;
    const html = render({ sends: 1, xp: 0, state: 'syncing' });
    expect(html).toContain('1 sent, syncing');
    expect(html).not.toContain('XP');
  });

  it('game off: Logged 1 and nothing of the game, whatever the answer carries', () => {
    mockGame = false;
    const html = render(saved({ walls: [wall('me', [['me', 100]])] }));
    expect(html).toContain('Logged 1');
    expect(html).not.toMatch(/XP|hold|take/i);
  });
});
