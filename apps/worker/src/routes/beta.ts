// Beta clips. GET /status says whether beta is on, PUT /climbs/:id uploads (or replaces) your clip on a climb, GET /climbs/:id lists a climb's clips,
// GET /counts counts them for a list of climbs, PUT /clips/:id/poster adds a poster, DELETE /clips/:id removes a clip,
// and GET /media/:id/video|poster serves the bytes behind a signed URL, with Range support.
import { BETA_CLIP_TYPES, BETA_KINDS, BETA_MAX_BYTES, BETA_MAX_MS, BETA_MAX_POSTER_BYTES, BETA_MAX_TOTAL_BYTES, betaTypeOf, type BetaClip, type BetaCounts, type BetaKind, type BetaList, type BetaStatus, type BetaUploaded } from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { takeAct } from '../act';
import { refuseIfSuspended, requirePlayer } from '../auth';
import { VISIBLE_CLIPS_SQL, deleteClipObjects, extFor, posterKey, signMedia, verifyMedia, videoKey, type MediaKind } from '../beta';
import type { Env } from '../index';
import { inChunks, namesSeenBy } from '../names';

type C = Context<{ Bindings: Env }>;

export const betaRoutes = new Hono<{ Bindings: Env }>();

const MAX_COUNT_IDS = 100;

/** The bytes of a player's clips on every climb but this one, as SQL. */
const othersBytes = (user: string, climb: string) => `(SELECT coalesce(sum(bytes), 0) FROM beta_clips WHERE user_id = ${user} AND climb_id != ${climb})`;

/** requirePlayer, with this feature's 401 body. */
const signedIn = (c: C) =>
  requirePlayer(c).catch((err: unknown) => {
    if (err instanceof HTTPException && err.status === 401) throw new HTTPException(401, { res: c.json({ error: 'signed_out' }, 401) });
    throw err;
  });

/** The declared body length, or a 411/413 response. */
const bodyLength = (c: C, max: number): number | Response => {
  const header = c.req.header('content-length');
  if (header == null || !/^\d+$/.test(header)) return c.json({ error: 'length_required' }, 411);
  const bytes = Number(header);
  if (bytes === 0) return c.json({ error: 'empty' }, 400);
  if (bytes > max) return c.json({ error: 'too_large' }, 413);
  return bytes;
};

/** Public: whether beta is on here at all (the bucket is bound). */
betaRoutes.get('/status', (c) => {
  c.header('Cache-Control', 'public, max-age=300');
  return c.json({ enabled: Boolean(c.env.BETA) } satisfies BetaStatus);
});

betaRoutes.get('/climbs/:climbId', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const player = await signedIn(c);
  if (!c.env.BETA) return c.json({ enabled: false, clips: [] } satisfies BetaList);
  const db = c.env.DB;
  const now = Date.now();
  const { results } = await db
    .prepare(
      `SELECT b.id, b.user_id, b.kind, b.duration_ms, b.has_poster, b.created_at FROM beta_clips b
       WHERE b.climb_id = ?3 AND ${VISIBLE_CLIPS_SQL}
       ORDER BY (b.user_id = ?1) DESC, b.created_at DESC, b.id`,
    )
    .bind(player.id, now, c.req.param('climbId'))
    .all<{ id: string; user_id: string; kind: BetaKind; duration_ms: number; has_poster: number; created_at: number }>();
  const names = await namesSeenBy(db, player.id, results.map((r) => r.user_id));
  const clips = await Promise.all(
    results.map(async (r): Promise<BetaClip> => ({
      id: r.id,
      userId: r.user_id,
      name: names.get(r.user_id)!,
      own: r.user_id === player.id,
      kind: r.kind,
      durationMs: r.duration_ms,
      createdAt: r.created_at,
      // Your own clip's links keep playing while it is held for review; anyone else's stop.
      videoUrl: `/api/beta/media/${r.id}/video?${await signMedia(c.env, r.id, 'video', now, r.user_id === player.id)}`,
      posterUrl: r.has_poster ? `/api/beta/media/${r.id}/poster?${await signMedia(c.env, r.id, 'poster', now, r.user_id === player.id)}` : null,
    })),
  );
  return c.json({ enabled: true, clips } satisfies BetaList);
});

betaRoutes.get('/counts', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const player = await signedIn(c);
  const ids = [...new Set((c.req.query('climbs') ?? '').split(',').filter((id) => id !== ''))];
  if (ids.length > MAX_COUNT_IDS) return c.json({ error: 'too_many' }, 400);
  if (!c.env.BETA) return c.json({ enabled: false, counts: {} } satisfies BetaCounts);
  const now = Date.now();
  const rows = await inChunks(ids, async (chunk) => {
    const { results } = await c.env.DB
      .prepare(
        `SELECT b.climb_id, count(*) AS n FROM beta_clips b
         WHERE b.climb_id IN (${chunk.map((_, i) => `?${i + 3}`).join(', ')}) AND ${VISIBLE_CLIPS_SQL}
         GROUP BY b.climb_id`,
      )
      .bind(player.id, now, ...chunk)
      .all<{ climb_id: string; n: number }>();
    return results;
  });
  return c.json({ enabled: true, counts: Object.fromEntries(rows.map((r) => [r.climb_id, r.n])) } satisfies BetaCounts);
});

betaRoutes.put('/climbs/:climbId', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const player = await signedIn(c);
  const bucket = c.env.BETA;
  if (!bucket) return c.json({ error: 'disabled' }, 503);
  await refuseIfSuspended(c, player.id);
  const db = c.env.DB;

  const climbId = c.req.param('climbId');
  const climb = await db
    .prepare('SELECT w.gym_id FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id WHERE c.id = ? AND c.removed_at IS NULL')
    .bind(climbId)
    .first<{ gym_id: string }>();
  if (!climb) return c.json({ error: 'climb_not_found' }, 404);
  const type = betaTypeOf(c.req.header('content-type') ?? '');
  if (!type) return c.json({ error: 'unsupported_type' }, 415);
  const bytes = bodyLength(c, BETA_MAX_BYTES);
  if (bytes instanceof Response) return bytes;
  const kind = c.req.query('kind');
  if (!BETA_KINDS.includes(kind as BetaKind)) return c.json({ error: 'invalid', field: 'kind' }, 400);
  const durationMs = Math.min(BETA_MAX_MS, Math.max(0, Math.round(Number(c.req.query('durationMs')) || 0)));
  // A player's clips together stay under BETA_MAX_TOTAL_BYTES (the clip this one replaces doesn't count), and uploads,
  // replacements included, are counted hourly. Both are settled before a byte is stored; the total is checked again at insert.
  const others = await db.prepare(`SELECT ${othersBytes('?1', '?2')} AS n`).bind(player.id, climbId).first<{ n: number }>();
  if ((others?.n ?? 0) + bytes > BETA_MAX_TOTAL_BYTES) return c.json({ error: 'over_quota' }, 413);
  if (!(await takeAct(db, player.id, 'beta_upload', Date.now()))) return c.json({ error: 'rate_limited' }, 429);

  const id = crypto.randomUUID();
  await bucket.put(videoKey(id, BETA_CLIP_TYPES[type]), c.req.raw.body, { httpMetadata: { contentType: type } });
  // The clip this one replaces is read in the same batch as the write, after the body arrived: an upload that overlapped
  // and landed first is the one replaced, so its objects go too.
  let previous: { id: string; content_type: string } | undefined;
  let written;
  try {
    const [before, upsert] = await db.batch([
      db.prepare('SELECT id, content_type FROM beta_clips WHERE user_id = ? AND climb_id = ?').bind(player.id, climbId),
      db
        .prepare(
          `INSERT INTO beta_clips (id, user_id, climb_id, gym_id, kind, duration_ms, bytes, content_type, has_poster, created_at)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?9 WHERE ${othersBytes('?2', '?3')} + ?7 <= ?10
           ON CONFLICT (user_id, climb_id) DO UPDATE SET id = ?1, gym_id = ?4, kind = ?5, duration_ms = ?6, bytes = ?7, content_type = ?8, has_poster = 0, created_at = ?9`,
        )
        .bind(id, player.id, climbId, climb.gym_id, kind, durationMs, bytes, type, Date.now(), BETA_MAX_TOTAL_BYTES),
    ]);
    previous = (before!.results as { id: string; content_type: string }[])[0];
    written = upsert!;
  } catch (err) {
    await deleteClipObjects(c.env, id, BETA_CLIP_TYPES[type]); // no row points at it
    throw err;
  }
  if (written.meta.changes === 0) {
    await deleteClipObjects(c.env, id, BETA_CLIP_TYPES[type]); // uploads in parallel went over the total
    return c.json({ error: 'over_quota' }, 413);
  }
  if (previous) {
    await dropClipReports(db, previous.id); // the old clip is gone, so are the reports and the hold on it
    await deleteClipObjects(c.env, previous.id, extFor(previous.content_type));
  }
  return c.json({ id } satisfies BetaUploaded, 201);
});

betaRoutes.put('/clips/:id/poster', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const player = await signedIn(c);
  const bucket = c.env.BETA;
  if (!bucket) return c.json({ error: 'disabled' }, 503);
  await refuseIfSuspended(c, player.id);
  const db = c.env.DB;
  const id = c.req.param('id');
  const clip = await db.prepare('SELECT id FROM beta_clips WHERE id = ? AND user_id = ?').bind(id, player.id).first();
  if (!clip) return c.json({ error: 'clip_not_found' }, 404);
  if (c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'image/jpeg') return c.json({ error: 'unsupported_type' }, 415);
  const bytes = bodyLength(c, BETA_MAX_POSTER_BYTES);
  if (bytes instanceof Response) return bytes;
  if (!(await takeAct(db, player.id, 'beta_poster', Date.now()))) return c.json({ error: 'rate_limited' }, 429);
  await bucket.put(posterKey(id), c.req.raw.body, { httpMetadata: { contentType: 'image/jpeg' } });
  const set = await db.prepare('UPDATE beta_clips SET has_poster = 1 WHERE id = ? AND user_id = ?').bind(id, player.id).run();
  if (set.meta.changes === 0) {
    await bucket.delete(posterKey(id)); // the clip was replaced or deleted meanwhile
    return c.json({ error: 'clip_not_found' }, 404);
  }
  return c.json({ ok: true });
});

/** Reports and moderation holds on a clip that no longer exists. */
const dropClipReports = (db: D1Database, clipId: string) =>
  db.batch(['reports', 'moderation_holds'].map((t) => db.prepare(`DELETE FROM ${t} WHERE target_type = 'clip' AND target_id = ?`).bind(clipId)));

betaRoutes.delete('/clips/:id', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const player = await signedIn(c);
  if (!c.env.BETA) return c.json({ error: 'disabled' }, 503); // deleting the row without the bucket would orphan its objects
  const db = c.env.DB;
  const id = c.req.param('id');
  const clip = await db
    .prepare('DELETE FROM beta_clips WHERE id = ? AND user_id = ? RETURNING content_type')
    .bind(id, player.id)
    .first<{ content_type: string }>();
  if (!clip) return c.json({ error: 'clip_not_found' }, 404);
  await dropClipReports(db, id);
  await deleteClipObjects(c.env, id, extFor(clip.content_type));
  return c.json({ ok: true });
});

type ByteRange = { start: number; end: number };

/** A single `bytes=` range against `size`: the range, 'unsatisfiable', or null to serve the whole body (absent, malformed or multi-range). */
function parseRange(header: string | undefined, size: number): ByteRange | 'unsatisfiable' | null {
  const m = header?.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (m[1] === '' && m[2] === '')) return null;
  if (m[1] === '') {
    const suffix = Number(m[2]);
    if (suffix === 0 || size === 0) return 'unsatisfiable';
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(m[1]);
  const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || end < start) return 'unsatisfiable';
  return { start, end };
}

const serveMedia = (kind: MediaKind) => async (c: C) => {
  c.header('Cache-Control', 'private, no-store'); // for the JSON errors; the media response sets its own
  const id = c.req.param('id') ?? '';
  const now = Date.now();
  const review = c.req.query('review') === '1';
  if (!(await verifyMedia(c.env, id, kind, c.req.query('exp') ?? null, c.req.query('sig') ?? null, now, review))) {
    return c.json({ error: 'forbidden' }, 403);
  }
  const bucket = c.env.BETA;
  if (!bucket) return c.json({ error: 'not_found' }, 404);
  const clip = await c.env.DB.prepare('SELECT content_type, has_poster FROM beta_clips WHERE id = ?').bind(id).first<{ content_type: string; has_poster: number }>();
  if (!clip || (kind === 'poster' && !clip.has_poster)) return c.json({ error: 'not_found' }, 404);
  // A held clip plays only from a review link (its owner's, or the moderator's).
  if (!review && (await c.env.DB.prepare("SELECT 1 FROM moderation_holds WHERE target_type = 'clip' AND target_id = ? AND resolved_at IS NULL").bind(id).first())) {
    return c.json({ error: 'not_found' }, 404);
  }
  const key = kind === 'video' ? videoKey(id, extFor(clip.content_type)) : posterKey(id);
  const head = await bucket.head(key);
  if (!head) return c.json({ error: 'not_found' }, 404);

  const headers = new Headers({
    'Content-Type': kind === 'video' ? (betaTypeOf(clip.content_type) ?? 'video/mp4') : 'image/jpeg',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': 'sandbox',
    'Cache-Control': 'private, max-age=3600',
    'Accept-Ranges': 'bytes',
  });
  const range = parseRange(c.req.header('range'), head.size);
  if (range === 'unsatisfiable') {
    headers.set('Content-Range', `bytes */${head.size}`);
    return new Response(null, { status: 416, headers });
  }
  const object = await bucket.get(key, range ? { range: { offset: range.start, length: range.end - range.start + 1 } } : undefined);
  if (!object) return c.json({ error: 'not_found' }, 404);
  if (!range) {
    headers.set('Content-Length', String(object.size));
    return new Response(object.body, { status: 200, headers });
  }
  headers.set('Content-Range', `bytes ${range.start}-${range.end}/${object.size}`);
  headers.set('Content-Length', String(range.end - range.start + 1));
  return new Response(object.body, { status: 206, headers });
};

betaRoutes.get('/media/:id/video', serveMedia('video'));
betaRoutes.get('/media/:id/poster', serveMedia('poster'));
