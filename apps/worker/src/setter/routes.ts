// The setter app's API, mounted at /api/setter (spec 2026-12-06-setter-round1-design.md).
import { Hono } from 'hono';
import type { Env } from '../index';
import { staffRoutes } from './staff';

export const setterRoutes = new Hono<{ Bindings: Env }>();

setterRoutes.route('/', staffRoutes);
