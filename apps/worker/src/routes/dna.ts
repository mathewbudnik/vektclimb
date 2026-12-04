// GET /api/me/dna: the climber's DNA, read fresh from their sends and tags on every call.
import { computeDna, type Dna } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { dnaCap, dnaClimbs } from '../dna';
import type { Env } from '../index';

export const dnaRoutes = new Hono<{ Bindings: Env }>();

dnaRoutes.get('/dna', async (c) => {
  const u = await requirePlayer(c);
  const db = c.env.DB;
  const now = Date.now();
  const [climbs, cap] = await Promise.all([dnaClimbs(db, u.id, now), dnaCap(db, u.id, now)]);
  const dna: Dna = computeDna(climbs, cap);
  c.header('Cache-Control', 'no-store');
  return c.json(dna);
});
