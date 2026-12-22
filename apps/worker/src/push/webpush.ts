// Web Push sender (spec C2 push notifications): RFC 8291 aes128gcm payload encryption and RFC 8292 VAPID,
// with crypto.subtle only.
import type { Env } from '../index';

export type PushSub = { endpoint: string; p256dh: string; auth: string };
type VapidEnv = { VAPID_PUBLIC_KEY: string; VAPID_PRIVATE_KEY: string; VAPID_SUBJECT: string };

const RECORD_SIZE = 4096;
const TTL_SECONDS = 86400;
const JWT_LIFETIME_SECONDS = 12 * 3600;
const P256 = { namedCurve: 'P-256' } as const;
const utf8 = new TextEncoder();
const ascii = (text: string) => new Uint8Array(utf8.encode(text));

export const toB64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const fromB64url = (text: string): Uint8Array<ArrayBuffer> => {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
};

const concat = (...parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

const hkdf = async (salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, bytes: number) => {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8));
};

/** The RFC 8291 aes128gcm body for one subscription. `fixed` pins the salt and sender keys (tests only). */
export const encryptPayload = async (
  plaintext: Uint8Array,
  sub: { p256dh: string; auth: string },
  fixed?: { salt: Uint8Array; serverKeys: CryptoKeyPair },
): Promise<Uint8Array> => {
  const salt = fixed ? new Uint8Array(fixed.salt) : crypto.getRandomValues(new Uint8Array(16));
  const serverKeys =
    fixed?.serverKeys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', ...P256 }, true, ['deriveBits'])) as CryptoKeyPair);
  const uaPublic = fromB64url(sub.p256dh);
  const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', serverKeys.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', ...P256 }, false, []);
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as SubtleCryptoDeriveKeyAlgorithm, serverKeys.privateKey, 256),
  );

  const keyInfo = concat(utf8.encode('WebPush: info\0'), uaPublic, asPublic);
  const ikm = await hkdf(fromB64url(sub.auth), ecdhSecret, keyInfo, 32);
  const cek = await hkdf(salt, ikm, ascii('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, ascii('Content-Encoding: nonce\0'), 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const record = concat(plaintext, new Uint8Array([2]));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, record));

  const header = new Uint8Array(21);
  header.set(salt);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = asPublic.length;
  return concat(header, asPublic, ciphertext);
};

// Per isolate, keyed by the push service and everything that goes into the token, so a rotated key signs afresh.
// A header is reused for half the token's lifetime, so it always has hours left when sent.
const HEADER_REUSE_MS = (JWT_LIFETIME_SECONDS * 1000) / 2;
const headerCache = new Map<string, { header: Promise<string>; at: number }>();

/** `vapid t=<ES256 JWT>, k=<public key>` for the endpoint's push service. Reused per push service for 6 hours. */
export const vapidAuthHeader = (endpoint: string, env: VapidEnv, now: number): Promise<string> => {
  const key = `${new URL(endpoint).origin}|${env.VAPID_PUBLIC_KEY}|${env.VAPID_PRIVATE_KEY}|${env.VAPID_SUBJECT}`;
  const hit = headerCache.get(key);
  if (hit && now - hit.at < HEADER_REUSE_MS && now >= hit.at) return hit.header;
  const header = signVapidHeader(endpoint, env, now);
  headerCache.set(key, { header, at: now });
  header.catch(() => headerCache.get(key)?.header === header && headerCache.delete(key)); // a key that won't import is tried again next time
  return header;
};

const signVapidHeader = async (endpoint: string, env: VapidEnv, now: number): Promise<string> => {
  const pub = fromB64url(env.VAPID_PUBLIC_KEY);
  const jwk = { kty: 'EC', crv: 'P-256', x: toB64url(pub.slice(1, 33)), y: toB64url(pub.slice(33, 65)), d: env.VAPID_PRIVATE_KEY };
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', ...P256 }, false, ['sign']);
  const part = (o: object) => toB64url(utf8.encode(JSON.stringify(o)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + JWT_LIFETIME_SECONDS, sub: env.VAPID_SUBJECT };
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`;
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8.encode(unsigned)));
  return `vapid t=${unsigned}.${toB64url(signature)}, k=${env.VAPID_PUBLIC_KEY}`;
};

/** Sends one notification. 'gone' means the push service dropped the subscription. */
export const sendPush = async (
  env: Env,
  sub: PushSub,
  payload: { title: string; body: string; url: string; tag: string },
  now: number,
): Promise<'ok' | 'gone' | 'error'> => {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return 'error';
  try {
    const body = await encryptPayload(utf8.encode(JSON.stringify(payload)), sub);
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await vapidAuthHeader(sub.endpoint, { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT }, now),
        TTL: String(TTL_SECONDS),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 200 || res.status === 201) return 'ok';
    if (res.status === 404 || res.status === 410) return 'gone';
    return 'error';
  } catch {
    return 'error';
  }
};
