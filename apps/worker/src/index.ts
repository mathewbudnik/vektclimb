import { DurableObject } from 'cloudflare:workers';
import { Hono } from 'hono';
import pkg from '../package.json';
import { enabled, getAuth, isServedAuthRoute, originCheck, previewLogin } from './auth';
import { gymRoutes } from './routes/gym';
import { logRoutes, type LedgerAscent } from './routes/log';
import { meRoutes } from './routes/me';

export type Env = {
  DB: D1Database;
  BLOBS: KVNamespace;
  GYM_ROOM: DurableObjectNamespace<GymRoom>;
  ENVIRONMENT: string;
  KAYA_IMPORT_ENABLED: string;
  BETTER_AUTH_SECRET: string;
  /** Public base URL for auth callbacks; unset in tests (the request origin is used). */
  AUTH_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  EMAIL_FROM?: string;
  /** Email sending binding for magic links; not configured yet. */
  EMAIL?: { send(msg: { from: string; to: string; subject: string; text: string }): Promise<unknown> };
  PREVIEW_LOGIN_KEY?: string;
};

export class GymRoom extends DurableObject {
  /** New ledger rows from POST /api/log. No-op until the live gym state lands (Task 11). */
  async applyAscents(_ascents: LedgerAscent[]): Promise<void> {}
}

export const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', originCheck);

app.get('/api/health', (c) => c.json({ ok: true, version: pkg.version }));
app.route('/api/gyms', gymRoutes);
app.route('/api/me', meRoutes);
app.route('/api/log', logRoutes);

// Before the Better Auth catch-all, so these are ours.
app.get('/api/auth/providers', (c) => c.json(enabled(c.env)));
app.post('/api/auth/preview', previewLogin);
app.on(['GET', 'POST'], '/api/auth/*', (c) =>
  isServedAuthRoute(c.req.method, c.req.path) ? getAuth(c).handler(c.req.raw) : c.json({ error: 'not_found' }, 404),
);

const scheduled: ExportedHandlerScheduledHandler<Env> = async () => {};

export default { fetch: app.fetch, scheduled };
