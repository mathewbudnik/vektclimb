// Sign-in (spec §9): Better Auth on D1 via Drizzle, mounted at /api/auth/*.
// Google and magic link turn on only when their secrets exist. Preview login is a
// key-gated stand-in for pilot testers while neither exists; it is off in production.
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { createAuthEndpoint } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { magicLink } from 'better-auth/plugins/magic-link';
import { drizzle } from 'drizzle-orm/d1';
import type { Context, MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import * as z from 'zod';
import * as schema from './db/schema';
import type { Env } from './index';
import { isClean } from './moderation';

type C = Context<{ Bindings: Env }>;

export const enabled = (env: Env) => ({
  google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  magicLink: Boolean(env.EMAIL_FROM && env.EMAIL),
  preview: Boolean(env.PREVIEW_LOGIN_KEY) && env.ENVIRONMENT !== 'production',
});

/** AUTH_URL when set (wrangler.jsonc: the public URL; .dev.vars: the dev server); else the request's origin (tests). */
export function baseURL(env: Env, requestUrl: string): string {
  return env.AUTH_URL || new URL(requestUrl).origin;
}

// ---------- display name rules (shared by preview login and the profile) ----------

export const DisplayName = z
  .string()
  .trim()
  .min(2)
  .max(24)
  .regex(/^[\p{L}\p{N} ._-]+$/u)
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
  },
} satisfies BetterAuthPlugin;

// ---------- the auth instance ----------

export function createAuth(env: Env, requestUrl: string) {
  const on = enabled(env);
  const url = baseURL(env, requestUrl);
  return betterAuth({
    appName: 'VEKT',
    baseURL: url,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [url],
    database: drizzleAdapter(drizzle(env.DB), {
      provider: 'sqlite',
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    socialProviders: on.google
      ? { google: { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: env.GOOGLE_CLIENT_SECRET! } }
      : {},
    advanced: {
      useSecureCookies: true,
      defaultCookieAttributes: { httpOnly: true, secure: true, sameSite: 'lax' },
    },
    telemetry: { enabled: false },
    plugins: [
      previewPlugin,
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
    ],
  });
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

// ---------- requireUser ----------

export type SessionUser = { id: string; displayName: string };

/** The signed-in user, or a 401 `{error:'unauthorized'}` response thrown to the caller. */
export async function requireUser(c: C): Promise<SessionUser> {
  const s = await getAuth(c).api.getSession({ headers: c.req.raw.headers });
  if (!s) throw new HTTPException(401, { res: c.json({ error: 'unauthorized' }, 401) });
  const p = await c.env.DB.prepare('SELECT display_name FROM players WHERE id = ?')
    .bind(s.user.id)
    .first<{ display_name: string }>();
  return { id: s.user.id, displayName: p?.display_name ?? s.user.name };
}

// ---------- CSRF: Origin check on state-changing /api/* requests ----------

export const originCheck: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  if (c.req.method === 'GET' || c.req.method === 'HEAD' || c.req.method === 'OPTIONS') return next();
  const origin = c.req.header('origin');
  const allowed = [new URL(c.req.url).origin, baseURL(c.env, c.req.url)];
  if (!origin || !allowed.includes(origin)) return c.json({ error: 'bad_origin' }, 403);
  return next();
};

// ---------- preview login ----------

const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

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
  const tries = await db
    .prepare('SELECT count(*) AS n FROM preview_login_attempts WHERE ip = ? AND at >= ?')
    .bind(ip, now - WINDOW_MS)
    .first<{ n: number }>();
  if ((tries?.n ?? 0) >= MAX_ATTEMPTS) return c.json({ error: 'rate_limited' }, 429);
  await db.prepare('INSERT INTO preview_login_attempts (ip, at) VALUES (?, ?)').bind(ip, now).run();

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
  c.header('Cache-Control', 'no-store');
  return c.json({ ok: true });
}
