// The optional order a setter gives a problem's holds (spray_problem_holds.seq, `n` on the wire).
import { beforeEach, describe, expect, it } from 'vitest';
import { SprayProblemPageSchema, SprayProblemSchema, ringAt, type SprayProblem } from '@vekt/shared';
import { call, publishedWall, setup, staff, player, uuid, type P } from './spray-social-helpers';

beforeEach(() => void setup());

async function world() {
  const S = await staff('Sam');
  const P = await player('Pat');
  const { w, photo } = await publishedWall(S, 'Steep');
  const H = Array.from({ length: 4 }, uuid);
  const holds = H.map((id, i) => ({ id, points: ringAt([(100 + i * 200) / 2048, 100 / 1536], 20, { width: 2048, height: 1536 }) }));
  expect((await call('PUT', `/api/spray/photos/${photo}/holds`, S, { baseVersion: 0, holds })).status).toBe(200);
  return { S, P, w, photo, H };
}
type Entry = { h: string; r: 'start' | 'hand' | 'foot' | 'finish'; n?: number };
const body = (holds: Entry[], id = uuid()) => ({ id, name: 'Numbers', grade: 4, footRule: { key: 'any' }, tags: [], status: 'published', holds });
const create = (p: P, w: string, b: unknown) => call('POST', `/api/spray/walls/${w}/problems`, p, b);
const numbers = (p: SprayProblem) => Object.fromEntries(p.holds.map((h) => [h.id, h.n]));
const read = async (p: P, id: string) => SprayProblemSchema.parse(await (await call('GET', `/api/spray/problems/${id}`, p)).json()) as SprayProblem;
const cards = async (p: P, photo: string) => SprayProblemPageSchema.parse(await (await call('GET', `/api/spray/photos/${photo}/problems`, p)).json()).items;

describe('numbered holds', () => {
  it('keeps the numbers and answers them on the problem and the card', async () => {
    const { P, w, photo, H } = await world();
    const b = body([{ h: H[0]!, r: 'start', n: 1 }, { h: H[1]!, r: 'hand' }, { h: H[2]!, r: 'finish', n: 60 }]);
    const res = await create(P, w, b);
    expect(res.status).toBe(201);
    const want = { [H[0]!]: 1, [H[1]!]: undefined, [H[2]!]: 60 };
    expect(numbers((await res.json()) as SprayProblem)).toEqual(want);
    expect(numbers(await read(P, b.id))).toEqual(want);
    expect((await read(P, b.id)).holds.find((x) => x.id === H[1])).not.toHaveProperty('n');
    const [card] = await cards(P, photo);
    expect(card!.numbers).toEqual({ [H[0]!]: 1, [H[2]!]: 60 });
  });

  it('leaves `numbers` off a card with none', async () => {
    const { P, w, photo, H } = await world();
    expect((await create(P, w, body([{ h: H[0]!, r: 'start' }, { h: H[1]!, r: 'finish' }]))).status).toBe(201);
    expect((await cards(P, photo))[0]).not.toHaveProperty('numbers');
  });

  it('refuses a number out of range, not whole, or used twice', async () => {
    const { P, w, H } = await world();
    for (const n of [0, 61, 1.5]) {
      const res = await create(P, w, body([{ h: H[0]!, r: 'start', n }, { h: H[1]!, r: 'finish' }]));
      expect(res.status, String(n)).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid', reason: 'shape' });
    }
    const twice = body([{ h: H[0]!, r: 'start', n: 2 }, { h: H[1]!, r: 'finish', n: 2 }]);
    const res = await create(P, w, twice);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid', reason: 'duplicate_number' });
  });

  it('adds, changes, swaps and clears numbers on a patch', async () => {
    const { P, w, H } = await world();
    const b = body([{ h: H[0]!, r: 'start' }, { h: H[1]!, r: 'finish' }]);
    expect((await create(P, w, b)).status).toBe(201);
    let version = 0;
    for (const [a, c] of [[1, 2], [3, 2], [2, 3], [undefined, undefined]] as const) {
      const holds: Entry[] = [{ h: H[0]!, r: 'start', ...(a ? { n: a } : {}) }, { h: H[1]!, r: 'finish', ...(c ? { n: c } : {}) }];
      const res = await call('PATCH', `/api/spray/problems/${b.id}`, P, { baseVersion: version++, holds });
      expect(res.status).toBe(200);
      const want = { [H[0]!]: a, [H[1]!]: c };
      expect(numbers((await res.json()) as SprayProblem)).toEqual(want);
      expect(numbers(await read(P, b.id))).toEqual(want);
    }
    const twice = await call('PATCH', `/api/spray/problems/${b.id}`, P, { baseVersion: version, holds: [{ h: H[0]!, r: 'start', n: 1 }, { h: H[1]!, r: 'finish', n: 1 }] });
    expect(await twice.json()).toEqual({ error: 'invalid', reason: 'duplicate_number' });
  });

  it('answers a create retry only when the numbers match too', async () => {
    const { P, w, H } = await world();
    const b = body([{ h: H[0]!, r: 'start', n: 1 }, { h: H[1]!, r: 'finish', n: 2 }]);
    expect((await create(P, w, b)).status).toBe(201);
    expect((await create(P, w, b)).status).toBe(200);
    for (const holds of [[{ h: H[0]!, r: 'start', n: 2 }, { h: H[1]!, r: 'finish', n: 1 }], [{ h: H[0]!, r: 'start' }, { h: H[1]!, r: 'finish' }]]) {
      expect((await create(P, w, { ...b, holds })).status).toBe(409);
    }
  });
});
