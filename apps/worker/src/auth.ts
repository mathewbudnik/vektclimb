// Sign-in (spec §9): Better Auth on D1 via Drizzle, mounted at /api/auth/*.
// Google, Apple, magic link and the emailed code turn on only when their secrets exist (the code also in dev,
// where it goes to the console). Preview login is a
// key-gated stand-in for pilot testers while neither exists; it is off in production.
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { bearer } from 'better-auth/plugins';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { magicLink } from 'better-auth/plugins/magic-link';
import { drizzle } from 'drizzle-orm/d1';
import type { Context, MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import * as z from 'zod';
import { appleClientSecret, cachedAppleClientSecret, exchangeAppleCode } from './apple';
import * as schema from './db/schema';
import type { Env } from './index';
import { isClean, mixesScripts } from './moderation';

type C = Context<{ Bindings: Env }>;

/** The apps' WebView origins (Capacitor): iOS, then Android. They call the API cross-origin with a bearer token, no cookies. */
export const NATIVE_ORIGINS: readonly string[] = ['capacitor://localhost', 'https://localhost'];
export const isNativeOrigin = (origin: string | undefined): origin is string => origin !== undefined && NATIVE_ORIGINS.includes(origin);

/**
 * The Better Auth routes VEKT serves (path after /api/auth). Everything else Better Auth
 * ships, such as update-user (an unmoderated name and image) or email/password, is 404.
 */
const ROUTES: Record<string, readonly string[]> = {
  '/get-session': ['GET'],
  '/sign-out': ['POST'],
  '/sign-in/social': ['POST'],
  '/error': ['GET'],
  '/ok': ['GET'],
  // Magic link, live only when the plugin is on.
  '/sign-in/magic-link': ['POST'],
  '/magic-link/verify': ['GET'],
  // Emailed code, live only when the plugin is on. Its other routes (verify-email, password reset, change email) stay 404.
  '/email-otp/send-verification-otp': ['POST'],
  '/sign-in/email-otp': ['POST'],
};
const CALLBACK = /^\/callback\/[a-z0-9-]+$/; // OAuth return (Google, Apple)

export function isServedAuthRoute(method: string, path: string): boolean {
  const p = path.replace(/^\/api\/auth/, '');
  if (CALLBACK.test(p)) return method === 'GET' || method === 'POST';
  return ROUTES[p]?.includes(method) ?? false;
}

// Defense in depth inside Better Auth itself (exact paths only, hence the allowlist above).
const DISABLED_PATHS = [
  '/update-user', '/change-email', '/change-password', '/delete-user', '/delete-user/callback',
  '/update-session', '/sign-in/email', '/sign-up/email', '/link-social', '/unlink-account',
  '/list-accounts', '/account-info', '/get-access-token', '/refresh-token', '/list-sessions',
  '/revoke-session', '/revoke-sessions', '/revoke-other-sessions', '/request-password-reset',
  '/reset-password', '/send-verification-email', '/verify-email', '/verify-password',
];

/** The environments that are not the live site, by name: a mistyped value is none of them, so it turns the test logins off. */
const isTestEnv = (env: Env, ...names: string[]) => names.includes(env.ENVIRONMENT);
/** No AUTH_URL (tests, wrangler dev) or one on this machine: a deploy against the live site always has its public URL. */
const authUrlIsLocal = (env: Env) => !env.AUTH_URL || (h => h === 'localhost' || h.endsWith('.localhost') || h === '127.0.0.1' || h === '[::1]')(new URL(env.AUTH_URL).hostname);

export const enabled = (env: Env) => ({
  google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  magicLink: Boolean(env.EMAIL_FROM && env.EMAIL),
  preview: Boolean(env.PREVIEW_LOGIN_KEY) && isTestEnv(env, 'development', 'preview', 'staging'),
  apple: Boolean(env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY && env.APPLE_APP_BUNDLE_ID),
  emailOtp: Boolean(env.EMAIL && env.EMAIL_FROM) || isTestEnv(env, 'development', 'preview'),
  // Local test servers (ENVIRONMENT "development"): sign in by email with no code. The staging test site
  // ("staging") also needs its STAGING_PASSCODE secret, and there only @vekt.test accounts get in.
  devSignIn: (env.ENVIRONMENT === 'development' && authUrlIsLocal(env)) || (env.ENVIRONMENT === 'staging' && Boolean(env.STAGING_PASSCODE)),
});

/** AUTH_URL when set (wrangler.jsonc: the public URL; .dev.vars: the dev server); else the request's origin (tests). */
export function baseURL(env: Env, requestUrl: string): string {
  return env.AUTH_URL || new URL(requestUrl).origin;
}

// ---------- display name rules (shared by preview login and the profile) ----------

export const DisplayName = z
  .string()
  .normalize('NFKC') // fullwidth "Ｍoss" → "Moss"; a decomposed "é" becomes one Latin letter
  .trim()
  .min(2)
  .max(24)
  // Latin, Cyrillic or Greek letters, ASCII digits, space and . _ -; no other scripts.
  .regex(/^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}0-9 ._-]+$/u)
  .refine((s) => !mixesScripts(s))
  .refine(isClean);

// ---------- preview session (server-only: no HTTP route, called from the gated Hono handler) ----------

const previewEmail = async (name: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name.toLowerCase()));
  const hex = [...new Uint8Array(digest).slice(0, 10)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `preview-${hex}@preview.vekt.invalid`;
};

const previewPlugin = {
  id: 'vekt-preview',
  endpoints: {
    previewSession: createAuthEndpoint.serverOnly(
      { method: 'POST', body: z.object({ name: z.string() }) },
      async (ctx) => {
        const email = await previewEmail(ctx.body.name);
        const adapter = ctx.context.internalAdapter;
        const found = await adapter.findUserByEmail(email);
        const user = found?.user ?? (await adapter.createUser({ email, name: ctx.body.name, emailVerified: false }, { method: 'preview' }));
        const session = await adapter.createSession(user.id);
        await setSessionCookie(ctx, { session, user });
        return ctx.json({ userId: user.id, created: !found });
      },
    ),
    devSession: createAuthEndpoint.serverOnly(
      { method: 'POST', body: z.object({ email: z.string() }) },
      async (ctx) => {
        const adapter = ctx.context.internalAdapter;
        const found = await adapter.findUserByEmail(ctx.body.email);
        const user = found?.user ?? (await adapter.createUser({ email: ctx.body.email, name: '', emailVerified: true }, { method: 'dev' }));
        const session = await adapter.createSession(user.id);
        await setSessionCookie(ctx, { session, user });
        return ctx.json({ userId: user.id });
      },
    ),
  },
} satisfies BetterAuthPlugin;

// ---------- emailed code ----------

/** The App Review account's fixed code: only when both secrets are set and the address matches. */
function reviewCode(env: Env, email: string): string | undefined {
  const reviewEmail = env.REVIEW_LOGIN_EMAIL?.trim().toLowerCase();
  // Exactly 6 digits, like every other code: anything else would never fit the app's code field.
  if (!reviewEmail || !/^\d{6}$/.test(env.REVIEW_LOGIN_CODE ?? '') || email.trim().toLowerCase() !== reviewEmail) return undefined;
  return env.REVIEW_LOGIN_CODE;
}

function emailCodePlugin(env: Env) {
  return emailOTP({
    otpLength: 6,
    expiresIn: 600,
    disableSignUp: false,
    storeOTP: 'hashed',
    // undefined falls back to Better Auth's random 6-digit code.
    generateOTP: ({ email }) => reviewCode(env, email),
    sendVerificationOTP: async ({ email, otp, type }) => {
      // Only sign-in codes are used; the routes for the other types are 404, so don't mail them.
      if (type !== 'sign-in' || reviewCode(env, email)) return;
      if (!env.EMAIL || !env.EMAIL_FROM) {
        console.log(`[dev] VEKT code for ${email}: ${otp}`);
        return;
      }
      await env.EMAIL.send({
        from: env.EMAIL_FROM,
        to: email,
        subject: 'Your VEKT code',
        text: `Your VEKT code is ${otp}. It expires in 10 minutes.`,
      });
    },
  });
}

// ---------- the auth instance ----------

export function createAuth(env: Env, requestUrl: string) {
  const on = enabled(env);
  const url = baseURL(env, requestUrl);
  return betterAuth({
    appName: 'VEKT',
    baseURL: url,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [url, ...NATIVE_ORIGINS],
    disabledPaths: DISABLED_PATHS,
    database: drizzleAdapter(drizzle(env.DB), {
      provider: 'sqlite',
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    socialProviders: {
      ...(on.google && {
        google: {
          // The iOS app's ID tokens are issued to its own client; the first entry stays the web redirect client.
          clientId: env.GOOGLE_IOS_CLIENT_ID ? [env.GOOGLE_CLIENT_ID!, env.GOOGLE_IOS_CLIENT_ID] : env.GOOGLE_CLIENT_ID!,
          clientSecret: env.GOOGLE_CLIENT_SECRET!,
        },
      }),
      ...(on.apple && {
        apple: {
          clientId: env.APPLE_CLIENT_ID!,
          // Signed ahead in the /api/auth/* handler (signing is async); only the web redirect flow uses it.
          clientSecret: cachedAppleClientSecret(env) ?? '',
          // ID tokens from the web (Services ID) and from the native sheet (bundle ID).
          audience: [env.APPLE_CLIENT_ID!, env.APPLE_APP_BUNDLE_ID!],
          appBundleIdentifier: env.APPLE_APP_BUNDLE_ID!,
        },
      }),
    },
    advanced: {
      useSecureCookies: true,
      defaultCookieAttributes: { httpOnly: true, secure: true, sameSite: 'lax' },
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    telemetry: { enabled: false },
    plugins: [
      previewPlugin,
      // The app sends the session token as Authorization: Bearer; sign-in responses carry it as set-auth-token.
      bearer(),
      ...(on.magicLink
        ? [
            magicLink({
              expiresIn: 600,
              sendMagicLink: async ({ email, url: link }) => {
                await env.EMAIL!.send({
                  from: env.EMAIL_FROM!,
                  to: email,
                  subject: 'VEKT sign-in link',
                  text: `Sign in to VEKT: ${link}\n\nThe link works once and expires in 10 minutes.`,
                });
              },
            }),
          ]
        : []),
      ...(on.emailOtp ? [emailCodePlugin(env)] : []),
    ],
  });
}

/**
 * Better Auth's own routes, with the Apple client secret signed first (createAuth is sync, signing isn't).
 * A bad key only breaks Apple's web redirect: every other route, the native Apple sign-in included, still runs.
 */
export async function authHandler(c: C): Promise<Response> {
  const limited = await otpRateLimit(c);
  if (limited) return limited;
  if (enabled(c.env).apple) {
    await appleClientSecret(c.env).catch((err) => console.error('apple client secret failed', err));
  }
  return getAuth(c).handler(c.req.raw);
}

export type Auth = ReturnType<typeof createAuth>;

const authCache = new WeakMap<Request, Auth>();
/** One auth instance per request (env bindings are per request on Workers). */
export function getAuth(c: C): Auth {
  let auth = authCache.get(c.req.raw);
  if (!auth) {
    auth = createAuth(c.env, c.req.url);
    authCache.set(c.req.raw, auth);
  }
  return auth;
}

// ---------- requireUser / requirePlayer ----------

export type SessionUser = { id: string; displayName: string };
type PlayerRow = { display_name: string; birth_year: number | null; deleted_at: number | null };

async function sessionAndPlayer(c: C) {
  const s = await getAuth(c).api.getSession({ headers: c.req.raw.headers });
  if (!s) throw new HTTPException(401, { res: c.json({ error: 'unauthorized' }, 401) });
  const p = await c.env.DB.prepare('SELECT display_name, birth_year, deleted_at FROM players WHERE id = ?')
    .bind(s.user.id)
    .first<PlayerRow>();
  return { id: s.user.id, player: p };
}

/**
 * Any signed-in user, profile done or not; 401 `{error:'unauthorized'}` otherwise. Only for
 * /api/me, /api/me/profile, /api/me/home-gym, /api/me/delete and /api/me/restore. `displayName` is the moderated
 * players name, or '' before the profile exists (never Better Auth's `user.name`, which comes
 * unfiltered from the provider). `deletedAt` is set while a deleted account waits out its 30 days.
 */
export async function requireUser(
  c: C,
): Promise<SessionUser & { profileComplete: boolean; birthYear: number | null; deletedAt: number | null }> {
  const { id, player } = await sessionAndPlayer(c);
  return {
    id,
    displayName: player?.display_name ?? '',
    birthYear: player?.birth_year ?? null,
    profileComplete: player?.birth_year != null,
    deletedAt: player?.deleted_at ?? null,
  };
}

/** 403 `{error:'deleted'}`: a deleted account can only read /api/me and restore itself. */
export function deletedError(c: C): never {
  throw new HTTPException(403, { res: c.json({ error: 'deleted' }, 403) });
}

/**
 * A player who has passed the 18+ gate: 401 without a session, 403
 * `{error:'profile_incomplete'}` without a players row or birth year, 403 `{error:'deleted'}`
 * while the account is deleted. Every other route uses this.
 */
export async function requirePlayer(c: C): Promise<SessionUser> {
  const { id, player } = await sessionAndPlayer(c);
  if (!player || player.birth_year == null) {
    throw new HTTPException(403, { res: c.json({ error: 'profile_incomplete' }, 403) });
  }
  if (player.deleted_at != null) deletedError(c);
  return { id, displayName: player.display_name };
}

/**
 * 403 `{error:'suspended'}` while the owner's suspension runs: no new display, crew or FA name.
 * Suspension only stops naming; the player still climbs and scores.
 */
export async function refuseIfSuspended(c: C, userId: string, now = Date.now()): Promise<void> {
  const row = await c.env.DB.prepare('SELECT suspended_until FROM players WHERE id = ?').bind(userId).first<{ suspended_until: number | null }>();
  if (row?.suspended_until != null && row.suspended_until > now) {
    throw new HTTPException(403, { res: c.json({ error: 'suspended' }, 403) });
  }
}

// ---------- requireOwner: the owner list in the OWNER_EMAILS server setting ----------

/** Lower-cased, trimmed addresses from the comma-separated OWNER_EMAILS; empty when unset. */
export const ownerEmails = (env: Env): Set<string> =>
  new Set((env.OWNER_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean));

/**
 * The session user, only when their sign-in email is on the owner list and the account is not deleted. Anyone else, signed
 * out or not, gets the same 404 `{error:'not_found'}` an unknown route gets, so the page doesn't show it exists.
 */
export async function requireOwner(c: C): Promise<{ id: string; email: string }> {
  const owners = ownerEmails(c.env);
  const s = owners.size ? await getAuth(c).api.getSession({ headers: c.req.raw.headers }) : null;
  const email = s?.user.email?.trim().toLowerCase();
  const deleted = s && email && owners.has(email)
    ? await c.env.DB.prepare('SELECT 1 AS x FROM players WHERE id = ? AND deleted_at IS NOT NULL').bind(s.user.id).first()
    : null;
  if (!s || !email || !owners.has(email) || deleted) throw new HTTPException(404, { res: c.json({ error: 'not_found' }, 404) });
  return { id: s.user.id, email };
}

// ---------- CORS: only the native apps' origins (the web app is same-origin and needs none) ----------

export const nativeCors: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  // The WebSocket handshake isn't subject to CORS, and its 101 response has immutable headers.
  if (c.req.header('upgrade')?.toLowerCase() === 'websocket') return next();
  const origin = c.req.header('origin');
  const native = isNativeOrigin(origin);
  if (native && c.req.method === 'OPTIONS') {
    const res = new Response(null, { status: 204 });
    res.headers.set('Access-Control-Allow-Origin', origin);
    res.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.headers.set('Access-Control-Allow-Headers', 'authorization, content-type');
    res.headers.set('Access-Control-Max-Age', '600');
    res.headers.append('Vary', 'Origin');
    return res;
  }
  await next();
  if (c.res.status === 101) return;
  // A Durable Object's response (the /live route without an upgrade) has immutable headers: copy it first.
  c.res = new Response(c.res.body, c.res);
  // Vary on every response, so a shared cache never serves one origin's CORS answer to another.
  c.res.headers.append('Vary', 'Origin');
  if (!native) return;
  c.res.headers.set('Access-Control-Allow-Origin', origin);
  // The app reads the bearer token from this header; browsers hide it from cross-origin pages otherwise.
  c.res.headers.set('Access-Control-Expose-Headers', 'set-auth-token');
};

// ---------- CSRF: Origin check on state-changing /api/* requests ----------

export const originCheck: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  if (c.req.method === 'GET' || c.req.method === 'HEAD' || c.req.method === 'OPTIONS') return next();
  // Apple returns from web sign-in with a cross-site form POST. The library only turns that POST into a redirect
  // to the GET callback, which then checks the OAuth state: the state is this route's CSRF check, not the Origin.
  if (c.req.method === 'POST' && c.req.path.startsWith('/api/auth/') && CALLBACK.test(c.req.path.slice('/api/auth'.length))) return next();
  const origin = c.req.header('origin');
  const allowed = [new URL(c.req.url).origin, baseURL(c.env, c.req.url), ...NATIVE_ORIGINS];
  if (!origin || !allowed.includes(origin)) return c.json({ error: 'bad_origin' }, 403);
  return next();
};

// ---------- emailed-code rate limits (D1, so they hold across isolates) ----------

const OTP_WINDOW_MS = 10 * 60 * 1000;
const OTP_LIMITS = { 'send-email': 5, 'send-ip': 20, 'sign-in-email-ip': 10, 'sign-in-ip': 50, 'sign-in-email': 30, 'review-day': 50 } as const;
const REVIEW_WINDOW_MS = 24 * 60 * 60 * 1000; // the App Review address's fixed code gets a daily cap on top
const OTP_PATHS: Record<string, (keyof typeof OTP_LIMITS)[]> = {
  '/api/auth/email-otp/send-verification-otp': ['send-email', 'send-ip'],
  '/api/auth/sign-in/email-otp': ['sign-in-email-ip', 'sign-in-ip', 'sign-in-email'],
  '/api/auth/sign-in/magic-link': ['send-email', 'send-ip'], // also sends mail, so the same send limits
};

/**
 * 429 `{error:'rate_limited'}` before Better Auth runs, per 10 minutes: at most 5 sends per email and 20 per IP; and
 * sign-in attempts at most 10 per email from one IP, 50 per IP (room for a gym's shared Wi-Fi) and 30 per email from
 * anywhere. Keying the tight cap on email and IP means someone guessing from one address can't lock the person out
 * everywhere. Each send re-issues the code (and its attempt cap), so these are what stop inbox spam and code
 * guessing, the fixed review code included. Null when the request may go on.
 */
async function otpRateLimit(c: C): Promise<Response | null> {
  const kinds = c.req.method === 'POST' ? OTP_PATHS[c.req.path] : undefined;
  const on = enabled(c.env);
  if (!kinds || !(c.req.path === '/api/auth/sign-in/magic-link' ? on.magicLink : on.emailOtp)) return null;
  // A clone, so Better Auth can still read the body.
  const body = (await c.req.raw.clone().json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : null;
  const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
  const db = c.env.DB;
  const now = Date.now();
  await db
    .prepare("DELETE FROM otp_attempts WHERE (kind != 'review-day' AND at < ?1) OR (kind = 'review-day' AND at < ?2)")
    .bind(now - OTP_WINDOW_MS, now - REVIEW_WINDOW_MS)
    .run();
  const reviewTry = kinds.includes('sign-in-email') && email != null && reviewCode(c.env, email) !== undefined;
  for (const kind of reviewTry ? [...kinds, 'review-day' as const] : kinds) {
    const key = kind === 'send-ip' || kind === 'sign-in-ip' ? ip : email == null ? null : kind === 'sign-in-email-ip' ? `${email}|${ip}` : email;
    if (key == null) continue; // no email: Better Auth refuses the body itself
    // Count and record in one statement, so concurrent tries can't slip past the limit.
    const recorded = await db
      .prepare(
        `INSERT INTO otp_attempts (kind, key, at)
         SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM otp_attempts WHERE kind = ?1 AND key = ?2 AND at >= ?4) < ?5`,
      )
      .bind(kind, key, now, now - (kind === 'review-day' ? REVIEW_WINDOW_MS : OTP_WINDOW_MS), OTP_LIMITS[kind])
      .run();
    if (recorded.meta.changes === 0) return c.json({ error: 'rate_limited' }, 429);
  }
  return null;
}

// ---------- Sign in with Apple: keep a refresh token so deletion can revoke it ----------

const AppleCodeBody = z.object({ code: z.string().min(1).max(2048) });

/**
 * POST /api/auth/apple/code {code}: the native sheet's one-time authorization code, sent after the
 * ID-token sign-in. Exchanged once; the refresh token goes on the user's Apple account row. A 204
 * no-op when Apple is off or the user has no Apple account.
 */
export async function appleCode(c: C) {
  const u = await requireUser(c);
  if (!enabled(c.env).apple) return c.body(null, 204);
  const body = AppleCodeBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'invalid', field: 'code' }, 400);
  const db = c.env.DB;
  const row = await db
    .prepare(`SELECT id, account_id FROM account WHERE user_id = ? AND provider_id = 'apple'`)
    .bind(u.id)
    .first<{ id: string; account_id: string }>();
  if (!row) return c.body(null, 204);
  const tokens = await exchangeAppleCode(c.env, body.data.code);
  if (!tokens) {
    console.error('apple code exchange failed'); // deletion can't revoke this account's tokens
    return c.body(null, 204);
  }
  // Only a code issued to this user's own Apple ID: another person's token must never land on this account.
  if (tokens.sub !== row.account_id) {
    console.error('apple code belongs to another apple user');
    return c.body(null, 204);
  }
  await db.prepare('UPDATE account SET refresh_token = ?, updated_at = ? WHERE id = ?').bind(tokens.refreshToken, Date.now(), row.id).run();
  return c.body(null, 204);
}

// ---------- preview login ----------

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const DEV_MAX_ATTEMPTS = 10; // wrong staging passcode tries per IP per window

/** Constant-time string comparison: hash both sides, then compare every byte. */
async function safeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const u = new Uint8Array(x);
  const v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i]! ^ v[i]!;
  return diff === 0;
}

const PreviewBody = z.object({ key: z.string().max(256), name: z.string().max(64) });

/** POST /api/auth/preview {key, name}: 404 when off, 429 over the limit, 403 on a wrong key. */
export async function previewLogin(c: C) {
  if (!enabled(c.env).preview) return c.json({ error: 'not_found' }, 404);

  const db = c.env.DB;
  const ip = c.req.header('cf-connecting-ip') ?? 'unknown';
  const now = Date.now();
  await db.prepare('DELETE FROM preview_login_attempts WHERE at < ?').bind(now - WINDOW_MS).run();
  // Count and record in one statement, so concurrent tries can't slip past the limit.
  const recorded = await db
    .prepare(
      `INSERT INTO preview_login_attempts (ip, at)
       SELECT ?1, ?2 WHERE (SELECT count(*) FROM preview_login_attempts WHERE ip = ?1 AND at >= ?3) < ?4`,
    )
    .bind(ip, now, now - WINDOW_MS, MAX_ATTEMPTS)
    .run();
  if (recorded.meta.changes === 0) return c.json({ error: 'rate_limited' }, 429);

  const body = PreviewBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'invalid', field: 'body' }, 400);
  if (!(await safeEqual(body.data.key, c.env.PREVIEW_LOGIN_KEY!))) return c.json({ error: 'forbidden' }, 403);
  const name = DisplayName.safeParse(body.data.name);
  if (!name.success) return c.json({ error: 'invalid', field: 'name' }, 400);

  const { headers, response } = await getAuth(c).api.previewSession({
    body: { name: name.data },
    headers: c.req.raw.headers,
    returnHeaders: true,
  });
  await db
    .prepare('INSERT INTO players (id, display_name) VALUES (?, ?) ON CONFLICT (id) DO NOTHING')
    .bind(response.userId, name.data)
    .run();
  for (const cookie of headers.getSetCookie()) c.header('Set-Cookie', cookie, { append: true });
  const token = headers.get('set-auth-token');
  if (token) c.header('set-auth-token', token);
  c.header('Cache-Control', 'no-store');
  return c.json({ ok: true });
}

const DevBody = z.object({ email: z.string().trim().toLowerCase().email().max(254), passcode: z.string().max(200).optional() });

/**
 * POST /api/auth/dev {email, passcode?}: sign in with no code. 404 unless ENVIRONMENT is "development" (local
 * test servers) or "staging" with STAGING_PASSCODE set. On staging only @vekt.test emails with the passcode.
 */
export async function devSignIn(c: C) {
  if (!enabled(c.env).devSignIn) return c.json({ error: 'not_found' }, 404);
  const body = DevBody.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'invalid', field: 'email' }, 400);
  if (c.env.ENVIRONMENT === 'staging') {
    if (!body.data.email.endsWith('@vekt.test')) return c.json({ error: 'test_accounts_only', field: 'email' }, 403);
    // Per IP, like previewLogin; the 'dev:' prefix keeps these counts apart from the preview key's. Every try takes a
    // slot first (so concurrent guesses can't slip past), and a right passcode gives its slot back: only wrong tries count.
    const db = c.env.DB;
    const ip = `dev:${c.req.header('cf-connecting-ip') ?? 'unknown'}`;
    const now = Date.now();
    await db.prepare('DELETE FROM preview_login_attempts WHERE at < ?').bind(now - WINDOW_MS).run();
    const recorded = await db
      .prepare(
        `INSERT INTO preview_login_attempts (ip, at)
         SELECT ?1, ?2 WHERE (SELECT count(*) FROM preview_login_attempts WHERE ip = ?1 AND at >= ?3) < ?4`,
      )
      .bind(ip, now, now - WINDOW_MS, DEV_MAX_ATTEMPTS)
      .run();
    if (recorded.meta.changes === 0) return c.json({ error: 'rate_limited' }, 429);
    if (!(await safeEqual(body.data.passcode ?? '', c.env.STAGING_PASSCODE!))) return c.json({ error: 'wrong_passcode', field: 'passcode' }, 403);
    await db
      .prepare('DELETE FROM preview_login_attempts WHERE rowid = (SELECT rowid FROM preview_login_attempts WHERE ip = ? AND at = ? LIMIT 1)')
      .bind(ip, now)
      .run();
  }
  const { headers } = await getAuth(c).api.devSession({ body: { email: body.data.email }, headers: c.req.raw.headers, returnHeaders: true });
  for (const cookie of headers.getSetCookie()) c.header('Set-Cookie', cookie, { append: true });
  const token = headers.get('set-auth-token');
  if (token) c.header('set-auth-token', token);
  c.header('Cache-Control', 'no-store');
  return c.json({ ok: true });
}
