// Send to Plastic on the web: what a refusal says. (The owner's way in is a row in the map board's menu: board/MapBoard.test.tsx.)
import { describe, expect, it } from 'vitest';
import { PlasticSendResultSchema } from '@vekt/shared';
import { PlasticSendError, refusalText, sendFailureText } from './apiPlastic';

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
