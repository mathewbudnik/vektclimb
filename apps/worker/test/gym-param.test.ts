// gymFromQuery: ?gym= picks the gym, a missing value is the pilot gym (spec multi-gym).
import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import type { Env } from '../src/index';
import { gymFromQuery } from '../src/routes/gymParam';
import { fixture } from './sets-fixture';

const probe = new Hono<{ Bindings: Env }>().get('/', async (c) => {
  const gym = await gymFromQuery(c);
  return gym instanceof Response ? gym : c.json({ slug: gym.slug });
});

describe('gymFromQuery', () => {
  it('missing gym is sst', async () => {
    const res = await probe.request('/', {}, fixture().env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ slug: 'sst' });
  });

  it('unknown gym is 404', async () => {
    const res = await probe.request('/?gym=nonsense', {}, fixture().env);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'gym_not_found' });
  });

  it('valid but unseeded gym is 404', async () => {
    const res = await probe.request('/?gym=katy', {}, fixture().env);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'gym_not_found' });
  });
});
