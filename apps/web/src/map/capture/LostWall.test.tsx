import type { GymPayload, LayerStateDTO } from '@vekt/shared';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Eyes } from '../territoryView';
import { LostWall, lostOn, type Lost } from './LostWall';
import type { Target } from './predict';

const payload = {
  walls: [{ id: 'w', name: 'Wave Wall 5' }],
  climbs: ['V4', 'V5', 'V5', 'V6'].map((grade, i) => ({ id: `c${i}`, wallId: 'w', grade, holdColor: '#2F6FD0' })),
} as unknown as GymPayload;
const p = (userId: string, displayName: string, live: number, ink: 'blue' | 'pink' = 'blue') => ({ userId, displayName, ink, live });
const wall = (standings: ReturnType<typeof p>[]): LayerStateDTO => ({ key: 'w', unit: 'w', unitKind: 'wall', holder: standings[0] ?? null, heldPct: 0.6, contested: false, fading: false, standings });
const eyes: Eyes = { me: { id: 'me', ink: 'pink' }, hiddenIds: new Set(), nameFor: (_, n) => n };
const maya = wall([p('maya', 'Maya', 400), p('sam', 'Sam', 390), p('me', 'Me', 380, 'pink')]);
const way = (i: number, adds = 30) => ({ climbId: `c${i}`, points: 120, adds });
const target = (sends: number, n: number): Target => ({ sends, ways: Array.from({ length: n }, (_, i) => way(i)) });
const html = (lost: Lost | null) => renderToStaticMarkup(<LostWall lost={lost!} onClose={() => {}} onClimb={() => {}} />);
const text = (lost: Lost | null) => html(lost).replace(/<br\/>/g, ' ').replace(/<\/?span[^>]*>/g, '').replace(/<[^>]+>/g, '|');

describe('lostOn: what is true about a wall I lost', () => {
  it('the score is its holder against me, whoever stands between us', () => {
    const l = lostOn(payload, maya, eyes, null)!;
    expect([l.holder.name, l.holder.points, l.mine.name, l.mine.points]).toEqual(['Maya', 400, 'You', 380]);
  });
  it('nothing to say when I hold it, nobody does, or my points are not known', () => {
    expect(lostOn(payload, wall([p('me', 'Me', 380, 'pink'), p('maya', 'Maya', 370)]), eyes, null)).toBeNull();
    expect(lostOn(payload, wall([]), eyes, null)).toBeNull();
    expect(lostOn(payload, undefined, eyes, null)).toBeNull();
    expect(lostOn(payload, wall([p('maya', 'Maya', 400), p('sam', 'Sam', 390)]), eyes, null)).toBeNull();
  });
  it('a climber with my ink is told apart from me', () => {
    const l = lostOn(payload, wall([p('maya', 'Maya', 400, 'pink'), p('me', 'Me', 380, 'pink')]), eyes, null)!;
    expect(l.mine.hex).not.toBe(l.holder.hex);
  });
  it('a hidden climber keeps the name I see them by', () => {
    const l = lostOn(payload, maya, { ...eyes, hiddenIds: new Set(['maya']), nameFor: (id, n) => (id === 'maya' ? 'A climber' : n) }, null);
    expect(text(l)).toContain('A climber took Wave Wall 5');
  });
});

describe('LostWall', () => {
  it('a wall whose name takes "the" gets it, as in the inbox', () => {
    expect(text(lostOn({ ...payload, walls: [{ ...payload.walls[0]!, name: 'Arch' }] }, maya, eyes, null))).toContain('Maya took the Arch');
  });
  it('one send: the easiest three, and the wall lights them all', () => {
    const l = lostOn(payload, maya, eyes, target(1, 4))!;
    expect(text(l)).toContain('Send one to take it back');
    expect(html(l).match(/data-lost-climb=/g)).toHaveLength(3);
    expect(l.lit.size).toBe(4);
  });
  it('a climb set without a grade reads as it does on the wall', () => {
    const unset = { ...payload, climbs: [{ ...payload.climbs[0]!, grade: 'V?', gradeNumeric: 4 }] };
    expect(text(lostOn(unset, maya, eyes, target(1, 1)))).toContain('V4');
  });
  it('two or three sends: it says all of them are needed', () => {
    expect(text(lostOn(payload, maya, eyes, target(2, 2)))).toContain('Send both to take it back');
    expect(text(lostOn(payload, maya, eyes, target(3, 3)))).toContain('Send all three to take it back');
  });
  it('nothing within reach: the score only', () => {
    expect(text(lostOn(payload, maya, eyes, null))).not.toContain('take it back');
  });
});
