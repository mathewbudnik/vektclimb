import { describe, expect, it } from 'vitest';
import type { LayerStateDTO, LogAccepted } from '@vekt/shared';
import type { LogOutcome } from '../log/useLogQueue';
import { sendResult, wallLine } from './sendResult';

const ME = 'me';
const sent = (over: Partial<LogAccepted> = {}): LogAccepted => ({ clientId: 'c1', ascentId: 'a1', points: 100, kind: 'at', countsForTerritory: true, xp: 10, ...over });
const layer = (holder: { id: string; name: string; character?: boolean } | null, standings: [string, number][]): LayerStateDTO => ({
  key: 'w1',
  unit: 'w1',
  unitKind: 'wall',
  holder: holder ? { userId: holder.id, displayName: holder.name, ...(holder.character ? { character: true } : {}) } : null,
  heldPct: 1,
  contested: false,
  fading: false,
  standings: standings.map(([userId, live]) => ({ userId, displayName: userId === ME ? 'Me' : 'Lena', live })),
});
const synced = (accepted: LogAccepted[], extra: Partial<Extract<LogOutcome, { status: 'synced' }>> = {}): LogOutcome => ({
  status: 'synced',
  accepted,
  rejected: [],
  tier: { tier: 'CORE', provisional: false },
  ...extra,
} as LogOutcome);
const run = (o: LogOutcome | undefined) => sendResult(o, { wallId: 'w1', wallName: 'Arch', me: ME, perSend: 100 });

describe('sendResult: what a send did, from the server answer only', () => {
  it('says nothing until the server has answered', () => {
    expect(run(undefined)).toBeNull();
    expect(run({ status: 'queued' } as LogOutcome)).toBeNull();
    expect(run({ status: 'failed' } as LogOutcome)).toBeNull();
    expect(run(synced([]))).toBeNull();
  });

  it('you hold the wall, and what the next climber needs', () => {
    const r = run(synced([sent()], { walls: [layer({ id: ME, name: 'Me' }, [[ME, 220], ['lena', 100]])] }));
    expect(r).toEqual({ xp: 10, line: 'You hold the Arch · Lena needs 2 sends', took: false });
  });

  it('you hold it with nobody behind', () => {
    expect(run(synced([sent()], { walls: [layer({ id: ME, name: 'Me' }, [[ME, 100]])] }))?.line).toBe('You hold the Arch');
  });

  it('behind: how many more sends take it, ties going to the holder', () => {
    expect(run(synced([sent()], { walls: [layer({ id: 'lena', name: 'Lena' }, [['lena', 300], [ME, 200]])] }))?.line).toBe('2 more sends take the Arch from Lena');
    expect(run(synced([sent()], { walls: [layer({ id: 'lena', name: 'Lena' }, [['lena', 300], [ME, 250]])] }))?.line).toBe('1 more send takes the Arch from Lena');
  });

  it('with the handicap it says points, as the map does, and never a count of sends', () => {
    const at = { wallId: 'w1', wallName: 'Arch', me: ME, perSend: 100, step: 10 };
    expect(sendResult(synced([sent()], { walls: [layer({ id: 'lena', name: 'Lena' }, [['lena', 360], [ME, 330]])] }), at)?.line).toBe('40 to take the Arch from Lena');
    expect(sendResult(synced([sent()], { walls: [layer({ id: ME, name: 'Me' }, [[ME, 360], ['lena', 330]])] }), at)?.line).toBe('You hold the Arch');
  });

  it('a game character is named as one', () => {
    expect(run(synced([sent()], { walls: [layer({ id: 'char-1', name: 'Pebble', character: true }, [['char-1', 300], [ME, 250]])] }))?.line).toBe('1 more send takes the Arch from Pebble (game character)');
  });

  it('behind and outside the top standings: who holds it, with no count', () => {
    const five: [string, number][] = [['lena', 900], ['a', 800], ['b', 700], ['c', 600], ['d', 500]];
    expect(run(synced([sent()], { walls: [layer({ id: 'lena', name: 'Lena' }, five)] }))?.line).toBe('Lena holds the Arch');
  });

  it('a take reads as the take', () => {
    const takes = [{ wallId: 'w1', from: { userId: 'lena', name: 'Lena' }, mine: 220, theirs: 200, heldSince: null }];
    expect(run(synced([sent({ xp: 25 })], { takes, walls: [layer({ id: ME, name: 'Me' }, [[ME, 220], ['lena', 200]])] }))).toEqual({
      xp: 25,
      line: 'You took the Arch from Lena',
      took: true,
    });
  });

  it('a repeat says so; XP shows only when paid', () => {
    expect(run(synced([sent({ kind: 'repeat', points: 0, xp: 0 })]))).toEqual({ xp: 0, line: 'Already sent', took: false });
  });

  it('a send kept off the wall by check-in leaves the line to the notice under it', () => {
    expect(run(synced([sent({ countsForTerritory: false, reason: 'unverified', points: 0 })]))).toEqual({ xp: 10, line: null, took: false });
  });

  it('XP unknown on a replayed answer stays unknown', () => {
    expect(run(synced([sent({ xp: undefined })], { walls: [layer({ id: ME, name: 'Me' }, [[ME, 100]])] }))?.xp).toBeNull();
  });

  it('counts bounty XP with the send', () => {
    expect(run(synced([sent()], { bounties: [{ bountyId: 'b', clientId: 'c1', kind: 'full', xp: 50, sealed: false }] }))?.xp).toBe(60);
  });
});

describe('wallLine before a send (the climb page above Log send)', () => {
  it('says the count without "more", and an open wall', () => {
    expect(wallLine(layer({ id: 'lena', name: 'Lena' }, [['lena', 300], [ME, 200]]), 'the Arch', ME, 100, false)).toBe('2 sends take the Arch from Lena');
    expect(wallLine(undefined, 'the Arch', ME, 100, false)).toBe('Open · one send takes the Arch');
    // No points on it yet, and the standings aren't full: you have none.
    expect(wallLine(layer({ id: 'lena', name: 'Lena' }, [['lena', 100]]), 'the Arch', ME, 100, false)).toBe('2 sends take the Arch from Lena');
    expect(wallLine(layer({ id: ME, name: 'Me' }, [[ME, 220], ['lena', 100]]), 'the Arch', ME, 100, false)).toBe('You hold the Arch · Lena needs 2 sends');
  });
});
