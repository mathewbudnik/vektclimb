// K24: import a past logbook from a CSV. Imported climbs live in `imported_sends`, never in `ascents`:
// only the player's own pyramid and sessions list read them (see routes/progress.ts and routes/sessions.ts).
//   POST /api/me/imports/preview  what a file would do; writes nothing but its hourly count
//   POST /api/me/imports          commit it, all rows or none, in one db.batch
//   GET  /api/me/imports          imports that haven't been removed
//   DELETE /api/me/imports/:id    remove one import's climbs
import {
  DEFAULT_GYM, IMPORT_ERRORS_SHOWN, IMPORT_MAX_BYTES, IMPORTED_MAX, IMPORTS_PER_HOUR, readLogbook, rowKeySource,
  type ImportList, type ImportPreview, type ImportResult, type ImportRow, type RowError,
} from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { takeAct } from '../act';
import { refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { gymNoonMs, localDay } from '../visits';

const FALLBACK_TZ = 'America/Chicago';
const HOUR_MS = 3_600_000;
const PRUNE_AFTER_MS = 30 * 24 * HOUR_MS;
const CHUNK = 500; // rows, as well as the byte budget
const SAMPLE = 5;

type C = Context<{ Bindings: Env }>;

export const importRoutes = new Hono<{ Bindings: Env }>();

// Set before the handlers run, so every response made after it carries it, errors included.
importRoutes.use('*', async (c, next) => {
  c.header('Cache-Control', 'private, no-store');
  await next();
});

const refuse = (c: C, status: 413 | 422 | 429, body: Record<string, unknown>): never => {
  throw new HTTPException(status, { res: c.json(body, status) });
};

/** The raw file as text. 413 over the size cap (whatever Content-Length says), 422 `not_text` for bad UTF-8 or a NUL byte. */
export async function readBody(c: C): Promise<string> {
  if (Number(c.req.header('content-length')) > IMPORT_MAX_BYTES) refuse(c, 413, { error: 'too_large', max: IMPORT_MAX_BYTES });
  // Read as a stream and stop at the cap: a lying or missing Content-Length can't make the worker buffer more.
  const reader = c.req.raw.body?.getReader();
  const bytes = new Uint8Array(IMPORT_MAX_BYTES);
  let total = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    if (total + value.byteLength > IMPORT_MAX_BYTES) {
      await reader.cancel();
      refuse(c, 413, { error: 'too_large', max: IMPORT_MAX_BYTES });
    }
    bytes.set(value, total);
    total += value.byteLength;
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes.subarray(0, total));
    if (!text.includes('\u0000')) return text;
  } catch {
    // falls through to the refusal
  }
  return refuse(c, 422, { error: 'not_text', message: 'This file is not a plain-text CSV' });
}

const sha256Hex = async (text: string) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');

export type KeyedRow = {
  id: string; day: string; at: number; gradeLabel: string; gradeNumeric: number; flash: boolean; stars: number | null; note: string | null; key: string;
};

/** A climb dated today is stored at `now` when gym noon hasn't come yet, so the readers' `at <= now` still finds it. */
const keyed = async (rows: ImportRow[], tz: string, now: number): Promise<KeyedRow[]> =>
  Promise.all(
    rows.map(async (r) => ({
      id: crypto.randomUUID(), day: r.day, at: Math.min(gymNoonMs(r.day, tz), now), gradeLabel: r.gradeLabel, gradeNumeric: r.gradeNumeric,
      flash: r.flash, stars: r.stars, note: r.note, key: await sha256Hex(rowKeySource(r)),
    })),
  );

const KEYS_PER_QUERY = 500;
const JSON_BUDGET = 64 * 1024;

/** How many of these keys the player already has. Each key is counted once, whatever the file repeats; 500 keys (about 34 KB) per query. */
async function alreadyHave(db: D1Database, userId: string, keys: string[]): Promise<number> {
  const unique = [...new Set(keys)];
  let have = 0;
  for (let i = 0; i < unique.length; i += KEYS_PER_QUERY) {
    const { results } = await db
      .prepare('SELECT row_key FROM imported_sends WHERE user_id = ?1 AND row_key IN (SELECT value FROM json_each(?2))')
      .bind(userId, JSON.stringify(unique.slice(i, i + KEYS_PER_QUERY)))
      .all();
    have += results.length;
  }
  return have;
}

const INSERT_CHUNK = `INSERT INTO imported_sends (id, import_id, user_id, day, at, grade_label, grade_numeric, flash, stars, note, row_key, created_at)
  SELECT json_extract(j.value, '$.id'), ?1, ?2, json_extract(j.value, '$.day'), json_extract(j.value, '$.at'), json_extract(j.value, '$.gl'),
         json_extract(j.value, '$.gn'), json_extract(j.value, '$.f'), json_extract(j.value, '$.s'), json_extract(j.value, '$.n'), json_extract(j.value, '$.k'), ?4
  FROM json_each(?3) j
  WHERE EXISTS (SELECT 1 FROM logbook_imports WHERE id = ?1)
  ON CONFLICT (user_id, row_key) DO NOTHING`;

/** The header insert wrote nothing: the hour's imports are used, or the file would pass IMPORTED_MAX. Nothing else was written. */
class ImportRefused extends Error {}

const byteLength = (text: string) => new TextEncoder().encode(text).length;

/**
 * One batch (one D1 transaction): the header row that counts against the hourly limit and the 10,000 cap, the chunk inserts,
 * then the counts. A chunk is as many rows as fit in 64 KB of JSON (and at most `opts.chunk` rows). Rows the player already
 * has are skipped. A batch that adds nothing leaves no header row. Throws `ImportRefused` with nothing written when the header
 * insert was refused. `opts.toAdd` is how many rows are new (default: all of them).
 */
export async function commitRows(
  db: D1Database, userId: string, importId: string, rows: KeyedRow[], now: number, opts: { chunk?: number; toAdd?: number } = {},
): Promise<{ added: number }> {
  const maxRows = opts.chunk ?? CHUNK;
  const limitInsert = db
    .prepare(
      `INSERT INTO logbook_imports (id, user_id, created_at) SELECT ?1, ?2, ?3
       WHERE (SELECT count(*) FROM logbook_imports WHERE user_id = ?2 AND created_at > ?4) < ?5
         AND (SELECT count(*) FROM imported_sends WHERE user_id = ?2) + ?6 <= ?7`,
    )
    .bind(importId, userId, now, now - HOUR_MS, IMPORTS_PER_HOUR, opts.toAdd ?? rows.length, IMPORTED_MAX);
  const chunks: D1PreparedStatement[] = [];
  let part: string[] = [];
  let bytes = 2;
  const flush = () => {
    if (part.length > 0) chunks.push(db.prepare(INSERT_CHUNK).bind(importId, userId, `[${part.join(',')}]`, now));
    part = [];
    bytes = 2;
  };
  for (const r of rows) {
    const item = JSON.stringify({ id: r.id, day: r.day, at: r.at, gl: r.gradeLabel, gn: r.gradeNumeric, f: r.flash ? 1 : 0, s: r.stars, n: r.note, k: r.key });
    const size = byteLength(item) + 1;
    if (part.length > 0 && (part.length >= maxRows || bytes + size > JSON_BUDGET)) flush();
    part.push(item);
    bytes += size;
  }
  flush();
  const counts = db
    .prepare(
      `UPDATE logbook_imports SET rows_added = (SELECT count(*) FROM imported_sends WHERE import_id = ?1),
         rows_skipped = ?2 - (SELECT count(*) FROM imported_sends WHERE import_id = ?1) WHERE id = ?1`,
    )
    .bind(importId, rows.length);
  const noEmpty = db.prepare('DELETE FROM logbook_imports WHERE id = ?1 AND rows_added = 0').bind(importId);
  const [limit, ...rest] = await db.batch([limitInsert, ...chunks, counts, noEmpty]);
  if (limit!.meta.changes === 0) throw new ImportRefused();
  return { added: rest.slice(0, chunks.length).reduce((sum, r) => sum + r.meta.changes, 0) };
}

async function readFile(c: C, db: D1Database, now: number) {
  const text = await readBody(c);
  const home = await db.prepare('SELECT timezone FROM gyms WHERE slug = ?').bind(DEFAULT_GYM).first<{ timezone: string }>();
  const tz = home?.timezone ?? FALLBACK_TZ;
  const result = readLogbook(text, localDay(now, tz));
  if (!result.ok) return refuse(c, 422, { error: result.error, line: result.line, message: result.message });
  return { ...result, tz };
}

importRoutes.post('/preview', async (c) => {
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  const db = c.env.DB;
  if (!(await takeAct(db, player.id, 'import_preview', Date.now()))) return c.json({ error: 'rate_limited' }, 429);
  const { rows, errors, tz } = await readFile(c, db, Date.now());
  const keys = await keyed(rows, tz, Date.now());
  const have = await alreadyHave(db, player.id, keys.map((k) => k.key));
  return c.json({
    toAdd: new Set(keys.map((k) => k.key)).size - have,
    alreadyImported: have,
    errorCount: errors.length,
    errors: errors.slice(0, IMPORT_ERRORS_SHOWN),
    sample: rows.slice(0, SAMPLE).map((r) => ({ day: r.day, grade: r.gradeLabel, flash: r.flash, stars: r.stars, note: r.note })),
  } satisfies ImportPreview);
});

importRoutes.post('/', async (c) => {
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  const db = c.env.DB;
  const now = Date.now();
  const { rows, errors, tz } = await readFile(c, db, now);
  if (errors.length > 0) {
    return c.json({ error: 'invalid_rows', errorCount: errors.length, errors: errors.slice(0, IMPORT_ERRORS_SHOWN) satisfies RowError[] }, 422);
  }
  const keys = await keyed(rows, tz, now);
  const toAdd = new Set(keys.map((k) => k.key)).size - (await alreadyHave(db, player.id, keys.map((k) => k.key)));
  const held = await db.prepare('SELECT count(*) AS n FROM imported_sends WHERE user_id = ?').bind(player.id).first<{ n: number }>();
  if ((held?.n ?? 0) + toAdd > IMPORTED_MAX) return c.json({ error: 'import_limit', max: IMPORTED_MAX }, 422);
  if (toAdd === 0) return c.json({ error: 'nothing_to_add', message: 'Every climb in this file is already imported' }, 422);

  // Removed imports leave a header row so they keep counting toward the hour; after 30 days it can go.
  await db
    .prepare(
      `DELETE FROM logbook_imports WHERE user_id = ?1 AND removed_at IS NOT NULL AND removed_at < ?2
         AND NOT EXISTS (SELECT 1 FROM imported_sends s WHERE s.import_id = logbook_imports.id)`,
    )
    .bind(player.id, now - PRUNE_AFTER_MS)
    .run();

  const id = crypto.randomUUID();
  try {
    const { added } = await commitRows(db, player.id, id, keys, now, { toAdd });
    if (added === 0) return c.json({ error: 'nothing_to_add', message: 'Every climb in this file is already imported' }, 422);
    return c.json({ id, added, skipped: keys.length - added } satisfies ImportResult);
  } catch (e) {
    if (!(e instanceof ImportRefused)) throw e;
    // Another commit got in between the checks and the batch: say which limit it was.
    const now2 = await db.prepare('SELECT count(*) AS n FROM imported_sends WHERE user_id = ?').bind(player.id).first<{ n: number }>();
    if ((now2?.n ?? 0) + toAdd > IMPORTED_MAX) return c.json({ error: 'import_limit', max: IMPORTED_MAX }, 422);
    return c.json({ error: 'rate_limited' }, 429);
  }
});

importRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  const { results } = await c.env.DB
    .prepare('SELECT id, created_at AS at, rows_added AS added FROM logbook_imports WHERE user_id = ? AND removed_at IS NULL ORDER BY created_at DESC, id')
    .bind(player.id)
    .all<{ id: string; at: number; added: number }>();
  return c.json({ imports: results } satisfies ImportList);
});

importRoutes.delete('/:id', async (c) => {
  const player = await requirePlayer(c);
  const id = c.req.param('id');
  const [gone, marked] = await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM imported_sends WHERE import_id = ?1 AND user_id = ?2').bind(id, player.id),
    c.env.DB.prepare('UPDATE logbook_imports SET removed_at = ?3 WHERE id = ?1 AND user_id = ?2 AND removed_at IS NULL').bind(id, player.id, Date.now()),
  ]);
  if (marked!.meta.changes === 0) return c.json({ error: 'not_found' }, 404);
  return c.json({ removed: gone!.meta.changes });
});
