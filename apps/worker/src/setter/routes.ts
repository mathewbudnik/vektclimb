// The setter app's API, mounted at /api/setter (spec 2026-12-06-setter-round1-design.md).
import { Hono } from 'hono';
import type { Env } from '../index';
import { assignmentRoutes } from './assignment';
import { claimRoutes } from './claims';
import { climbRoutes } from './climbs';
import { colorRoutes } from './colors';
import { dayRoutes } from './day';
import { dueRoutes } from './due';
import { gymRoutes } from './gym';
import { reportRoutes } from './reports';
import { setRoutes } from './sets';
import { staffRoutes } from './staff';
import { stripRoutes } from './strip';
import { targetRoutes } from './targets';
import { taskRoutes } from './tasks';
import { wallRoutes } from './wall';
import { ropeRoutes } from './ropes';
import { noticeRoutes } from './notices';

export const setterRoutes = new Hono<{ Bindings: Env }>();

setterRoutes.route('/', staffRoutes);
setterRoutes.route('/', gymRoutes);
setterRoutes.route('/', colorRoutes);
setterRoutes.route('/', wallRoutes);
setterRoutes.route('/', climbRoutes);
setterRoutes.route('/', setRoutes);
setterRoutes.route('/', stripRoutes);
setterRoutes.route('/', assignmentRoutes);
setterRoutes.route('/', dueRoutes);
setterRoutes.route('/', dayRoutes);
setterRoutes.route('/', claimRoutes);
setterRoutes.route('/', targetRoutes);
setterRoutes.route('/', taskRoutes);
setterRoutes.route('/', reportRoutes);
setterRoutes.route('/', ropeRoutes);
setterRoutes.route('/', noticeRoutes);
