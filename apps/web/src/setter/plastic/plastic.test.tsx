// Send to Plastic on the web: what a refusal says. (The owner's way in is a row in the map board's menu: board/MapBoard.test.tsx.)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlasticSendResultSchema } from '@vekt/shared';
import { PlasticSendError, plasticAccessQuery, refusalText, sendFailureText } from './apiPlastic';
import { plasticBack } from './PlasticSendScreen';

describe('refusalText', () => {
  it('explains each refusal in words', () => {
    expect(refusalText(new PlasticSendError('stale', null))).toMatch(/wall changed/);
    expect(refusalText(new PlasticSendError('too_many', '12 climbs; adding to what is up is capped at 10'))).toBe('12 climbs; adding to what is up is capped at 10.');
    expect(refusalText(new PlasticSendError('plastic_failed', 'createWallSet failed: HTTP 500'))).toBe('Plastic stopped the send: createWallSet failed: HTTP 500. Open this page again to see what got there.');
    expect(refusalText(new Error('x'))).toBe('That didn’t go through. Try again.');
  });
});

describe('sendFailureText', () => {
  const look = 'Plastic stopped the send. Open this page again to see what got there.';
  it('says to look at what got there when the send may have gone partway: no connection, a server error, an answer that can’t be read', () => {
    expect(sendFailureText(new TypeError('Failed to fetch'))).toBe(look);
    expect(sendFailureText(new PlasticSendError('http_502', null))).toBe(look);
    expect(sendFailureText(PlasticSendResultSchema.safeParse({}).error)).toBe(look);
  });
  it('keeps the words for a refusal the server named', () => {
    expect(sendFailureText(new PlasticSendError('stale', null))).toBe(refusalText(new PlasticSendError('stale', null)));
  });
});

// The owner-only probe behind Send to Plastic and Who runs this gym.
describe('plasticAccessQuery', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));

  it('is asked only for an admin who is signed in', () => {
    expect(plasticAccessQuery('sst', 'owner@example.com', true).enabled).toBe(true);
    expect(plasticAccessQuery('sst', 'setter@example.com', false).enabled).toBe(false);
    expect(plasticAccessQuery('sst', undefined, true).enabled).toBe(false);
  });

  it('keeps each signed-in person’s answer apart, so a shared phone never shows the owner’s to the next person', () => {
    expect(plasticAccessQuery('sst', 'owner@example.com', true).queryKey).not.toEqual(plasticAccessQuery('sst', 'other@example.com', true).queryKey);
  });

  it('takes a 404 (not the owner) as an answer, so it is not asked again on every mount and focus', async () => {
    answer(404, { error: 'not_found' });
    await expect(plasticAccessQuery('sst', 'a@example.com', true).queryFn()).resolves.toBeNull();
    expect(plasticAccessQuery('sst', 'a@example.com', true).staleTime).toBe(Infinity);
  });

  it('passes the owner’s answer through and still fails on any other error', async () => {
    answer(200, { enabled: true, runByVekt: true });
    await expect(plasticAccessQuery('sst', 'owner@example.com', true).queryFn()).resolves.toEqual({ enabled: true, runByVekt: true });
    answer(500, { error: 'boom' });
    await expect(plasticAccessQuery('sst', 'owner@example.com', true).queryFn()).rejects.toBeInstanceOf(PlasticSendError);
  });
});

describe('plasticBack', () => {
  it('goes back to the plan board the owner came from', () => {
    expect(plasticBack('sst', '2026-12-23')).toEqual({ to: '/setter/sst/day/2026-12-23', search: { board: '1' }, label: 'Back to the board' });
  });
});
