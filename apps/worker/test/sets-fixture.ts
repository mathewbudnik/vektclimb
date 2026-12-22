// Shared seed for the set-lifecycle tests: SST, two walls, a KV stub and a GymRoom spy.
import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_CONFIG } from '@vekt/engine';
import type { SetEvent } from '@vekt/shared';
import type { Env } from '../src/index';
import { d1, migratedDb } from './d1';

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const NOW = Date.UTC(2026, 10, 18, 18, 0, 0);

export type R2Stored = { bytes: Uint8Array; contentType: string | undefined };
/** `kv` holds the string values (as before); values put as bytes live in `bytes`, so existing tests keep their string typing. */
export type Fixture = {
  db: DatabaseSync; env: Env; events: SetEvent[]; kv: Map<string, string>; bytes: Map<string, Uint8Array>; r2: Map<string, R2Stored>;
};

type StubRange = { offset?: number; length?: number; suffix?: number };

/** An in-memory stand-in for the beta R2 bucket: put reads a stream to bytes, get honours a range. */
function r2Stub(r2: Map<string, R2Stored>) {
  const meta = (key: string, o: R2Stored) => ({ key, size: o.bytes.length, httpMetadata: { contentType: o.contentType } });
  return {
    put: async (key: string, body: ReadableStream | ArrayBuffer | Uint8Array, opts?: { httpMetadata?: { contentType?: string } }) => {
      const bytes = body instanceof ReadableStream ? new Uint8Array(await new Response(body).arrayBuffer()) : new Uint8Array(body);
      const o = { bytes, contentType: opts?.httpMetadata?.contentType };
      r2.set(key, o);
      return meta(key, o);
    },
    get: async (key: string, opts?: { range?: StubRange }) => {
      const o = r2.get(key);
      if (!o) return null;
      const size = o.bytes.length;
      const r = opts?.range;
      const start = r?.suffix != null ? Math.max(0, size - r.suffix) : (r?.offset ?? 0);
      const end = r?.suffix != null ? size : r?.length != null ? Math.min(size, start + r.length) : size;
      const slice = o.bytes.slice(start, end);
      return { ...meta(key, o), body: new Blob([slice]).stream(), range: r ? { offset: start, length: end - start } : undefined };
    },
    head: async (key: string) => {
      const o = r2.get(key);
      return o ? meta(key, o) : null;
    },
    delete: async (keys: string | string[]) => {
      for (const k of Array.isArray(keys) ? keys : [keys]) r2.delete(k);
    },
  };
}

/** `beta: false` leaves the BETA bucket unbound (the feature reports enabled: false). */
export function fixture(opts: { beta?: boolean } = {}): Fixture {
  const db = migratedDb();
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
    ('sst', 'sst', 'SST', 'America/Chicago', 29.77, -95.37, '{}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
  db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values
    ('w1', 'sst', 'The Arch', '[]', '{}', 0), ('w2', 'sst', 'Cave', '[]', '{}', 1)`);
  const events: SetEvent[] = [];
  const kv = new Map<string, string>();
  const bytes = new Map<string, Uint8Array>();
  const r2 = new Map<string, R2Stored>();
  const room = {
    getState: async () => ({ layers: [] }),
    onSetEvent: async (e: SetEvent) => void events.push(e),
    rebuild: async () => [],
  };
  const env = {
    DB: d1(db),
    BLOBS: {
      put: async (k: string, v: string | ArrayBuffer | Uint8Array) => {
        kv.delete(k);
        bytes.delete(k);
        if (typeof v === 'string') kv.set(k, v);
        else bytes.set(k, new Uint8Array(v instanceof Uint8Array ? v : new Uint8Array(v)).slice());
      },
      get: async (k: string, type?: 'text' | 'arrayBuffer') => {
        const b = bytes.get(k);
        if (type === 'arrayBuffer') return b ? b.slice().buffer : kv.has(k) ? new TextEncoder().encode(kv.get(k)).buffer : null;
        if (b) return new TextDecoder().decode(b);
        return kv.get(k) ?? null;
      },
      delete: async (k: string) => {
        kv.delete(k);
        bytes.delete(k);
      },
    },
    GYM_ROOM: { idFromName: (n: string) => n, get: () => room },
    ENVIRONMENT: 'preview',
    KAYA_IMPORT_ENABLED: 'false',
    BETTER_AUTH_SECRET: 's'.repeat(64),
    PREVIEW_LOGIN_KEY: 'a'.repeat(32),
    ...(opts.beta === false ? {} : { BETA: r2Stub(r2) }),
  } as unknown as Env;
  return { db, env, events, kv, bytes, r2 };
}

export const addPlayer = (db: DatabaseSync, id: string, name = id) =>
  db.exec(`insert into players (id, display_name, birth_year) values ('${id}', '${name}', 1990)`);

/** A second seeded gym for multi-gym tests: `memorial`, wall `memorial-w1` (Memorial Wall), same config as SST. */
/** A week-old account with a location-verified send: its reports count toward the automatic hold (routes/reports.ts). */
export function trustReporter(db: DatabaseSync, id: string) {
  db.prepare('update players set created_at = 0 where id = ?').run(id);
  // on a climb of an old set of its own, so no test's live climbs gain an ascent
  db.exec(`insert or ignore into sets (id, wall_id, status, started_at, ended_at) values ('s-trust', 'w1', 'archived', 0, 1)`);
  db.exec(`insert or ignore into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, is_feature)
    values ('c-trust', 's-trust', 0, 0, 0, 'V1', 1, '#000', 0)`);
  db.prepare(
    `insert or ignore into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
     values (?, ?, ?, 'c-trust', 's-trust', 'w1', 'sst', 'vekt', 'CORE', 0, 0, 'verified', 1)`,
  ).run(`trust-${id}`, `trust-${id}`, id);
}

export function addMemorial(db: DatabaseSync) {
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
    ('memorial', 'memorial', 'Memorial City', 'America/Chicago', 29.78, -95.55, '{}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
  db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values
    ('memorial-w1', 'memorial', 'Memorial Wall', '[]', '{}', 0)`);
}
