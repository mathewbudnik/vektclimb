import { DurableObject } from 'cloudflare:workers';
import { Hono } from 'hono';
import pkg from '../package.json';

export type Env = {
  DB: D1Database;
  BLOBS: KVNamespace;
  GYM_ROOM: DurableObjectNamespace<GymRoom>;
  ENVIRONMENT: string;
  KAYA_IMPORT_ENABLED: string;
};

export class GymRoom extends DurableObject {}

export const app = new Hono<{ Bindings: Env }>();

app.get('/api/health', (c) => c.json({ ok: true, version: pkg.version }));

const scheduled: ExportedHandlerScheduledHandler<Env> = async () => {};

export default { fetch: app.fetch, scheduled };
