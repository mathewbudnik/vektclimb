import { describe, expect, it, vi } from 'vitest';
import type { CrewMapDTO } from '@vekt/shared';
import * as engine from '@vekt/engine';
import { sectionRaws, sectionShare, sectionStats } from './sectionStats';
import type { Part, Who } from './territoryCopy';

vi.mock('@vekt/engine', async (original) => {
  const actual = await original<typeof import('@vekt/engine')>();
  return { ...actual, takeSection: vi.fn(actual.takeSection) };
});

const SIDES = { me: { name: 'Low Tide', crew: true }, rd: { name: 'Redpoint', crew: true }, gr: { name: 'Granite', crew: true } };
const me: Who = { sides: SIDES, mine: 'me', crewed: true };
const signedOut: Who = { sides: SIDES, mine: null };
const text = (p: Part[] | null) => (p ?? []).map((x) => x.t).join('');

const std = (side: string, raw: number, held = 1) => ({ side, raw, repeat: 0, adjusted: raw, held });
const sec = (id: string, name: string, holder: string | null, standings: ReturnType<typeof std>[], contested = false) => ({
  regionId: id, name, holder, contested, challenger: contested ? standings.find((r) => r.side !== holder)!.side : null, standings, contributions: [],
});
const mapOf = (sections: ReturnType<typeof sec>[]): CrewMapDTO => ({ sections, gym: { holder: null, counts: {}, endsAt: 0 } });
const stats = (m: CrewMapDTO, id: string, w: Who = me) => sectionStats(m, id, w, 100);

describe('sectionStats sentence', () => {
  it('holding crew, not contested', () => {
    const m = mapOf([sec('a', 'Arch', 'me', [std('me', 300), std('rd', 280)])]);
    expect(text(stats(m, 'a').sentence)).toBe('You hold the Arch by 20.');
  });

  it('holding crew, contested, names the runner-up and its sends', () => {
    const m = mapOf([sec('a', 'Arch', 'me', [std('me', 300), std('rd', 280)], true)]);
    expect(text(stats(m, 'a').sentence)).toBe('You hold the Arch by 20. Redpoint is 1 send from taking it.');
  });

  it('other crew: the sends to take it', () => {
    const m = mapOf([sec('a', 'Arch', 'rd', [std('rd', 150)])]);
    expect(text(stats(m, 'a').sentence)).toBe('2 sends takes the Arch.');
  });

  it('other crew, with a knock-on', () => {
    const m = mapOf([sec('a', 'Arch', 'rd', [std('rd', 500), std('me', 400)]), sec('p', 'Pearl', 'me', [std('me', 300), std('rd', 250)])]);
    expect(text(stats(m, 'a').sentence)).toBe('2 sends takes the Arch. The Pearl would go to Redpoint.');
  });

  it('a knock-on of 3 names two, then counts the rest', () => {
    const m = mapOf([sec('a', 'Arch', 'rd', [std('rd', 150)]), sec('p', 'Pearl', 'me', [std('me', 300)]), sec('z', 'Wave Wall', 'me', [std('me', 300)]), sec('b', 'Big', 'me', [std('me', 300)])]);
    vi.mocked(engine.takeSection).mockReturnValueOnce({
      sends: 2,
      loses: [{ section: 'p', to: 'rd' }, { section: 'z', to: null }, { section: 'b', to: 'gr' }],
      gains: [],
    });
    expect(text(stats(m, 'a').sentence)).toBe('2 sends takes the Arch. The Pearl would go to Redpoint, the Wave Wall would go open, and 1 more wall would change hands.');
  });

  it('a knock-on of 2 joins with "and"', () => {
    const m = mapOf([sec('a', 'Arch', 'rd', [std('rd', 150)]), sec('p', 'Pearl', 'me', [std('me', 300)]), sec('z', 'Wave Wall', 'me', [std('me', 300)])]);
    vi.mocked(engine.takeSection).mockReturnValueOnce({ sends: 2, loses: [{ section: 'p', to: 'rd' }, { section: 'z', to: 'gr' }], gains: [] });
    expect(text(stats(m, 'a').sentence)).toBe('2 sends takes the Arch. The Pearl would go to Redpoint and the Wave Wall would go to Granite.');
  });

  it('open and past the cap', () => {
    const m = mapOf([sec('a', 'Arch', null, [])]);
    vi.mocked(engine.takeSection).mockReturnValueOnce({ sends: null, loses: [], gains: [] });
    expect(text(stats(m, 'a').sentence)).toBe('Open. More than 5 sends.');
  });

  it('past the cap', () => {
    const m = mapOf([sec('a', 'Arch', 'rd', [std('rd', 5000)])]);
    expect(text(stats(m, 'a').sentence)).toBe('More than 5 sends.');
  });

  it('an open section', () => {
    const m = mapOf([sec('a', 'Arch', null, [])]);
    const s = stats(m, 'a');
    expect(text(s.sentence)).toBe('Open. 1 send takes it.');
    expect(s.holder).toBeNull();
  });

  it('a holder whose adjusted score is below the runner-up never reads a negative margin', () => {
    // A holds both sections: in S its 300 is halved (150) while B pays only 200 / (0 + 1).
    const s = sec('s', 'S', 'me', [{ side: 'me', raw: 300, repeat: 0, adjusted: 150, held: 2 }, { side: 'rd', raw: 200, repeat: 0, adjusted: 200, held: 0 }]);
    const t = sec('t', 'T', 'me', [{ side: 'me', raw: 250, repeat: 0, adjusted: 125, held: 2 }, { side: 'gr', raw: 100, repeat: 0, adjusted: 100, held: 0 }]);
    const out = stats(mapOf([s, t]), 's');
    expect(text(out.sentence)).toBe('You hold the S.');
    expect(out.share).toBeCloseTo(150 / 350);
  });

  it('a margin that rounds to 0 reads no "by 0"', () => {
    const s = sec('s', 'S', 'me', [{ side: 'me', raw: 400, repeat: 0, adjusted: 200.4, held: 2 }, { side: 'rd', raw: 200, repeat: 0, adjusted: 200, held: 0 }]);
    expect(text(stats(mapOf([s]), 's').sentence)).toBe('You hold the S.');
  });

  it('an exact tie never tells a non-holder "0 sends"', () => {
    const m = mapOf([sec('a', 'Arch', 'rd', [std('rd', 200), std('me', 200)])]);
    vi.mocked(engine.takeSection).mockReturnValueOnce({ sends: 0, loses: [], gains: [] });
    expect(text(stats(m, 'a').sentence)).toBe('1 send takes the Arch.');
  });

  it('signed out: no sentence, but the scores', () => {
    const m = mapOf([sec('a', 'Arch', 'me', [std('me', 300), std('rd', 280)])]);
    const s = stats(m, 'a', signedOut);
    expect(s.sentence).toBeNull();
    expect(s.holder).toEqual({ side: 'me', score: 300 });
    expect(s.runnerUp).toEqual({ side: 'rd', score: 280 });
  });

  it('paints your crew indigo and others in their ink', () => {
    const m = mapOf([sec('a', 'Arch', 'me', [std('me', 300), std('rd', 280)], true)]);
    const parts = stats(m, 'a').sentence!;
    expect(parts[0]).toMatchObject({ t: 'You', ink: 'c' });
    expect(parts.find((p) => p.t === 'Redpoint')?.hex).toMatch(/^#/);
  });
});

describe('sectionShare and sectionRaws', () => {
  it('holder over holder plus runner-up, or 1 alone', () => {
    expect(sectionShare(sec('a', 'Arch', 'me', [std('me', 300), std('rd', 100)]))).toBe(0.75);
    expect(sectionShare(sec('a', 'Arch', 'me', [std('me', 300)]))).toBe(1);
  });
  it('raws carry each side and the holder as the tie-break', () => {
    const [r] = sectionRaws(mapOf([sec('a', 'Arch', 'me', [std('me', 300), std('rd', 280)])]));
    expect(r).toEqual({ id: 'a', raw: new Map([['me', 300], ['rd', 280]]), prevHolder: 'me' });
  });
});
