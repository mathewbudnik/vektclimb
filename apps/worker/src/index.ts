import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { routePath } from 'hono/route';
import pkg from '../package.json';
import { appleCode, authHandler, enabled, isServedAuthRoute, nativeCors, originCheck, previewLogin, devSignIn } from './auth';
import { GymRoom } from './gym-room';
import { blockRoutes } from './routes/blocks';
import { feedRoutes } from './routes/feed';
import { feedReactionRoutes } from './routes/feedReactions';
import { followRoutes, followingRoutes } from './routes/follows';
import { commentRoutes, sessionDetailRoutes } from './routes/sessionDetail';
import { sessionPrivacyListRoutes, sessionPrivacyRoutes } from './routes/sessionPrivacy';
import { crewRoutes } from './routes/crew';
import { faRoutes } from './routes/fa';
import { gymRoutes } from './routes/gym';
import { importRoutes } from './routes/imports';
import { inboxRoutes } from './routes/inbox';
import { exportRoutes, pruneExportRequests } from './routes/export';
import { sessionsRoutes } from './routes/sessions';
import { streakRoutes } from './routes/streak';
import { climberRoutes } from './routes/climber';
import { progressRoutes } from './routes/progress';
import { goalRoutes, weeksRoutes } from './routes/weeks';
import { sentRoutes } from './routes/sent';
import { gymPageRoutes } from './routes/gymPage';
import { leagueRoutes } from './routes/league';
import { ensureBounties } from './bounties';
import { runCharacters } from './characters';
import { ensureWeek } from './league';
import { checkinRoutes } from './routes/checkin';
import { dnaRoutes } from './routes/dna';
import { logRoutes } from './routes/log';
import { firstRunRoutes } from './routes/firstRun';
import { meRoutes } from './routes/me';
import { privacyRoutes } from './routes/privacy';
import { sweepBeta } from './beta';
import { purgeDeleted } from './purge';
import { pushSweep } from './push/sweep';
import { pushRoutes } from './routes/push';
import { reactionRoutes } from './routes/reactions';
import { adminReportRoutes, reportRoutes } from './routes/reports';
import { missingClimbRoutes } from './routes/missingClimb';
import { clientErrorRoutes } from './routes/clientError';
import { recapRoutes } from './routes/recap';
import { replayRoutes } from './routes/replay';
import { scoutRoutes } from './routes/scout';
import { climbProjectRoutes, meProjectRoutes } from './routes/projects';
import { climbPageRoutes } from './routes/climb';
import { betaRoutes } from './routes/beta';
import { sprayHoldRoutes } from './spray/holds';
import { sprayBrowseRoutes } from './spray/browse';
import { sprayProblemRoutes } from './spray/problems';
import { spraySocialRoutes } from './spray/social';
import { sprayResetRoutes } from './spray/reset';
import { sprayListRoutes } from './spray/lists';
import { sprayLeaderboardRoutes } from './spray/leaderboard';
import { sprayGymRoutes, sprayRoutes } from './spray/routes';
import { ascentRoutes } from './routes/ascents';
import { ratingRoutes } from './routes/ratings';
import { climbCommentDeleteRoutes, climbCommentRoutes } from './routes/climbComments';
import { listRoutes, myListRoutes } from './routes/lists';
import { tagRoutes, tagsRoutes } from './routes/tags';
import { lockDueScouts } from './scout';
import { adminSyncRoutes } from './routes/sync';
import { setterRoutes } from './setter/routes';
import { makeDueRuns } from './setter/autoReports';
import { SYNC_CRON, syncTurn } from './sync/scheduled';
import { gameOn } from './game';

export type Env = {
  DB: D1Database;
  BLOBS: KVNamespace;
  /** Beta video storage; unset until R2 is enabled (the feature then reports `enabled: false`). */
  BETA?: R2Bucket;
  /** Setter photos and video: the same bucket under its own binding, unset until R2 is enabled (media hidden, routes 503). */
  SETTER_MEDIA?: R2Bucket;
  GYM_ROOM: DurableObjectNamespace<GymRoom>;
  ENVIRONMENT: string;
  KAYA_IMPORT_ENABLED: string;
  /** Comma-separated gym slugs with the territory game off; unset or empty = on everywhere. */
  GAME_OFF_GYMS?: string;
  BETTER_AUTH_SECRET: string;
  /** Public base URL for auth callbacks; unset in tests (the request origin is used). */
  AUTH_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** The iOS app's Google client; its ID tokens are accepted alongside the web client's. */
  GOOGLE_IOS_CLIENT_ID?: string;
  /** Sign in with Apple: the Services ID, team, key ID, .p8 key (PEM) and the app's bundle ID. Secrets, never in the repo. */
  APPLE_CLIENT_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
  APPLE_APP_BUNDLE_ID?: string;
  /** App Review's demo login: this address signs in with this fixed emailed code, and nothing is sent. Unset: no such login. */
  REVIEW_LOGIN_EMAIL?: string;
  REVIEW_LOGIN_CODE?: string;
  EMAIL_FROM?: string;
  /** 'on' turns on report sending, but no sender is wired yet: runs are kept and noted `no_sender`. Unset: sending is off. */
  REPORT_EMAIL?: string;
  /** Email sending binding for magic links and emailed codes; not configured yet. */
  EMAIL?: { send(msg: { from: string; to: string; subject: string; text: string }): Promise<unknown> };
  PREVIEW_LOGIN_KEY?: string;
  /** The staging test site's sign-in passcode (ENVIRONMENT "staging" only). A server secret, never in the repo. */
  STAGING_PASSCODE?: string;
  /** Comma-separated sign-in emails allowed on /admin/reports. A server secret, never in the repo. */
  OWNER_EMAILS?: string;
  /** Web push (VAPID) keys and contact. Server secrets, never in the repo. */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  /** Native iOS push (APNs): the .p8 key's ID and PEM, the team, the app's bundle ID as topic, and 'development' or 'production'. All five on turns it on. Secrets, never in the repo. */
  APNS_KEY_ID?: string;
  APNS_TEAM_ID?: string;
  APNS_PRIVATE_KEY?: string;
  APNS_TOPIC?: string;
  APNS_ENV?: string;
  /** The Plastic login the set sync reads with. A server secret, never in the repo. Unset turns the sync off. */
  PLASTIC_REFRESH_TOKEN?: string;
  /** The commit this deploy was built from (`--var GIT_SHA:<sha>` at deploy), shown by /api/health. Unset: null. */
  GIT_SHA?: string;
};

export { GymRoom };

export const app = new Hono<{ Bindings: Env }>();

// S6: the hold check's refusals (a bad origin included) are as uncacheable as its answers, so its headers are set before the origin check.
app.use('/api/spray/photos/:id/hold-check', async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Cookie');
  await next();
});
const SECURITY_HEADERS: Array<[string, string]> = [
  ['X-Content-Type-Options', 'nosniff'],
  ['X-Frame-Options', 'DENY'],
  ['Content-Security-Policy', "frame-ancestors 'none'"],
  ['Strict-Transport-Security', 'max-age=31536000'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
];
// Every /api answer: no sniffing, no framing, HTTPS only, and no full URL leaked as a referrer.
// Outermost, so its headers land after nativeCors has made the response's headers writable.
app.use('/api/*', async (c, next) => {
  await next();
  // The WebSocket handshake's 101 (and a Durable Object's refusal of one) has immutable headers.
  if (c.req.header('upgrade')?.toLowerCase() === 'websocket' || c.res.status === 101) return;
  // A route's own policy (the media routes' sandbox CSP) is kept.
  for (const [k, v] of SECURITY_HEADERS) if (!c.res.headers.has(k)) c.res.headers.set(k, v);
});
// D39: live answers /api only on its own address (AUTH_URL). The workers.dev and preview addresses skip the zone's
// rules, so they get a 404; index.html still forwards their pages. Staging and local runs (other ENVIRONMENTs) are untouched.
// So is a local host: wrangler.jsonc says production, and `wrangler dev` without --var ENVIRONMENT keeps it. A deployed
// Worker is never reached on these names.
const isLocalHost = (h: string) => h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.localhost');
app.use('/api/*', async (c, next) => {
  const url = new URL(c.req.url);
  if (c.env.ENVIRONMENT === 'production' && c.env.AUTH_URL && !isLocalHost(url.hostname) && url.host !== new URL(c.env.AUTH_URL).host) {
    return c.json({ error: 'not_found' }, 404);
  }
  return next();
});
app.use('/api/*', nativeCors, originCheck);

// A deploy check: D1 must answer, and the live commit and newest applied migration are named.
app.get('/api/health', async (c) => {
  try {
    await c.env.DB.prepare('SELECT 1').first();
  } catch (e) {
    console.error('health: D1 unreachable', e);
    return c.json({ ok: false }, 503);
  }
  // wrangler's own migrations table; absent where migrations were applied another way (tests).
  const migration = await c.env.DB.prepare('SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1')
    .first<string>('name')
    .catch(() => null);
  return c.json({ ok: true, version: pkg.version, commit: c.env.GIT_SHA ?? null, migration });
});
app.route('/api/gyms', gymRoutes);
app.route('/api/gyms', leagueRoutes);
app.route('/api/gyms', gymPageRoutes);
app.route('/api/gyms', sprayGymRoutes);
app.route('/api/gyms', sprayLeaderboardRoutes);
app.route('/api/me/imports', importRoutes);
app.route('/api/me/inbox', inboxRoutes);
app.route('/api/me/export', exportRoutes);
app.route('/api/me/lists', myListRoutes);
app.route('/api/me/sessions', sessionsRoutes);
app.route('/api/me/progress', progressRoutes);
app.route('/api/me/weeks', weeksRoutes);
app.route('/api/me/goal', goalRoutes);
app.route('/api/me/sent', sentRoutes);
app.route('/api/me/following', followingRoutes);
app.route('/api/me/session-privacy', sessionPrivacyListRoutes);
app.route('/api/follows', followRoutes);
app.route('/api/feed/reactions', feedReactionRoutes);
app.route('/api/feed', feedRoutes);
app.route('/api/sessions', sessionPrivacyRoutes);
app.route('/api/sessions', sessionDetailRoutes);
app.route('/api/climbers', climberRoutes);
app.route('/api/comments', commentRoutes);
app.route('/api/lists', listRoutes);
app.route('/api/me', privacyRoutes);
app.route('/api/me', firstRunRoutes);
app.route('/api/me', meRoutes);
app.route('/api/me', streakRoutes);
app.route('/api/me', dnaRoutes);
app.route('/api/me', tagsRoutes);
app.route('/api/me', ascentRoutes);
app.route('/api/me', meProjectRoutes);
app.route('/api/log', logRoutes);
app.route('/api/checkin', checkinRoutes);
app.route('/api/fa-name', faRoutes);
app.route('/api/recap', recapRoutes);
app.route('/api/crews', crewRoutes);
app.route('/api/reactions', reactionRoutes);
app.route('/api/blocks', blockRoutes);
app.route('/api/push', pushRoutes);
app.route('/api/reports', reportRoutes);
app.route('/api/missing-climbs', missingClimbRoutes);
app.route('/api/client-error', clientErrorRoutes);
app.route('/api/admin/reports', adminReportRoutes);
app.route('/api/admin/sync', adminSyncRoutes);
app.route('/api/replay', replayRoutes);
app.route('/api/climbs', climbPageRoutes);
app.route('/api/climbs', scoutRoutes);
app.route('/api/climbs', tagRoutes);
app.route('/api/climbs', ratingRoutes);
app.route('/api/climbs', climbCommentRoutes);
app.route('/api/climb-comments', climbCommentDeleteRoutes);
app.route('/api/climbs', climbProjectRoutes);
app.route('/api/setter', setterRoutes);
app.route('/api/beta', betaRoutes);
app.route('/api/spray', sprayRoutes);
app.route('/api/spray', sprayHoldRoutes);
app.route('/api/spray', sprayProblemRoutes);
app.route('/api/spray', sprayBrowseRoutes);
app.route('/api/spray', spraySocialRoutes);
app.route('/api/spray', sprayResetRoutes);
app.route('/api/spray', sprayListRoutes);

// Before the Better Auth catch-all, so these are ours.
app.get('/api/auth/providers', (c) => c.json(enabled(c.env)));
app.post('/api/auth/preview', previewLogin);
app.post('/api/auth/dev', devSignIn);
app.post('/api/auth/apple/code', appleCode);
app.on(['GET', 'POST'], '/api/auth/*', (c) =>
  isServedAuthRoute(c.req.method, c.req.path) ? authHandler(c) : c.json({ error: 'not_found' }, 404),
);

// Unknown paths and uncaught throws answer JSON like every other refusal, never the cause.
app.notFound((c) => c.json({ error: 'not_found' }, 404));
app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  // The pattern of the route that threw, not the path: no climber or session ids, no query, no headers.
  console.error(`unhandled error on ${c.req.method} ${routePath(c)}`, err);
  return c.json({ error: 'server_error' }, 500);
});

// Every 10 minutes: roll each gym's league week (idempotent; signed-in league reads also roll it lazily), lock scouted climbs
// that timed out, then purge accounts deleted more than 30 days ago.
// A second trigger (SYNC_CRON) reads Plastic for set changes, apart from the rest so neither can hold the other up.
// Pushes are swept last, so a slow sweep can't hold up automated reports or the export prune. They had a trigger of
// their own for a day: the account's plan has no room for a third, so live never registered it and sent no pushes.
const scheduled: ExportedHandlerScheduledHandler<Env> = async (controller, env) => {
  if (controller.cron === SYNC_CRON) {
    try {
      await syncTurn(env, controller.scheduledTime);
    } catch (err) {
      console.error('plastic sync turn failed', err); // the gym's next turn retries
    }
    return;
  }
  const { results } = await env.DB.prepare('SELECT id, slug FROM gyms').all<{ id: string; slug: string }>();
  for (const g of results) {
    if (!gameOn(env, g.slug)) continue; // no bounties or league weeks where the game is off
    const room = env.GYM_ROOM.get(env.GYM_ROOM.idFromName(g.slug));
    try {
      // One try, bounties first: a failed hold settle keeps the league week open (the payout lands before
      // the close), and both retry next tick.
      await ensureBounties(env.DB, g.id, controller.scheduledTime, {
        layers: async () => (await room.getState(g.slug)).layers,
        holdPay: (w, e, holds) => room.holdBountiesAt(w, e, holds, g.slug),
      });
      await ensureWeek(env.DB, g.id, controller.scheduledTime, (w, e) => room.podiumAt(w, e, g.slug), (e) => room.heldAt(e, g.slug));
    } catch (err) {
      console.error(`league close failed for gym ${g.id}`, err); // the week stays open; the next tick retries
    }
  }
  try {
    await runCharacters(env, controller.scheduledTime);
  } catch (err) {
    console.error('game characters failed', err); // the next tick retries
  }
  try {
    await lockDueScouts(env.DB, controller.scheduledTime);
  } catch (err) {
    console.error('scout timeout lock failed', err); // the next tick retries
  }
  try {
    await purgeDeleted(env, controller.scheduledTime);
  } catch (err) {
    console.error('account purge failed', err); // the next tick retries
  }
  try {
    await sweepBeta(env, controller.scheduledTime);
  } catch (err) {
    console.error('beta clip sweep failed', err); // the next tick retries
  }
  try {
    await makeDueRuns(env, controller.scheduledTime);
  } catch (err) {
    console.error('automated reports failed', err); // the next tick retries
  }
  try {
    await pruneExportRequests(env.DB, controller.scheduledTime);
  } catch (err) {
    console.error('export request prune failed', err); // the next tick retries
  }
  try {
    await pushSweep(env, controller.scheduledTime);
  } catch (err) {
    console.error('push sweep failed', err);
  }
};

export default { fetch: app.fetch, scheduled };
