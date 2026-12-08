import { describe, expect, it } from 'vitest';
import { structureOf } from './wallNames';
import { anchorLayout } from './setterRopes';
import { CHECK_LIMITS, DUPLICATE_NEAR, MILD_KINDS, checkDay, familyOfName, newWarnings, type CheckColor, type CheckInput, type CheckSlot, type WarningKind } from './setterChecks';

const COLORS: CheckColor[] = [
  { id: 'orange', name: 'Orange', family: 'warm' },
  { id: 'red', name: 'Red', family: 'warm' },
  { id: 'green', name: 'Green', family: 'cool' },
  { id: 'blue', name: 'Blue', family: 'cool' },
  { id: 'black', name: 'Black', family: 'neutral' },
];

const WALLS: Record<string, { name: string; structure: string; order: number }> = {
  w13: { name: 'Comp Wall 13', structure: 'Comp Wall', order: 0 },
  w14: { name: 'Comp Wall 14', structure: 'Comp Wall', order: 1 },
  w15: { name: 'Comp Wall 15', structure: 'Comp Wall', order: 2 },
  g19: { name: 'Geo 19', structure: 'Geo', order: 0 },
};

let n = 0;
const slot = (o: Partial<CheckSlot> & { wallId?: string }): CheckSlot => {
  const wallId = o.wallId ?? 'w13';
  const w = WALLS[wallId]!;
  return {
    id: `s${String(++n).padStart(3, '0')}`, wallId, wallName: w.name, structure: w.structure, wallOrder: w.order,
    colorId: 'orange', grade: 5, tags: [], staffId: 'a', stretch: 0, pos: 0, live: false, ...o,
  };
};
const input = (slots: CheckSlot[], extra: Partial<CheckInput> = {}): CheckInput => ({
  slots, colors: COLORS, clashes: [], staffNames: { a: 'Ana', b: 'Jared' },
  stretchSize: { w13: 4, w14: 4, w15: 4, g19: 4 }, ...extra,
});
const only = (kind: WarningKind, slots: CheckSlot[], extra: Partial<CheckInput> = {}) => checkDay(input(slots, extra)).filter((w) => w.kind === kind);
const kinds = (slots: CheckSlot[], extra: Partial<CheckInput> = {}): WarningKind[] => checkDay(input(slots, extra)).map((w) => w.kind);

describe('structureOf / familyOfName', () => {
  it('finds a wall in its structure, or makes it its own', () => {
    expect(structureOf('sst', 'Zone 15')).toEqual({ name: 'Comp Wall', order: 2 });
    expect(structureOf('sst', 'Nowhere')).toEqual({ name: 'Nowhere', order: 0 });
  });
  it('sorts colour names into families', () => {
    expect(familyOfName('Light Blue')).toBe('cool');
    expect(familyOfName('Black')).toBe('neutral');
    expect(familyOfName('Hot Pink')).toBe('warm');
  });
});

describe('duplicate', () => {
  it('fires for two orange V5s across walls of one structure, naming both walls', () => {
    const a = slot({ wallId: 'w13' }), b = slot({ wallId: 'w15' });
    const w = only('duplicate', [a, b]);
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ kind: 'duplicate', slotIds: [a.id, b.id], text: 'Two orange V5s on Comp Wall (Comp Wall 13 and Comp Wall 15)' });
  });
  it('names the one wall when both are on it', () => {
    expect(only('duplicate', [slot({ pos: 0 }), slot({ pos: 2 })])[0]?.text).toBe('Two orange V5s on Comp Wall 13');
  });
  it('does not fire across two structures', () => {
    expect(only('duplicate', [slot({ wallId: 'w13' }), slot({ wallId: 'g19' })])).toEqual([]);
  });
  it('does not fire across two unrelated walls outside any structure (Review Focus 2)', () => {
    const x = slot({ wallId: 'w13', structure: 'Cave', wallName: 'Cave' });
    const y = slot({ wallId: 'w14', structure: 'Slab', wallName: 'Slab' });
    expect(only('duplicate', [x, y])).toEqual([]);
  });
  it('counts a live climb', () => {
    expect(only('duplicate', [slot({ wallId: 'w13' }), slot({ wallId: 'w15', live: true, stretch: null, pos: null, staffId: null })])).toHaveLength(1);
  });
  it('does not report a group made only of live climbs', () => {
    const live = (wallId: string) => slot({ wallId, live: true, stretch: null, pos: null, staffId: null });
    expect(only('duplicate', [live('w13'), live('w15')])).toEqual([]);
    expect(only('duplicate', [live('w13'), live('w15'), slot({ wallId: 'w14' })])[0]?.slotIds).toHaveLength(3);
  });
  it('ignores a missing grade or colour (Review Focus 5)', () => {
    expect(only('duplicate', [slot({ grade: null, pos: 0 }), slot({ grade: null, pos: 2 })])).toEqual([]);
    expect(only('duplicate', [slot({ colorId: null, pos: 0 }), slot({ colorId: null, pos: 2 })])).toEqual([]);
  });
});

/** A slot at place `i` along its wall (stretches of 4). */
const at = (i: number, o: Partial<CheckSlot> = {}) => slot({ stretch: Math.floor(i / 4), pos: i % 4, ...o });
/** `count` pool slots that raise nothing themselves: they only give a wall its length. */
const fill = (wallId: string, count: number) => Array.from({ length: count }, () => slot({ wallId, colorId: 'black', grade: null, staffId: null, stretch: null, pos: null }));
const liveOn = (wallId: string, o: Partial<CheckSlot> = {}) => slot({ wallId, live: true, stretch: null, pos: null, staffId: null, ...o });

describe('duplicate by distance (round 4)', () => {
  it('the limit is 15 places', () => expect(DUPLICATE_NEAR).toBe(15));
  it('same pair 14 places apart warns', () => {
    const a = at(0), b = at(14);
    expect(only('duplicate', [a, b]).map((w) => w.slotIds)).toEqual([[a.id, b.id]]);
    expect(only('duplicate-far', [a, b])).toEqual([]);
  });
  it('same pair 15 places apart is a far note', () => {
    const a = at(0), b = at(15);
    expect(only('duplicate', [a, b])).toEqual([]);
    expect(only('duplicate-far', [a, b])).toMatchObject([{ slotIds: [a.id, b.id], staffIds: ['a'], text: 'Two orange V5s far apart on Comp Wall 13' }]);
  });
  it('counts distance across the walls of one structure', () => {
    // Comp Wall 13 holds 12 climbs: its last place and the 3rd place of Comp Wall 14 are 3 apart
    const end = at(11), near = at(2, { wallId: 'w14' });
    expect(only('duplicate', [end, ...fill('w13', 11), near])).toMatchObject([{ slotIds: [end.id, near.id], text: 'Two orange V5s on Comp Wall (Comp Wall 13 and Comp Wall 14)' }]);
    // its first place and the 4th place of Comp Wall 14 are 15 apart
    const start = at(0), far = at(3, { wallId: 'w14' });
    const slots = [start, ...fill('w13', 11), far];
    expect(only('duplicate', slots)).toEqual([]);
    expect(only('duplicate-far', slots).map((w) => w.text)).toEqual(['Two orange V5s far apart on Comp Wall (Comp Wall 13 and Comp Wall 14)']);
  });
  it('a wall of another structure between them in the list adds no distance', () => {
    expect(only('duplicate', [at(0), ...fill('g19', 30), at(0, { wallId: 'w14' })])).toHaveLength(1);
  });
  it("live climbs count in their wall's order", () => {
    // a live wall takes its place in the structure; where on it a live climb sits is not known, so it counts as anywhere on that wall
    const mine = at(0);
    expect(only('duplicate', [mine, ...fill('w13', 11), liveOn('w14')])).toHaveLength(1);
    const beyond = [mine, ...fill('w13', 11), ...Array.from({ length: 5 }, () => liveOn('w14', { colorId: 'blue', grade: 1 })), liveOn('w15')];
    expect(only('duplicate', beyond)).toEqual([]);
    expect(only('duplicate-far', beyond)).toHaveLength(1);
  });
  it('a chain of near pairs is one warning, even when its ends are far apart', () => {
    const [a, b, c] = [at(0), at(10), at(20)];
    expect(only('duplicate', [a, b, c]).map((w) => w.text)).toEqual(['Three orange V5s on Comp Wall 13']);
    expect(only('duplicate-far', [a, b, c])).toEqual([]);
  });
  it('two close together and one far away: the near pair warns and one note names all three', () => {
    const [a, b, c] = [at(0), at(2), at(20)];
    expect(only('duplicate', [a, b, c]).map((w) => w.slotIds)).toEqual([[a.id, b.id]]);
    expect(only('duplicate-far', [a, b, c]).map((w) => w.slotIds)).toEqual([[a.id, b.id, c.id]]);
  });
  it('a pool slot has no place yet: it counts as anywhere on its wall', () => {
    const pool = (wallId: string) => slot({ wallId, staffId: null, stretch: null, pos: null });
    expect(only('duplicate', [at(0), pool('w13')])).toHaveLength(1);
    const far = [at(0), ...fill('w13', 15), pool('w14')];
    expect(only('duplicate', far)).toEqual([]);
    expect(only('duplicate-far', far)).toHaveLength(1);
  });
  it('live climbs far from every planned one still raise the note, never the warning', () => {
    const slots = [at(0), ...fill('w13', 15), liveOn('w14'), liveOn('w14')];
    expect(only('duplicate', slots)).toEqual([]);
    expect(only('duplicate-far', slots).map((w) => w.text)).toEqual(['Three orange V5s far apart on Comp Wall (Comp Wall 13 and Comp Wall 14)']);
  });
});

describe('grade-neighbour (round 4)', () => {
  const pair = (a: Partial<CheckSlot>, b: Partial<CheckSlot>, extra: Partial<CheckInput> = {}) =>
    only('grade-neighbour', [slot({ colorId: 'red', staffId: 'a', ...a }), slot({ colorId: 'green', staffId: 'b', ...b })], { me: 'a', ...extra });
  it('same grade next door across a stretch boundary', () => {
    expect(pair({ stretch: 0, pos: 3 }, { stretch: 1, pos: 0 })).toMatchObject([{ staffIds: ['a', 'b'], text: "Your red V5 is next to Jared's green V5: same grade" }]);
    expect(pair({ stretch: 0, pos: 2 }, { stretch: 1, pos: 0 })).toEqual([]);
    expect(pair({ stretch: 0, pos: 3 }, { stretch: 1, pos: 0, grade: 6 })).toEqual([]);
  });
  it('across two walls of one structure', () => {
    expect(pair({ wallId: 'w13', stretch: 0, pos: 3 }, { wallId: 'w14', stretch: 0, pos: 0 })).toHaveLength(1);
    expect(pair({ wallId: 'w13', stretch: 0, pos: 3 }, { wallId: 'g19', stretch: 0, pos: 0 })).toEqual([]);
  });
  it("not on a rope wall's same anchor", () => {
    const rope = { kinds: { w13: 'rope' as const }, stretchSize: { w13: 2 } };
    // places 1 and 2 share anchor 2 of a 1, 2, 1, 2… wall
    expect(pair({ stretch: 0, pos: 1 }, { stretch: 1, pos: 0 }, { ...rope, layouts: { w13: anchorLayout(1, 8, null)! } })).toEqual([]);
    expect(pair({ stretch: 0, pos: 1 }, { stretch: 1, pos: 0 }, rope)).toEqual([]); // a rope wall with no anchors set is left alone too
  });
  it('not inside one stretch (that is a hand repeat), not without a grade, not for the same colour (that is a duplicate)', () => {
    expect(pair({ pos: 0 }, { pos: 1 })).toEqual([]);
    expect(pair({ stretch: 0, pos: 3, grade: null }, { stretch: 1, pos: 0, grade: null })).toEqual([]);
    expect(pair({ stretch: 0, pos: 3 }, { stretch: 1, pos: 0, colorId: 'red' })).toEqual([]);
  });
  it('is mild and never outranks a colour warning', () => {
    expect(MILD_KINDS).toEqual(['duplicate-far', 'grade-neighbour', 'style-cluster']);
    const a = slot({ colorId: 'red', grade: 5, stretch: 0, pos: 3 }), b = slot({ colorId: 'orange', grade: 5, stretch: 1, pos: 0, staffId: 'b' });
    expect(kinds([a, b, at(30)])).toEqual(['family-neighbour', 'grade-neighbour', 'duplicate-far']);
  });
});

describe('neighbours', () => {
  it('same colour next to each other in a stretch', () => {
    expect(kinds([slot({ grade: 3, pos: 0 }), slot({ grade: 4, pos: 1 })])).toContain('same-colour-neighbour');
    expect(kinds([slot({ grade: 3, pos: 0 }), slot({ grade: 4, pos: 2 })])).not.toContain('same-colour-neighbour');
  });
  it('across a stretch break: pos 3 of stretch 0 and pos 0 of stretch 1', () => {
    expect(kinds([slot({ grade: 3, stretch: 0, pos: 3 }), slot({ grade: 4, stretch: 1, pos: 0 })])).toContain('same-colour-neighbour');
    expect(kinds([slot({ grade: 3, stretch: 0, pos: 2 }), slot({ grade: 4, stretch: 1, pos: 0 })])).not.toContain('same-colour-neighbour');
  });
  it('across walls: last placed of order 0 and first of order 1 in one structure', () => {
    const a = slot({ wallId: 'w13', grade: 3, stretch: 0, pos: 0 });
    const b = slot({ wallId: 'w13', grade: 4, stretch: 0, pos: 2 });
    const c = slot({ wallId: 'w14', grade: 6, stretch: 0, pos: 1 });
    const d = slot({ wallId: 'w14', grade: 7, stretch: 0, pos: 3 });
    const w = checkDay(input([a, b, c, d])).filter((x) => x.kind === 'same-colour-neighbour');
    expect(w.map((x) => x.slotIds)).toEqual([[b.id, c.id]]);
  });
  it('pairs walls only when they stand side by side: 13 and 15 with nothing on 14 are not neighbours; 13 and 14 are', () => {
    const a = slot({ wallId: 'w13', grade: 3, pos: 0 });
    const c = slot({ wallId: 'w15', grade: 6, pos: 0 });
    expect(kinds([a, c])).not.toContain('same-colour-neighbour');
    const b = slot({ wallId: 'w14', grade: 6, pos: 0 });
    expect(kinds([a, b])).toContain('same-colour-neighbour');
    const g = slot({ wallId: 'g19', grade: 6, pos: 0 });
    expect(kinds([a, g])).not.toContain('same-colour-neighbour');
  });
  it('family: warm next to warm fires, neutral next to warm does not', () => {
    const warm = [slot({ colorId: 'orange', grade: 3, pos: 0 }), slot({ colorId: 'red', grade: 4, pos: 1 })];
    expect(kinds(warm)).toContain('family-neighbour');
    const neutral = [slot({ colorId: 'orange', grade: 3, pos: 0 }), slot({ colorId: 'black', grade: 4, pos: 1 })];
    expect(kinds(neutral)).not.toContain('family-neighbour');
  });
  it('one warning per pair: same colour is not also a family warning; a clash pair is not also a family warning', () => {
    expect(kinds([slot({ colorId: 'orange', grade: 3, pos: 0 }), slot({ colorId: 'orange', grade: 4, pos: 1 })])).toContain('same-colour-neighbour');
    expect(kinds([slot({ colorId: 'orange', grade: 3, pos: 0 }), slot({ colorId: 'orange', grade: 4, pos: 1 })])).not.toContain('family-neighbour');
    const a = slot({ colorId: 'orange', grade: 3, pos: 0 }), b = slot({ colorId: 'red', grade: 4, pos: 1 });
    expect(kinds([a, b], { clashes: [['orange', 'red']] }).filter((k) => k.endsWith('-neighbour'))).toEqual(['clash-neighbour']);
  });
  it('clash: red next to green names both setters', () => {
    const a = slot({ colorId: 'red', grade: 3, pos: 0, staffId: 'a' }), b = slot({ colorId: 'green', grade: 4, pos: 1, staffId: 'b' });
    const w = checkDay(input([a, b], { clashes: [['green', 'red']] }));
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ kind: 'clash-neighbour', staffIds: ['a', 'b'], text: "Ana's red V3 is next to Jared's green V4: hard to tell apart" });
    expect(kinds([a, b])).toEqual([]);
  });
  it('speaks to the reader: my own climb reads "Your", and each neighbour text says why', () => {
    const a = slot({ colorId: 'red', grade: 3, pos: 0, staffId: 'a' });
    const text = (b: Partial<CheckSlot>, extra: Partial<CheckInput> = {}) => checkDay(input([a, slot({ grade: 4, pos: 1, staffId: 'b', ...b })], { me: 'a', ...extra }))[0]?.text;
    expect(text({ colorId: 'red' })).toBe("Your red V3 is next to Jared's red V4: same colour");
    expect(text({ colorId: 'orange' })).toBe("Your red V3 is next to Jared's orange V4: both warm colours");
    expect(text({ colorId: 'green' }, { clashes: [['green', 'red']] })).toBe("Your red V3 is next to Jared's green V4: hard to tell apart");
    const cool = checkDay(input([slot({ colorId: 'green', grade: 3, pos: 0, staffId: 'a' }), slot({ colorId: 'blue', grade: 4, pos: 1, staffId: 'b' })], { me: 'b' }));
    expect(cool[0]?.text).toBe("Ana's green V3 is next to your blue V4: both cool colours");
  });
  it('pool slots never fire', () => {
    expect(kinds([slot({ grade: 3, stretch: null, pos: null }), slot({ grade: 4, stretch: null, pos: null })])).toEqual([]);
  });
});

describe('hand-repeat', () => {
  it('two V4s in one stretch fires; one in each of two stretches does not', () => {
    expect(only('hand-repeat', [slot({ grade: 4, colorId: 'orange', pos: 0 }), slot({ grade: 4, colorId: 'black', pos: 2 })])).toHaveLength(1);
    expect(only('hand-repeat', [slot({ grade: 4, colorId: 'orange', stretch: 0 }), slot({ grade: 4, colorId: 'black', stretch: 1 })])).toEqual([]);
  });
  it('the same colour twice in a stretch fires', () => {
    expect(only('hand-repeat', [slot({ grade: 3, pos: 0 }), slot({ grade: 5, pos: 2 })])).toHaveLength(1);
  });
  it('black is an exception: two blacks in one stretch, or side by side, are fine; two black V5s on one structure are still a duplicate', () => {
    const blacks = [slot({ colorId: 'black', grade: 3, pos: 0 }), slot({ colorId: 'black', grade: 5, pos: 1 })];
    expect(kinds(blacks)).toEqual([]);
    expect(only('hand-repeat', [slot({ colorId: 'black', grade: 4, pos: 0 }), slot({ colorId: 'black', grade: 4, pos: 2 })]).map((w) => w.text)).toEqual(['Two V4s in one stretch (Comp Wall 13, stretch 1)']);
    expect(only('duplicate', [slot({ colorId: 'black', wallId: 'w13' }), slot({ colorId: 'black', wallId: 'w15' })])).toHaveLength(1);
  });
});

describe('hand-bunched', () => {
  const full = (grades: (number | null)[]) => grades.map((g, i) => slot({ grade: g, pos: i, colorId: ['orange', 'red', 'green', 'blue'][i], stretch: 0 }));
  it('V0..V3 in a full stretch fires; V1,V3,V4,V5 does not', () => {
    expect(kinds(full([0, 1, 2, 3]))).toContain('hand-bunched');
    expect(kinds(full([1, 3, 4, 5]))).not.toContain('hand-bunched');
  });
  it('three slots in a size-4 stretch does not', () => {
    expect(kinds(full([0, 1, 2]))).not.toContain('hand-bunched');
  });
  it('a full stretch with a missing grade does not', () => {
    expect(kinds(full([0, 1, 2, null]))).not.toContain('hand-bunched');
  });
});

describe('bad-remainder', () => {
  const placed = () => slot({ grade: 7, colorId: 'black', stretch: 0, pos: 0 });
  const pool = (g: number | null, colorId = 'blue') => slot({ grade: g, colorId, stretch: null, pos: null, staffId: null });
  it('a pool of V0,V1,V2 with one placed fires', () => {
    expect(kinds([placed(), pool(0), pool(1, 'red'), pool(2, 'green')])).toEqual(['bad-remainder']);
  });
  it('the last setter left with V0, V1, V2, V3 fires: a span of 3 is less than four slots', () => {
    const w = only('bad-remainder', [placed(), pool(0), pool(1, 'red'), pool(2, 'green'), pool(3, 'orange')]);
    expect(w.map((x) => x.text)).toEqual(["What's left on Comp Wall 13 is only V0–V3"]);
  });
  it('eight slots V0 to V5 do not: the span is past the stretch size', () => {
    const grades = [0, 1, 2, 3, 4, 5, 0, 5];
    expect(kinds([placed(), ...grades.map((g, i) => pool(g, ['blue', 'red', 'green', 'orange'][i % 4]))])).not.toContain('bad-remainder');
  });
  it('two of one grade read as that grade alone', () => {
    expect(only('bad-remainder', [placed(), pool(3), pool(3, 'red')])[0]?.text).toBe("What's left on Comp Wall 13 is only V3");
  });
  it('V0,V4 does not; a single slot does not; nothing placed does not', () => {
    expect(kinds([placed(), pool(0), pool(4, 'red')])).toEqual([]);
    expect(kinds([placed(), pool(0)])).toEqual([]);
    expect(kinds([pool(0), pool(1, 'red'), pool(2, 'green')])).toEqual([]);
  });
  it('ungraded pool slots are not counted', () => {
    expect(kinds([placed(), pool(null), pool(null, 'red')])).toEqual([]);
  });
});

describe('style-cluster', () => {
  const v7 = (tags: string[], wallId = 'w13', colorId = 'orange') => slot({ grade: 7, tags, wallId, colorId, stretch: null, pos: null, staffId: null });
  it('three V7s with holds-crimp fire; two do not', () => {
    const three = [v7(['holds-crimp'], 'w13', 'orange'), v7(['holds-crimp'], 'g19', 'red'), v7(['holds-crimp', 'movement-dyno'], 'w15', 'blue')];
    expect(checkDay(input(three)).map((w) => w.kind)).toEqual(['style-cluster']);
    expect(kinds(three.slice(0, 2))).toEqual([]);
  });
  it('terrain tags alone do not count', () => {
    expect(kinds([v7(['terrain-slab'], 'w13', 'orange'), v7(['terrain-slab'], 'g19', 'red'), v7(['terrain-slab'], 'w15', 'blue')])).toEqual([]);
  });
  it('ungraded slots never cluster', () => {
    const u = (c: string, w: string) => slot({ grade: null, tags: ['holds-crimp'], colorId: c, wallId: w, stretch: null, pos: null });
    expect(kinds([u('orange', 'w13'), u('red', 'g19'), u('blue', 'w15')])).toEqual([]);
  });
});

describe('ordering and newWarnings', () => {
  it('groups by kind in union order', () => {
    const two = [slot({ grade: 4, pos: 0 }), slot({ grade: 4, pos: 1 })];
    const w = checkDay(input(two));
    expect(w.map((x) => x.kind)).toEqual(['duplicate', 'same-colour-neighbour', 'hand-repeat', 'hand-repeat']);
    expect(checkDay(input([...two].reverse()))).toEqual(w);
  });
  it('staffIds are the distinct holders', () => {
    const w = checkDay(input([slot({ staffId: 'a', pos: 0 }), slot({ staffId: 'a', pos: 2 }), slot({ staffId: null, stretch: null, pos: null, wallId: 'w15' })]));
    expect(w[0]!.staffIds).toEqual(['a']);
  });
  it('returns only what a pick added', () => {
    const base = [slot({ grade: 3, colorId: 'orange', pos: 0 }), slot({ grade: 4, colorId: 'black', pos: 2 })];
    const before = checkDay(input(base));
    const after = checkDay(input([...base, slot({ grade: 5, colorId: 'orange', pos: 3 })]));
    expect(newWarnings(before, after).map((x) => x.kind)).toEqual(['hand-repeat']);
    expect(newWarnings(before, before)).toEqual([]);
  });
  it('sees a second style cluster on the same slots as new', () => {
    const v7 = (tags: string[], wallId: string, colorId: string) => slot({ grade: 7, tags, wallId, colorId, stretch: null, pos: null, staffId: null });
    const a = v7(['holds-crimp', 'movement-dyno'], 'w13', 'orange');
    const b = v7(['holds-crimp', 'movement-dyno'], 'g19', 'red');
    const c = v7(['holds-crimp'], 'w15', 'blue');
    const before = checkDay(input([a, b, c]));
    const after = checkDay(input([a, b, { ...c, tags: ['holds-crimp', 'movement-dyno'] }])); // same three slots, a second shared tag
    expect(before.map((w) => w.text)).toEqual(['Three V7s are all crimp (Comp Wall 13, Geo 19 and Comp Wall 15)']);
    expect(newWarnings(before, after).map((w) => w.text)).toEqual(['Three V7s are all dyno (Comp Wall 13, Geo 19 and Comp Wall 15)']);
  });
  it('names the style as a person would say it: the strand dropped, hyphens as spaces', () => {
    const v4 = (wallId: string, colorId: string) => slot({ grade: 4, tags: ['movement-drop-knee'], wallId, colorId, stretch: null, pos: null, staffId: null });
    const texts = checkDay(input([v4('w13', 'orange'), v4('g19', 'red'), v4('w15', 'blue')])).filter((w) => w.kind === 'style-cluster').map((w) => w.text);
    expect(texts).toEqual(['Three V4s are all drop knee (Comp Wall 13, Geo 19 and Comp Wall 15)']);
  });
  it('limits are the spec values', () => {
    expect(CHECK_LIMITS).toEqual({ clusterSize: 3, remainderMinSlots: 2 });
  });
});
