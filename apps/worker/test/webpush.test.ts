// Web Push sender (spec C2 push notifications): RFC 8291 aes128gcm body, RFC 8292 VAPID header, status mapping.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/index';
import { encryptPayload, fromB64url, sendPush, toB64url, vapidAuthHeader } from '../src/push/webpush';

// RFC 8291 §5 example values.
const RFC = {
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  plaintext: 'When I grow up, I want to be a watermelon',
  body:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml' +
    'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT' +
    'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

const NOW = Date.UTC(2026, 10, 27, 12);
const sub = { endpoint: 'https://push.example.invalid/send/abc', p256dh: RFC.uaPublic, auth: RFC.auth };
const payload = { title: 'Wall taken', body: 'Someone took your wall', url: '/map', tag: 'wall_taken' };

const vapidKeys = async () => {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const raw = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
  return { VAPID_PUBLIC_KEY: toB64url(raw), VAPID_PRIVATE_KEY: jwk.d!, VAPID_SUBJECT: 'mailto:push@vekt.invalid' };
};

afterEach(() => vi.unstubAllGlobals());

describe('web push sender', () => {
  it('encrypts the RFC 8291 example to the published ciphertext', async () => {
    const pub = fromB64url(RFC.asPublic);
    const jwk = { kty: 'EC', crv: 'P-256', x: toB64url(pub.slice(1, 33)), y: toB64url(pub.slice(33, 65)), d: RFC.asPrivate };
    const ecdh = { name: 'ECDH', namedCurve: 'P-256' };
    const serverKeys = {
      privateKey: await crypto.subtle.importKey('jwk', jwk, ecdh, true, ['deriveBits']),
      publicKey: await crypto.subtle.importKey('raw', pub, ecdh, true, []),
    } as CryptoKeyPair;
    const body = await encryptPayload(new TextEncoder().encode(RFC.plaintext), sub, { salt: fromB64url(RFC.salt), serverKeys });
    expect(toB64url(body)).toBe(RFC.body);
  });

  it('signs a VAPID JWT that verifies with the public key and names the endpoint origin', async () => {
    const env = await vapidKeys();
    const header = await vapidAuthHeader(sub.endpoint, env, NOW);
    const m = /^vapid t=([^,]+), k=(.+)$/.exec(header);
    expect(m?.[2]).toBe(env.VAPID_PUBLIC_KEY);
    const [h = '', p = '', s = ''] = m![1]!.split('.');
    const key = await crypto.subtle.importKey('raw', fromB64url(env.VAPID_PUBLIC_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, fromB64url(s), new TextEncoder().encode(`${h}.${p}`));
    expect(ok).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(fromB64url(h)))).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(new TextDecoder().decode(fromB64url(p)))).toEqual({
      aud: 'https://push.example.invalid',
      exp: Math.floor(NOW / 1000) + 12 * 3600,
      sub: 'mailto:push@vekt.invalid',
    });
  });

  it('reuses one VAPID header per push service for hours, then signs afresh', async () => {
    const env = await vapidKeys();
    const first = await vapidAuthHeader(sub.endpoint, env, NOW);
    expect(await vapidAuthHeader('https://push.example.invalid/send/other-device', env, NOW + 60_000)).toBe(first);
    expect(await vapidAuthHeader('https://other-push.example.invalid/send/abc', env, NOW)).not.toBe(first);
    expect(await vapidAuthHeader(sub.endpoint, await vapidKeys(), NOW)).not.toBe(first); // a rotated key signs afresh
    expect(await vapidAuthHeader(sub.endpoint, env, NOW + 7 * 3_600_000)).not.toBe(first);
  });

  it('maps 410 to gone and 201 to ok', async () => {
    const env = (await vapidKeys()) as unknown as Env;
    const fetchStub = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', fetchStub);
    expect(await sendPush(env, sub, payload, NOW)).toBe('ok');
    const [url, init] = fetchStub.mock.calls[0]!;
    expect(url).toBe(sub.endpoint);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ TTL: '86400', 'Content-Encoding': 'aes128gcm' });
    expect(init.signal).toBeInstanceOf(AbortSignal); // a push service that never answers can't hold the cron tick

    fetchStub.mockResolvedValueOnce(new Response(null, { status: 410 }));
    expect(await sendPush(env, sub, payload, NOW)).toBe('gone');
    fetchStub.mockResolvedValueOnce(new Response(null, { status: 500 }));
    expect(await sendPush(env, sub, payload, NOW)).toBe('error');
    fetchStub.mockRejectedValueOnce(new Error('offline'));
    expect(await sendPush(env, sub, payload, NOW)).toBe('error');
  });

  it('returns error without fetching when the VAPID keys are missing', async () => {
    const fetchStub = vi.fn();
    vi.stubGlobal('fetch', fetchStub);
    expect(await sendPush({} as Env, sub, payload, NOW)).toBe('error');
    expect(fetchStub).not.toHaveBeenCalled();
  });
});
