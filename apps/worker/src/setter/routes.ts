// The setter app's API, mounted at /api/setter (spec 2026-12-06-setter-round1-design.md).
import { Hono } from 'hono';
import type { Env } from '../index';
import { climbRoutes } from './climbs';
import { colorRoutes } from './colors';
import { gymRoutes } from './gym';
import { setRoutes } from './sets';
import { staffRoutes } from './staff';
import { wallRoutes } from './wall';

export const setterRoutes = new Hono<{ Bindings: Env }>();

setterRoutes.route('/', staffRoutes);
setterRoutes.route('/', gymRoutes);
setterRoutes.route('/', colorRoutes);
setterRoutes.route('/', wallRoutes);
setterRoutes.route('/', climbRoutes);
setterRoutes.route('/', setRoutes);
