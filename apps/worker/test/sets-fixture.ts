// Shared seed for the set-lifecycle tests: SST, two walls, a KV stub and a GymRoom spy.
import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_CONFIG } from '@vekt/engine';
import type { SetEvent } from '@vekt/shared';
import type { Env } from '../src/index';
import { d1, migratedDb } from './d1';

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const NOW = Date.UTC(2026, 10, 18, 18, 0, 0);

export type Fixture = { db: DatabaseSync; env: Env; events: SetEvent[]; kv: Map<string, string> };

export function fixture(): Fixture {
  const db = migratedDb();
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
    ('sst', 'sst', 'SST', 'America/Chicago', 29.77, -95.37, '{}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
  db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values
    ('w1', 'sst', 'The Arch', '[]', '{}', 0), ('w2', 'sst', 'Cave', '[]', '{}', 1)`);
  const events: SetEvent[] = [];
  const kv = new Map<string, string>();
  const room = {
    getState: async () => ({ layers: [] }),
    onSetEvent: async (e: SetEvent) => void events.push(e),
    rebuild: async () => [],
  };
  const env = {
    DB: d1(db),
    BLOBS: {
      put: async (k: string, v: string) => void kv.set(k, v),
      get: async (k: string) => kv.get(k) ?? null,
      delete: async (k: string) => void kv.delete(k),
    },
    GYM_ROOM: { idFromName: (n: string) => n, get: () => room },
    ENVIRONMENT: 'preview',
    KAYA_IMPORT_ENABLED: 'false',
    BETTER_AUTH_SECRET: 's'.repeat(64),
    PREVIEW_LOGIN_KEY: 'a'.repeat(32),
  } as unknown as Env;
  return { db, env, events, kv };
}

export const addPlayer = (db: DatabaseSync, id: string, name = id) =>
  db.exec(`insert into players (id, display_name, birth_year) values ('${id}', '${name}', 1990)`);

/** A second seeded gym for multi-gym tests: `memorial`, wall `memorial-w1` (Memorial Wall), same config as SST. */
export function addMemorial(db: DatabaseSync) {
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
    ('memorial', 'memorial', 'Memorial City', 'America/Chicago', 29.78, -95.55, '{}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
  db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values
    ('memorial-w1', 'memorial', 'Memorial Wall', '[]', '{}', 0)`);
}
