import { describe, expect, it } from 'vitest';
import type { LayerStateDTO } from '@vekt/shared';
import { crownLine, crownText } from './crown';

type Who = { id: string; name: string; character?: boolean };
const SAM: Who = { id: 'sam', name: 'Sam' };
const LENA: Who = { id: 'lena', name: 'Lena' };
const ME: Who = { id: 'me', name: 'Mat' };
const BOT: Who = { id: 'bot', name: 'Bot', character: true };

let n = 0;
/** A wall held by `who` (null = open). `live` is the holder's points, `mine` yours. */
const wall = (who: Who | null, live = 0, mine?: number): LayerStateDTO => {
  n += 1;
  const standings = who ? [{ userId: who.id, displayName: who.name, live }] : [];
  if (mine !== undefined) standings.push({ userId: 'me', displayName: 'Mat', live: mine });
  return {
    key: `w${n}`,
    unit: `Wall ${n}`,
    unitKind: 'wall',
    holder: who ? { userId: who.id, displayName: who.name, ...(who.character ? { character: true } : {}) } : null,
    heldPct: 0,
    contested: false,
    fading: false,
    standings,
  } as LayerStateDTO;
};
const walls = (who: Who | null, count: number, live = 0, mine?: number) => Array.from({ length: count }, () => wall(who, live, mine));

describe('crownLine', () => {
  it('open crown: no holders, signed in says one send takes a wall', () => {
    const line = crownLine([wall(null), wall(null)], 'me', 10);
    expect(line.holders).toEqual([]);
    expect(crownText(line)).toEqual({ left: 'Crown open', right: '1 send takes a wall' });
    expect(crownText(crownLine([wall(null)], null, 10))).toEqual({ left: 'Crown open', right: null });
  });

  it('Sam 9 and you 4 with dear walls', () => {
    const layers = [...walls(SAM, 9, 20, 0), ...walls(ME, 4, 5)];
    const line = crownLine(layers, 'me', 10);
    expect(line.count).toBe(9);
    expect(line.mine).toBe(4);
    expect(line.holders).toEqual([{ userId: 'sam', name: 'Sam' }]);
    // Each Sam wall costs floor(20/10)+1 = 3; B is empty, so k=3 (need 9-6-4+1=0) is the only route: 9 sends.
    expect(line.sendsToCrown).toBe(9);
    expect(crownText(line)).toEqual({ left: 'Crown Sam · 9', right: 'You 4 · 9 sends to it' });
  });

  it('mixes takes from the holder with open walls', () => {
    const layers = [...walls(SAM, 9), ...walls(ME, 4), wall(null), wall(null)];
    // all costs 1: need = 9-2k-4+1 = 6-2k; k=3 -> j=0, cost 3... k=2 -> j=2, cost 4. min 3.
    expect(crownLine(layers, 'me', 10).sendsToCrown).toBe(3);
    // Sam's walls cost 2 each (live 10 vs 0 at perSend 10): k=3 -> 6, k=2 -> 4+2=6, k=1 needs j=4 > |B|=2. Min 6.
    const dear = [...walls(SAM, 9, 10), ...walls(ME, 4), wall(null), wall(null)];
    expect(crownLine(dear, 'me', 10).sendsToCrown).toBe(6);
  });

  it('you wear it alone, Sam 2 behind', () => {
    const line = crownLine([...walls(ME, 9), ...walls(SAM, 7)], 'me', 10);
    expect(line.sendsToCrown).toBeNull();
    expect(line.behind).toBe(2);
    expect(crownText(line)).toEqual({ left: 'You wear the crown · 9', right: 'Sam is 2 walls behind' });
  });

  it('you wear it alone, 1 wall behind, and no runner-up', () => {
    expect(crownText(crownLine([...walls(ME, 3), ...walls(SAM, 2)], 'me', 10)).right).toBe('Sam is 1 wall behind');
    expect(crownText(crownLine([...walls(ME, 3), ...walls(BOT, 5)], 'me', 10))).toEqual({ left: 'You wear the crown · 3', right: null });
  });

  it('a tie between Sam and Lena at 9', () => {
    const line = crownLine([...walls(SAM, 9), ...walls(LENA, 9), ...walls(ME, 2)], 'me', 10);
    expect(line.holders.map((h) => h.name)).toEqual(['Sam', 'Lena']);
    expect(crownText(line).left).toBe('Crown Sam and Lena · 9');
    // Tie among others: must end strictly above 9. All costs 1, mine 2, k from Sam: need = 9-k-2+1 = 8-k; k=7 -> 7 sends needs j=1 invalid(B has Lena's 9 walls -> j=1 ok) => k=7+1=8? k=8,j=0 -> 8; k=7,j=1 -> 8. So 8.
    expect(line.sendsToCrown).toBe(8);
  });

  it('three or more holders in a tie', () => {
    const cat: Who = { id: 'cat', name: 'Cat' };
    const line = crownLine([...walls(SAM, 3), ...walls(LENA, 3), ...walls(cat, 3)], 'me', 10);
    expect(crownText(line).left).toBe('Crown Sam and 2 others · 3');
  });

  it('you are in a tie: shown as You and one send to it', () => {
    const line = crownLine([...walls(SAM, 9), ...walls(ME, 9)], 'me', 10);
    expect(line.holders).toHaveLength(2);
    expect(line.sendsToCrown).toBe(1);
    expect(crownText(line)).toEqual({ left: 'Crown Sam and You · 9', right: 'You 9 · 1 send to it' });
    const first = crownLine([...walls(ME, 9), ...walls(SAM, 9), wall(null)], 'me', 10);
    expect(crownText(first)).toEqual({ left: 'Crown You and Sam · 9', right: 'You 9 · 1 send to it' });
  });

  it('you hold none', () => {
    const line = crownLine(walls(SAM, 4), 'me', 10);
    expect(line.mine).toBe(0);
    expect(crownText(line)).toEqual({ left: 'Crown Sam · 4', right: 'You: take your first wall' });
  });

  it('signed out', () => {
    const line = crownLine(walls(SAM, 4), null, 10);
    expect(line.mine).toBeNull();
    expect(line.sendsToCrown).toBeNull();
    expect(crownText(line)).toEqual({ left: 'Crown Sam · 4', right: null });
  });

  it('a character holding the most walls is not the crown', () => {
    const line = crownLine([...walls(BOT, 8), ...walls(SAM, 3), ...walls(ME, 1)], 'me', 10);
    expect(line.holders).toEqual([{ userId: 'sam', name: 'Sam' }]);
    expect(line.count).toBe(3);
    // Sam 3, you 1, all costs 1, character walls are in B: k=0 needs j=3 -> 3; k=1 j=1 -> 2; k=2 -> j=0 -> 2. min 2.
    expect(line.sendsToCrown).toBe(2);
  });

  it('taking from the holder is cheaper: Sam 3, you 1, costs 1 -> 2 sends', () => {
    const line = crownLine([...walls(SAM, 3), ...walls(ME, 1)], 'me', 10);
    expect(line.sendsToCrown).toBe(2);
    expect(crownText(line).right).toBe('You 1 · 2 sends to it');
  });

  it('1 send to it', () => {
    const line = crownLine([...walls(SAM, 2), ...walls(ME, 1)], 'me', 10);
    expect(crownText(line).right).toBe('You 1 · 1 send to it');
  });

  it('no route falls back to You {mine}', () => {
    const line = { holders: [{ userId: 'sam', name: 'Sam' }], count: 3, mine: 1, sendsToCrown: null, behind: null, runnerUp: null, youHold: false };
    expect(crownText(line)).toEqual({ left: 'Crown Sam · 3', right: 'You 1' });
  });

  it('skips region layers', () => {
    const region = { ...wall(SAM), unitKind: 'region' as const };
    expect(crownLine([region, region, wall(LENA)], 'me', 10).holders).toEqual([{ userId: 'lena', name: 'Lena' }]);
  });
});
