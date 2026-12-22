// mergeTogether: overlapping sessions at one gym and day become one card; private ones never do.
import { describe, expect, it } from 'vitest';
import type { GymSlug, SessionCard, TogetherCard } from '@vekt/shared';
import { mergeTogether } from '../src/feed/together';
import { visibleTo } from '../src/feed/visible';

const MINUTE = 60_000;
const DAY0 = Date.UTC(2026, 10, 18, 0, 0); // minutes below are offsets from this
const at = (h: number, m = 0) => DAY0 + (h * 60 + m) * MINUTE;

const session = (user: string, from: number, to: number, o: Partial<SessionCard> = {}, gym: GymSlug = 'sst', day = '2026-11-18'): SessionCard => ({
  id: `${user}:${gym}:${day}`,
  type: 'session',
  at: to,
  person: { userId: user, name: user, ink: null, grade: null, followable: true, following: true },
  gym,
  day,
  start: from,
  end: to,
  private: false,
  own: false,
  piecesTaken: [],
  pieceNames: [],
  sends: 3,
  hardest: 'V4',
  flashes: 0,
  grades: [],
  moreGrades: 0,
  faNames: [],
  reactions: { counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] },
  comments: 0,
  ...o,
});
const together = (cards: (SessionCard | TogetherCard)[]) => cards.filter((c): c is TogetherCard => c.type === 'together');

describe('mergeTogether', () => {
  it('joins 18:40-20:00 and 20:20-21:10 (a 20 minute gap) into one card', () => {
    const out = mergeTogether([session('a', at(18, 40), at(20)), session('b', at(20, 20), at(21, 10))], 'v');
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      type: 'together',
      id: 'together:sst:2026-11-18:a:sst:2026-11-18,b:sst:2026-11-18',
      at: at(21, 10),
      gym: 'sst',
      day: '2026-11-18',
      start: at(18, 40),
      end: at(21, 10),
    });
  });

  it('does not join 18:00-19:00 and 19:40-20:30 (a 40 minute gap); a gap of exactly 30 does join', () => {
    const apart = mergeTogether([session('a', at(18), at(19)), session('b', at(19, 40), at(20, 30))], 'v');
    expect(apart.map((c) => c.type)).toEqual(['session', 'session']);
    expect(mergeTogether([session('a', at(18), at(19)), session('b', at(19, 30), at(20))], 'v').map((c) => c.type)).toEqual(['together']);
  });

  it('joins overlapping spans, and a span inside another', () => {
    const out = mergeTogether([session('a', at(18), at(21)), session('b', at(19), at(20))], 'v');
    expect(together(out)[0]).toMatchObject({ start: at(18), end: at(21) });
  });

  it('chains: A~B and B~C is one group even when A and C are far apart', () => {
    const out = mergeTogether([session('c', at(21, 20), at(22)), session('a', at(18), at(19)), session('b', at(19, 20), at(21))], 'v');
    expect(out).toHaveLength(1);
    expect(together(out)[0]!.people.map((p) => p.person.userId)).toEqual(['a', 'b', 'c']);
  });

  it('a long first session keeps absorbing later starts, not just its neighbour', () => {
    const out = mergeTogether([session('a', at(17), at(22)), session('b', at(18), at(18, 30)), session('c', at(22, 20), at(23))], 'v');
    expect(out).toHaveLength(1);
    expect(together(out)[0]!.people).toHaveLength(3);
  });

  it('different gyms or days do not join', () => {
    expect(mergeTogether([session('a', at(18), at(19)), session('b', at(18), at(19), {}, 'memorial')], 'v').map((c) => c.type)).toEqual(['session', 'session']);
    expect(mergeTogether([session('a', at(18), at(19)), session('b', at(18), at(19), {}, 'sst', '2026-11-19')], 'v').map((c) => c.type)).toEqual(['session', 'session']);
  });

  it('a private session is never merged and never named in a together card', () => {
    const mine = session('v', at(18, 30), at(19, 30), { private: true, own: true });
    const out = mergeTogether([session('a', at(18), at(19)), mine, session('b', at(18, 40), at(20))], 'v');
    expect(out).toContain(mine);
    const [card] = together(out);
    expect(card!.people.map((p) => p.person.userId)).toEqual(['a', 'b']);
    expect(JSON.stringify(card)).not.toContain(mine.id);
    expect(mergeTogether([session('a', at(18), at(19)), mine], 'v').map((c) => c.type).sort()).toEqual(['session', 'session']);
  });

  it("the viewer's own session merges, and each person keeps their session id for reactions", () => {
    const own = session('v', at(18), at(19), { own: true, sends: 5, hardest: 'V6', piecesTaken: ['w1'] });
    const [card] = together(mergeTogether([own, session('b', at(18, 30), at(20), { sends: 2, hardest: null })], 'v'));
    expect(card!.people).toEqual([
      { person: own.person, sessionId: own.id, sends: 5, hardest: 'V6', piecesTaken: ['w1'], reactions: own.reactions },
      expect.objectContaining({ sessionId: 'b:sst:2026-11-18', sends: 2, hardest: null }),
    ]);
  });

  it('pieceNames are the union of the members, de-duplicated, order stable', () => {
    const [card] = together(
      mergeTogether([session('a', at(18), at(19), { pieceNames: ['Crest', 'Arch'] }), session('b', at(18, 30), at(20), { pieceNames: ['Arch', 'Bow'] })], 'v'),
    );
    expect(card!.pieceNames).toEqual(['Crest', 'Arch', 'Bow']);
  });

  it('the id does not depend on input order', () => {
    const a = session('a', at(18), at(19));
    const b = session('b', at(18, 30), at(20));
    expect(together(mergeTogether([a, b], 'v'))[0]!.id).toBe(together(mergeTogether([b, a], 'v'))[0]!.id);
  });
});

describe('visibleTo a together card', () => {
  const card = (): TogetherCard => together(mergeTogether([session('a', at(18), at(19)), session('b', at(18, 30), at(20))], 'v'))[0]!;

  it('shows only when every person is visible', () => {
    const base = { viewerId: 'v', blocked: new Set<string>(), crew: new Set<string>(), follows: new Set(['a', 'b']), view: 'following' as const, private: new Set<string>(), hidden: new Set<string>(), closed: new Set<string>(), gone: new Set<string>() };
    expect(visibleTo('v', card(), base)).toBe(true);
    expect(visibleTo('v', card(), { ...base, blocked: new Set(['b']) })).toBe(false);
    expect(visibleTo('v', card(), { ...base, hidden: new Set(['b']), follows: new Set(['a']) })).toBe(false);
    expect(visibleTo('v', card(), { ...base, private: new Set(['a:sst:2026-11-18']) })).toBe(false);
    // A private account in it: shown while the viewer follows both or shares a crew, not otherwise.
    expect(visibleTo('v', card(), { ...base, closed: new Set(['b']) })).toBe(true);
    expect(visibleTo('v', card(), { ...base, closed: new Set(['b']), follows: new Set(['a']) })).toBe(false);
    expect(visibleTo('v', card(), { ...base, closed: new Set(['b']), follows: new Set(['a']), crew: new Set(['b']) })).toBe(true);
  });
});
