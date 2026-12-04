import { describe, expect, it } from 'vitest';
import { computeDna, DNA_SKILLS, DnaSchema, skillOf, type DnaClimb, type DnaSkill } from './dna';

type Tags = Partial<DnaClimb['tags']>;

let nextId = 0;
const climb = (grade: number | null, tags: Tags, sentAt = 0): DnaClimb => ({
  climbId: `c${nextId++}`,
  grade,
  sentAt,
  tags: { setter: [], own: [], crowd: [], wall: null, ...tags },
});
const own = (grade: number | null, ...ids: string[]) => climb(grade, { own: ids });
const many = (n: number, grade: number, ...ids: string[]) => Array.from({ length: n }, () => own(grade, ...ids));

const skill = (dna: ReturnType<typeof computeDna>, id: string): DnaSkill => dna.skills.find((s) => s.id === id)!;

describe('DNA skills', () => {
  it('lists 18 skills in strand order', () => {
    expect(DNA_SKILLS.terrain).toEqual(['terrain-slab', 'terrain-vert', 'terrain-dihedral', 'terrain-arete', 'terrain-overhang', 'terrain-roof']);
    expect(DNA_SKILLS.holds).toEqual(['holds-jug', 'holds-sidepull', 'holds-crimp', 'holds-pinch', 'holds-sloper', 'holds-pocket']);
    expect(DNA_SKILLS.movement).toEqual(['movement-mantle', 'movement-drop-knee', 'movement-heel-hook', 'movement-toe-hook', 'movement-compression', 'movement-dyno']);
    const dna = computeDna([], 5);
    expect(dna.skills.map((s) => s.id)).toEqual([...DNA_SKILLS.terrain, ...DNA_SKILLS.holds, ...DNA_SKILLS.movement]);
    expect(skill(dna, 'holds-crimp')).toEqual({ id: 'holds-crimp', strand: 'holds', level: null, tip: null, sends: 0, next: null });
  });

  it('skillOf maps old ids, drops five, rejects unknown', () => {
    expect(skillOf('holds-crimp')).toBe('holds-crimp');
    expect(skillOf('terrain-cave')).toBe('terrain-roof');
    expect(skillOf('terrain-prow')).toBe('terrain-arete');
    expect(skillOf('terrain-lip')).toBe('terrain-overhang');
    expect(skillOf('holds-gaston')).toBe('holds-sidepull');
    expect(skillOf('holds-volume')).toBe('holds-sloper');
    expect(skillOf('movement-deadpoint')).toBe('movement-dyno');
    expect(skillOf('movement-coordination')).toBe('movement-dyno');
    for (const dropped of ['terrain-traverse', 'holds-undercling', 'holds-dual-tex', 'movement-smearing', 'movement-flagging']) {
      expect(skillOf(dropped)).toBeNull();
    }
    expect(skillOf('holds-banana')).toBeNull();
  });
});

describe('levels and tips', () => {
  it('two V4 crimps and one V5: level 4, tip 5', () => {
    const dna = computeDna([own(4, 'holds-crimp'), own(4, 'holds-crimp'), own(5, 'holds-crimp')], 10);
    const crimp = skill(dna, 'holds-crimp');
    expect(crimp.level).toBe(4);
    expect(crimp.tip).toBe(5);
    expect(crimp.sends).toBe(3);
  });

  it('V2, V4, V6: level 2, tip 6, two of three to V3', () => {
    const dna = computeDna([own(2, 'holds-crimp'), own(4, 'holds-crimp'), own(6, 'holds-crimp')], 10);
    const crimp = skill(dna, 'holds-crimp');
    expect(crimp).toMatchObject({ level: 2, tip: 6, next: { count: 2, of: 3, grade: 3 } });
  });

  it('one V3 and one V5: no level, tip 5, two of three to V3', () => {
    const dna = computeDna([own(3, 'holds-crimp'), own(5, 'holds-crimp')], 10);
    expect(skill(dna, 'holds-crimp')).toMatchObject({ level: null, tip: 5, sends: 2, next: { count: 2, of: 3, grade: 3 } });
  });

  it('cap 5 with ten V9 crimps: level 5, tip 5, no next', () => {
    const dna = computeDna(many(10, 9, 'holds-crimp'), 5);
    expect(skill(dna, 'holds-crimp')).toMatchObject({ level: 5, tip: 5, next: null });
  });

  it('ungraded climbs count for nothing', () => {
    const dna = computeDna([own(null, 'holds-crimp'), own(null, 'holds-crimp'), own(null, 'holds-crimp')], 5);
    expect(skill(dna, 'holds-crimp').sends).toBe(0);
    expect(dna.taggedSends).toBe(0);
  });

  it('cap null: no_cap and empty', () => {
    const dna = computeDna(many(12, 4, 'holds-crimp'), null);
    expect(dna).toEqual({ state: 'no_cap', cap: null, taggedSends: 12, style: null, top: [], skills: [], links: [], halves: [] });
  });
});

describe('links', () => {
  it('one climb with crimp and heel hook earns the link', () => {
    const dna = computeDna([own(4, 'holds-crimp', 'movement-heel-hook')], 10);
    expect(dna.links).toEqual([{ a: 'holds-crimp', b: 'movement-heel-hook', grade: 4 }]);
  });

  it('two separate climbs earn none', () => {
    const dna = computeDna([own(4, 'holds-crimp'), own(4, 'movement-heel-hook')], 10);
    expect(dna.links).toEqual([]);
  });

  it('link grade is the hardest such climb, capped, hardest link first', () => {
    const dna = computeDna(
      [own(3, 'holds-crimp', 'movement-heel-hook'), own(8, 'holds-crimp', 'movement-heel-hook'), own(4, 'terrain-slab', 'holds-jug')],
      6,
    );
    expect(dna.links).toEqual([
      { a: 'holds-crimp', b: 'movement-heel-hook', grade: 6 },
      { a: 'terrain-slab', b: 'holds-jug', grade: 4 },
    ]);
  });
});

describe('whose tag counts', () => {
  it("setter's tag wins in its strand; the climber's still counts in another", () => {
    const dna = computeDna([climb(4, { setter: ['holds-sloper'], own: ['holds-crimp', 'movement-dyno'] })], 10);
    expect(skill(dna, 'holds-sloper').sends).toBe(1);
    expect(skill(dna, 'holds-crimp').sends).toBe(0);
    expect(skill(dna, 'movement-dyno').sends).toBe(1);
  });

  it('crowd counts only when neither setter nor own', () => {
    const dna = computeDna(
      [climb(4, { own: ['holds-crimp'], crowd: ['holds-pinch'] }), climb(4, { crowd: ['holds-pinch'] })],
      10,
    );
    expect(skill(dna, 'holds-crimp').sends).toBe(1);
    expect(skill(dna, 'holds-pinch').sends).toBe(1);
  });

  it('wall terrain only when no setter, own or crowd terrain', () => {
    const dna = computeDna(
      [
        climb(4, { crowd: ['terrain-slab'], wall: 'terrain-overhang' }),
        climb(4, { own: ['holds-crimp'], wall: 'terrain-overhang' }),
      ],
      10,
    );
    expect(skill(dna, 'terrain-slab').sends).toBe(1);
    expect(skill(dna, 'terrain-overhang').sends).toBe(1);
  });

  it('old ids: own cave counts as roof; undercling counts for nothing', () => {
    const dna = computeDna([own(4, 'terrain-cave'), own(4, 'holds-undercling')], 10);
    expect(skill(dna, 'terrain-roof').sends).toBe(1);
    expect(dna.skills.reduce((sum, s) => sum + s.sends, 0)).toBe(1);
    expect(dna.taggedSends).toBe(1);
  });

  it('a dropped setter id does not block the climber', () => {
    const dna = computeDna([climb(4, { setter: ['holds-undercling'], own: ['holds-crimp'] })], 10);
    expect(skill(dna, 'holds-crimp').sends).toBe(1);
  });
});

describe('state and style name', () => {
  it('9 tagged sends: forming, no style', () => {
    const dna = computeDna([...many(9, 4, 'holds-crimp'), own(4)], 10);
    expect(dna).toMatchObject({ state: 'forming', taggedSends: 9, style: null, cap: 10 });
  });

  it('clear overhang and clear crimp: Overhang crimper', () => {
    const dna = computeDna([...many(5, 4, 'terrain-overhang', 'holds-crimp'), ...many(5, 2, 'terrain-slab', 'holds-jug')], 10);
    expect(dna.state).toBe('named');
    expect(dna.style).toBe('Overhang crimper');
  });

  it('only crimp clear: Crimper', () => {
    const dna = computeDna([...many(5, 4, 'terrain-overhang', 'holds-crimp'), ...many(5, 4, 'terrain-slab', 'holds-crimp')], 10);
    expect(dna.style).toBe('Crimper');
  });

  it('only terrain clear: Overhang climber', () => {
    const dna = computeDna([...many(5, 4, 'terrain-overhang', 'holds-crimp'), ...many(5, 4, 'holds-pinch'), ...many(5, 2, 'terrain-slab')], 10);
    expect(dna.style).toBe('Overhang climber');
  });

  it('neither clear: All-rounder', () => {
    const dna = computeDna([...many(5, 4, 'terrain-overhang', 'holds-crimp'), ...many(5, 4, 'terrain-roof', 'holds-pinch')], 10);
    expect(dna.style).toBe('All-rounder');
  });

  it('dyno clear by a grade and level with the best: Overhang dynamic climber', () => {
    const dna = computeDna(
      [...many(5, 5, 'terrain-overhang', 'holds-crimp', 'movement-dyno'), ...many(5, 3, 'terrain-slab', 'holds-jug', 'movement-heel-hook')],
      10,
    );
    expect(dna.style).toBe('Overhang dynamic climber');
  });

  it('movement alone: Dynamic climber; terrain with an X climber ending keeps it', () => {
    const alone = computeDna(
      [...many(5, 5, 'terrain-overhang', 'movement-dyno'), ...many(5, 5, 'terrain-slab', 'movement-mantle', 'holds-crimp')],
      10,
    );
    // mantle and dyno tie, so movement is not clear; crimp is clear (only hold)
    expect(alone.style).toBe('Crimper');
    const dynamic = computeDna([...many(5, 5, 'terrain-overhang', 'movement-dyno'), ...many(5, 5, 'terrain-slab')], 10);
    expect(dynamic.style).toBe('Dynamic climber');
    const roof = computeDna([...many(5, 5, 'terrain-roof', 'movement-heel-hook'), ...many(5, 3, 'terrain-slab')], 10);
    expect(roof.style).toBe('Roof heel hook climber');
  });

  it('movement a grade clear but below the best level does not replace the hold', () => {
    const dna = computeDna([...many(5, 6, 'terrain-overhang', 'holds-crimp'), ...many(5, 4, 'movement-dyno')], 10);
    expect(dna.style).toBe('Overhang crimper');
  });

  it('clear lead by sends when levels match: 7 vs 4 clear, 6 vs 4 not', () => {
    const clear = computeDna([...many(7, 4, 'holds-crimp'), ...many(4, 4, 'holds-pinch')], 10);
    expect(clear.style).toBe('Crimper');
    const close = computeDna([...many(6, 4, 'holds-crimp'), ...many(4, 4, 'holds-pinch')], 10);
    expect(close.style).toBe('All-rounder');
  });
});

describe('top and halves', () => {
  it('top three by best order; halves only unlinked top skills', () => {
    const dna = computeDna(
      [
        ...many(3, 6, 'holds-crimp'),
        ...many(3, 5, 'terrain-overhang'),
        own(5, 'terrain-overhang', 'movement-heel-hook'),
        ...many(2, 5, 'movement-heel-hook'),
        ...many(3, 2, 'holds-jug'),
      ],
      10,
    );
    // crimp V6; overhang V5 with 4 sends beats heel hook V5 with 3 sends
    expect(dna.top).toEqual(['holds-crimp', 'terrain-overhang', 'movement-heel-hook']);
    expect(dna.halves).toEqual(['holds-crimp']);
  });

  it('ties in level and tip fall to more sends, then most recent send', () => {
    const dna = computeDna(
      [...[0, 1, 2].map(() => climb(4, { own: ['holds-crimp'] }, 5)), climb(4, { own: ['holds-pinch'] }, 10), climb(4, { own: ['holds-pinch'] }, 0), climb(4, { own: ['holds-pinch'] }, 0), ...many(3, 4, 'holds-jug')],
      10,
    );
    expect(dna.top).toEqual(['holds-pinch', 'holds-crimp', 'holds-jug']);
  });

  it('top skips skills with no sends', () => {
    const dna = computeDna([own(3, 'holds-crimp')], 10);
    expect(dna.top).toEqual(['holds-crimp']);
    expect(dna.halves).toEqual(['holds-crimp']);
  });
});

describe('schema', () => {
  it('parses a computed DNA', () => {
    const dna = computeDna([...many(10, 4, 'terrain-overhang', 'holds-crimp')], 6);
    expect(DnaSchema.parse(dna)).toEqual(dna);
    expect(DnaSchema.parse(computeDna([], null))).toEqual(computeDna([], null));
  });
});
