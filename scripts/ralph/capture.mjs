#!/usr/bin/env node
// Ralph's stills. Starts this worktree's Vite on a port of its own, opens each shot at phone size (390x844 at 2x) and
// desktop size (1280x800) with mock API data, saves JPEGs, reports console errors and every /api call nothing
// answered, then stops Vite. No worker and no database: every /api call is answered here or by the shot's own routes.
//
//   node scripts/ralph/capture.mjs <shots module> [shot names...]
//
// The shots module (for example docs/ralph/capture/R03.mjs) exports:
//   export const id = 'R03';                       // stills go to docs/ralph/shots/R03/<name>-<390|1280>.jpg
//   export const shots = [{
//     name: 'feed',                                 // file name
//     url: '/feed',                                 // path to open
//     signedIn: true,                               // default true; false answers /api/me with 401
//     mapFirst: true,                               // default true: the ?mapfirst=1 switch is on
//     gameOff: false,                               // true serves Silver Street with the territory game off
//     viewports: ['phone', 'desktop'],              // default both
//     routes: async (page, { json, ME }) => {},     // extra page.route() mocks; registered last, so they win
//     waitFor: '[data-feed]',                       // optional selector to wait for before the still
//     act: async (page) => {},                      // optional clicks before the still
//   }];
//
// Env: RALPH_PORT (default 5401). RALPH_SERVER=external uses a Vite already listening on RALPH_PORT and leaves it up.
// Exit code 1 if a shot failed to open; console errors and unanswered calls are printed, not fatal.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright');
const PORT = Number(process.env.RALPH_PORT ?? 5401);
const BASE = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const [modArg, ...only] = process.argv.slice(2);
if (!modArg) {
  console.error('usage: node scripts/ralph/capture.mjs <shots module> [shot names...]');
  process.exit(2);
}
const mod = await import(pathToFileURL(path.resolve(modArg)).href);
const id = mod.id ?? path.basename(modArg, path.extname(modArg));
const shots = (mod.shots ?? []).filter((s) => !only.length || only.includes(s.name));
const OUT = path.join(ROOT, 'docs/ralph/shots', id);
fs.mkdirSync(OUT, { recursive: true });

const SST = fs.readFileSync(path.join(ROOT, 'apps/web/e2e/fixtures/sst-gym.json'), 'utf8');
const MEMORIAL = fs.readFileSync(path.join(ROOT, 'apps/web/e2e/fixtures/memorial-gym.json'), 'utf8');
/** The signed-in climber the e2e suite uses (apps/web/e2e/profile.fixture.ts). */
const ME = { id: 'me', displayName: 'Mat', birthYear: 1990, profileComplete: true, termsAccepted: true, tier: { tier: 'CORE', provisional: false }, kaya: { linked: false }, crewId: null, grade: { consistent: null, hardest: null } };
const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

// --- Vite -------------------------------------------------------------------------------------------------------
let vite = null;
async function up() {
  try {
    const r = await fetch(BASE);
    return r.ok;
  } catch {
    return false;
  }
}
if (process.env.RALPH_SERVER !== 'external') {
  if (await up()) {
    console.error(`Port ${PORT} already answers. Another capture may be running (lsof -nP -iTCP:${PORT}). Stop it, or set RALPH_SERVER=external to use it.`);
    process.exit(2);
  }
  // API_PROXY points at a closed port, so a call the page makes outside Playwright's routes can never reach a real server.
  vite = spawn(path.join(ROOT, 'node_modules/.bin/vite'), ['--port', String(PORT), '--strictPort'], {
    cwd: path.join(ROOT, 'apps/web'),
    env: { ...process.env, API_PROXY: 'http://127.0.0.1:9', BROWSER: 'none' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  vite.stdout.on('data', (d) => (log += d));
  vite.stderr.on('data', (d) => (log += d));
  const stop = () => vite && !vite.killed && vite.kill('SIGTERM');
  process.on('exit', stop);
  process.on('SIGINT', () => process.exit(130));
  process.on('SIGTERM', () => process.exit(143));
  const t0 = Date.now();
  while (!(await up())) {
    if (vite.exitCode !== null) {
      console.error(`Vite exited:\n${log}`);
      process.exit(2);
    }
    if (Date.now() - t0 > 90_000) {
      console.error(`Vite did not answer on ${PORT} in 90 s:\n${log}`);
      process.exit(2);
    }
    await sleep(400);
  }
} else if (!(await up())) {
  console.error(`RALPH_SERVER=external but nothing answers on ${PORT}.`);
  process.exit(2);
}

// --- Shots ------------------------------------------------------------------------------------------------------
const VIEWPORTS = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2 },
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1 },
};
const errors = [];
const unanswered = new Set();
const written = [];
let failed = 0;
const browser = await chromium.launch();
try {
  for (const shot of shots) {
    for (const vpName of shot.viewports ?? ['phone', 'desktop']) {
      const vp = VIEWPORTS[vpName];
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      const tag = `${shot.name}@${vp.width}`;
      page.on('console', (m) => {
        if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${tag}: ${m.text()}`);
      });
      page.on('pageerror', (e) => errors.push(`${tag}: pageerror ${e.message}`));
      await page.addInitScript(
        ({ mapFirst }) => {
          localStorage.setItem('vekt.gym', 'sst');
          localStorage.setItem('vekt.pushAsk', JSON.stringify({ notNow: 0, lastAt: 0, done: true }));
          if (mapFirst) localStorage.setItem('vekt.mapfirst', '1');
          else localStorage.removeItem('vekt.mapfirst');
        },
        { mapFirst: shot.mapFirst !== false },
      );
      // Routes run newest first: the catch-all goes in first so every mock below, and the shot's own, win over it.
      await page.route('**/api/**', (r) => {
        unanswered.add(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
        return json(r, { error: 'not_mocked' }, 404);
      });
      const gameOff = (body) => {
        const g = JSON.parse(body);
        return { ...g, gym: { ...g.gym, game: false } };
      };
      await page.route('**/api/gyms/sst', (r) => json(r, shot.gameOff ? gameOff(SST) : SST));
      await page.route('**/api/gyms/memorial', (r) => json(r, MEMORIAL));
      await page.route('**/api/gyms/*/state', (r) => json(r, { layers: [], asOf: Date.now() }));
      await page.route('**/api/gyms/*/crews', (r) => json(r, { crews: [] }));
      await page.route(/\/api\/me(\?.*)?$/, (r) => (shot.signedIn === false ? json(r, { error: 'unauthorized' }, 401) : json(r, ME)));
      await page.route('**/api/me/sent*', (r) => json(r, { climbIds: [], flashedIds: [] }));
      await page.route('**/api/me/climbs*', (r) => json(r, { climbs: {} }));
      // The shell asks for these on every signed-in screen (profile prefetch, check-in, setter check); answering them
      // keeps the unanswered list down to the calls a shot really missed.
      await page.route('**/api/me/profile', (r) =>
        shot.signedIn === false
          ? json(r, { error: 'unauthorized' }, 401)
          : json(r, { level: 1, xp: 0, xpToNext: 100, wallMap: false, styles: { SLAB: 0, CRIMP: 0, OVERHANG: 0, COMPRESSION: 0, DYNAMIC: 0 }, titles: [], banners: [], faNames: [], faRights: [], history: [] }),
      );
      await page.route('**/api/checkin*', (r) => json(r, { state: 'not_at_gym', day: new Date().toISOString().slice(0, 10) }));
      await page.route('**/api/setter/me', (r) => json(r, { email: 'climber@example.com', gyms: [] }));
      await page.routeWebSocket('**/api/gyms/*/live', (ws) => ws.close());
      if (shot.routes) await shot.routes(page, { json, ME });
      try {
        await page.goto(`${BASE}${shot.url}`, { waitUntil: 'load' });
        if (shot.waitFor) await page.waitForSelector(shot.waitFor, { timeout: 10_000 });
        await sleep(1200);
        if (shot.act) await shot.act(page);
        await sleep(600);
        const file = path.join(OUT, `${shot.name}-${vp.width}.jpg`);
        await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
        written.push(path.relative(ROOT, file));
      } catch (e) {
        failed++;
        errors.push(`${tag}: FAILED ${e.message.split('\n')[0]}`);
      }
      await ctx.close();
    }
  }
} finally {
  await browser.close();
  if (vite) vite.kill('SIGTERM');
}

console.log(`\nStills (${written.length}):\n${written.map((f) => `  ${f}`).join('\n') || '  none'}`);
console.log(`\nConsole errors (${errors.length}):\n${errors.map((e) => `  ${e}`).join('\n') || '  none'}`);
console.log(`\nAPI calls nothing answered (${unanswered.size}), each got a 404:\n${[...unanswered].map((u) => `  ${u}`).join('\n') || '  none'}`);
process.exit(failed ? 1 : 0);
