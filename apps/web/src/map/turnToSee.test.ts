import { pieceName, type GymPayload } from '@vekt/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SNAP, openingAngle } from './camera';
import { climbsByWall } from './model';
import { turnToSee } from './turnToSee';

const payload = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
const byWall = climbsByWall(payload.climbs);
const idOf = (name: string) => payload.walls.find((w) => pieceName('sst', w.name) === name)!.id;
const open = (name: string, from: number, include?: () => boolean) => turnToSee(payload.walls, byWall, idOf(name), from, include);
/** The turn a tall phone opens Silver Street at (GymMap's `home`). */
const PHONE = openingAngle('sst') + 3 * SNAP;

describe('turnToSee', () => {
  it('Comp Wall 15, edge-on as a phone opens the gym, turns a little and shows its climbs', () => {
    const t = open('Comp Wall 15', PHONE);
    expect(t.angle).not.toBe(PHONE);
    expect(Math.abs(t.angle - PHONE)).toBeLessThan(Math.PI / 12);
    expect(t.seen).toBeGreaterThanOrEqual(9);
  });

  it('a wall that already faces the climber stays as it is', () => {
    for (const name of ['Comp Wall 13', 'Hummingbird 9', 'Geo 22']) expect(open(name, openingAngle('sst')).angle, name).toBe(openingAngle('sst'));
  });

  it('every wall opens with a good part of its climbs in sight, from any turn of the map', () => {
    for (const w of payload.walls)
      for (let i = 0; i < 8; i++) {
        const t = turnToSee(payload.walls, byWall, w.id, openingAngle('sst') + i * SNAP);
        const all = t.runs.reduce((n, r) => n + r.slots.length, 0);
        expect(t.seen / all, `${w.name} at ${i}`).toBeGreaterThanOrEqual(0.4);
        expect(Math.abs(t.angle - openingAngle('sst') - i * SNAP), `${w.name} at ${i}`).toBeLessThan(Math.PI / 2 + 0.01);
      }
  }, 20_000);

  it('a wall with nothing to show (all filtered out) does not turn the map', () => {
    expect(open('Comp Wall 15', PHONE, () => false).angle).toBe(PHONE);
  });
});
