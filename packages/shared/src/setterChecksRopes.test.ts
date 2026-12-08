// Rope walls in checkDay (round 3, track R): the owner's rules for a Katy setting day, 2026-12-07.
import { describe, expect, it } from 'vitest';
import { checkDay, type CheckColor, type CheckInput, type CheckSlot } from './setterChecks';
import { anchorLayout } from './setterRopes';

const COLORS: CheckColor[] = [
  { id: 'red', name: 'Red', family: 'warm' },
  { id: 'orange', name: 'Orange', family: 'warm' },
  { id: 'pink', name: 'Pink', family: 'warm' },
  { id: 'yellow', name: 'Yellow', family: 'warm' },
  { id: 'green', name: 'Green', family: 'cool' },
  { id: 'blue', name: 'Blue', family: 'cool' },
  { id: 'purple', name: 'Purple', family: 'cool' },
  { id: 'black', name: 'Black', family: 'neutral' },
];

// Anchors 1 to 8 holding 1, 2, 1, 2…: places 0..11 sit on anchors 1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8.
// So stretch 0 (places 0, 1) straddles anchors 1 and 2, stretch 2 (places 4, 5) is both on anchor 4.
const ROPE = 'r1';
let n = 0;
/** A route at place `p` (0..11) on the rope wall. */
const route = (p: number, o: Partial<CheckSlot> = {}): CheckSlot => ({
  id: `r${String(++n).padStart(3, '0')}`, wallId: ROPE, wallName: 'The Bow', structure: 'The Bow', wallOrder: 0,
  colorId: 'blue', grade: 7, tags: [], staffId: 'a', stretch: Math.floor(p / 2), pos: p % 2, live: false, ...o,
});
const input = (slots: CheckSlot[], extra: Partial<CheckInput> = {}): CheckInput => ({
  slots, colors: COLORS, clashes: [['green', 'red']], staffNames: { a: 'Ana', b: 'Jared' }, stretchSize: { [ROPE]: 2 },
  kinds: { [ROPE]: 'rope' }, layouts: { [ROPE]: anchorLayout(1, 8, null)! }, blends: [['red', 'pink', 'orange']], ...extra,
});
const texts = (slots: CheckSlot[], extra: Partial<CheckInput> = {}) => checkDay(input(slots, extra)).map((w) => w.text);

describe('one anchor', () => {
  it('red and orange on one anchor warn at once, with the blend wording, and first', () => {
    const red = route(4, { colorId: 'red', grade: 8, staffId: 'b' });
    const orange = route(5, { colorId: 'orange', grade: 9, staffId: 'b' });
    const dup = [route(0, { colorId: 'green', grade: 3 }), route(11, { colorId: 'green', grade: 3, staffId: 'a' })];
    const out = checkDay(input([...dup, red, orange]));
    expect(out[0]).toMatchObject({ kind: 'clash-neighbour', slotIds: [red.id, orange.id], staffIds: ['b'], text: "Jared's red 5.10b and Jared's orange 5.10c on anchor 4 will blend together" });
    expect(out.map((w) => w.kind)).toContain('duplicate');
  });
  it('two warm routes on one anchor warn, firmly', () => {
    expect(texts([route(4, { colorId: 'red', grade: 8 }), route(5, { colorId: 'yellow', grade: 9 })], { me: 'a' })).toEqual([
      'Your red 5.10b and your yellow 5.10c on anchor 4 are both warm: one anchor needs a warm and a cool',
    ]);
  });
  it('two cool routes on one anchor warn too', () => {
    expect(texts([route(1, { colorId: 'blue', grade: 2 }), route(2, { colorId: 'purple', grade: 5, staffId: 'b' })])).toEqual([
      "Ana's blue 5.5 and Jared's purple 5.8 on anchor 2 are both cool: one anchor needs a warm and a cool",
    ]);
  });
  it('a warm and a cool on one anchor are fine', () => {
    expect(texts([route(4, { colorId: 'red', grade: 8 }), route(5, { colorId: 'blue', grade: 9 })])).toEqual([]);
  });
  it('red next to green on one anchor is hard to tell apart', () => {
    expect(texts([route(4, { colorId: 'red', grade: 8 }), route(5, { colorId: 'green', grade: 9 })])).toEqual([
      "Ana's red 5.10b and Ana's green 5.10c on anchor 4: hard to tell apart",
    ]);
  });
});

describe('neighbouring anchors', () => {
  it('red on anchor 3 beside green on anchor 4 warns both setters', () => {
    const red = route(3, { colorId: 'red', grade: 8, staffId: 'a' }); // anchor 3
    const green = route(4, { colorId: 'green', grade: 9, staffId: 'b' }); // anchor 4
    const [w, ...rest] = checkDay(input([red, green]));
    expect(rest).toEqual([]);
    expect(w).toMatchObject({ kind: 'clash-neighbour', staffIds: ['a', 'b'], text: "Ana's red 5.10b on anchor 3 is next to Jared's green 5.10c on anchor 4: hard to tell apart" });
  });
  it('black beside anything does not warn', () => {
    expect(texts([route(3, { colorId: 'black', grade: 8 }), route(4, { colorId: 'black', grade: 9, staffId: 'b' }), route(5, { colorId: 'red', grade: 10, staffId: 'b' })])).toEqual([]);
  });
  it('pink beside orange across anchors uses the blend wording', () => {
    expect(texts([route(0, { colorId: 'pink', grade: 4 }), route(1, { colorId: 'orange', grade: 6 })])).toEqual([
      "Ana's pink 5.7 on anchor 1 is next to Ana's orange 5.9 on anchor 2: they blend together on a rope",
    ]);
  });
  it('same family across anchors is only a mild note', () => {
    expect(texts([route(0, { colorId: 'blue', grade: 4 }), route(1, { colorId: 'purple', grade: 6 })])).toEqual([
      "Ana's blue 5.7 on anchor 1 is next to Ana's purple 5.9 on anchor 2: both cool colours, alternate where you can",
    ]);
  });
  it('anchors with a gap between them are not neighbours', () => {
    expect(texts([route(0, { colorId: 'red', grade: 4 }), route(3, { colorId: 'green', grade: 6 })])).toEqual([]);
  });
});

describe('a pair and the wall', () => {
  it('two of one grade or one colour in a pair warn; neighbouring grades do not', () => {
    expect(texts([route(4, { colorId: 'red', grade: 8 }), route(5, { colorId: 'blue', grade: 8 })])).toEqual(['Two 5.10b routes in one pair (The Bow, pair 3)']);
    expect(texts([route(4, { colorId: 'black', grade: 8 }), route(5, { colorId: 'black', grade: 9 })])).toEqual([]);
  });
  it('a duplicate is the same colour and grade on the same wall', () => {
    expect(texts([route(0, { colorId: 'blue', grade: 7 }), route(10, { colorId: 'blue', grade: 7 })])).toEqual(['Two blue 5.10a routes on The Bow']);
  });
  it('the leftover pool is not judged on a rope wall', () => {
    expect(texts([route(0, { colorId: 'blue', grade: 7 }), route(0, { colorId: 'red', grade: 3, stretch: null, pos: null }), route(0, { colorId: 'green', grade: 3, stretch: null, pos: null, staffId: null })])).toEqual([]);
  });
  it('a rope wall without anchors set is labelled in 5.x but checked place by place', () => {
    expect(texts([route(0, { colorId: 'red', grade: 7 }), route(1, { colorId: 'orange', grade: 8 })], { layouts: {} })).toEqual([
      "Ana's red 5.10a is next to Ana's orange 5.10b: both warm colours",
    ]);
  });
});
