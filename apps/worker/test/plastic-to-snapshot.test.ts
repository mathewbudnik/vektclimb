import { describe, expect, it } from 'vitest';
import { gymInfo } from '@vekt/shared';
import { toSnapshot, type PlasticGymData } from '../src/plastic/toSnapshot';

const at = { posX: 0, posY: 0, scaleX: 1, scaleY: 1, rotate: 0 };
const outline = '250,150 350,150 350,200 250,200 250,150';
const placement = (wall_id: string) => ({ wall_id, ...at });
const wall = (id: string, name: string, over: Partial<PlasticGymData['wallsForGym'][number]> = {}): PlasticGymData['wallsForGym'][number] => ({
  id,
  name,
  climb_type_id: '1',
  wall_set_id: `set-${id}`,
  current_set_date: '2026-11-01T00:00:00.000Z',
  wall_map: { canvas_points: outline },
  ...over,
});
const climb = (id: string, wall_id: string, over: Partial<PlasticGymData['wallsets'][string]['climbs'][number]> = {}) => ({
  id,
  grade_id: 'g4',
  circuit_id: 'c1',
  location: '300,175',
  date_set: '2026-11-02T00:00:00.000Z',
  tag_ids: ['9'],
  wall_id,
  stripped: false,
  ...over,
});

const data = (over: Partial<PlasticGymData> = {}): PlasticGymData => ({
  gymMap: { layers: [{ walls: [placement('1'), placement('2'), placement('3')] }] },
  wallsForGym: [wall('1', 'Wall A'), wall('2', 'Unmapped', { wall_map: null }), wall('3', 'No slot'), wall('4', 'Rope', { climb_type_id: '2' })],
  wallsets: { 'set-1': { climbs: [climb('c-1', '1')] }, 'set-3': { climbs: [climb('c-3', '3')] } },
  circuits: [{ id: 'c1', color: '#112233', color_secondary: null }],
  grades: [{ id: 'g4', name: 'V4' }],
  tags: [],
  ...over,
});

describe('toSnapshot', () => {
  it('excluded and unmapped walls are skipped', () => {
    const input = data({ gymMap: { layers: [{ walls: [placement('1'), placement('2')] }] } }); // wall 3 has no placement
    const snap = toSnapshot(input, 'memorial', '2026-11-27T00:00:00.000Z');
    expect(snap.walls.map((w) => w.name)).toEqual(['Wall A']); // no wall_map, no placement, and the rope wall are out
    const excluded = gymInfo('memorial').excludeWallIds[0];
    expect(excluded).toBeTruthy();
    const withExcluded = data({ wallsForGym: [wall('1', 'Wall A'), wall(excluded!, 'kaya grade list')], gymMap: { layers: [{ walls: [placement('1'), placement(excluded!)] }] } });
    expect(toSnapshot(withExcluded, 'memorial', 'x').walls.map((w) => w.name)).toEqual(['Wall A']);
  });

  it('trims wall names, on the wall and on its climbs', () => {
    const input = data({ wallsForGym: [wall('1', 'Entryway ')], gymMap: { layers: [{ walls: [placement('1')] }] } });
    const snap = toSnapshot(input, 'memorial', 'x');
    expect(snap.walls.map((w) => w.name)).toEqual(['Entryway']);
    expect(snap.climbs.map((c) => c.wallName)).toEqual(['Entryway']);
  });

  it('stripped climbs are dropped', () => {
    const input = data({ wallsets: { 'set-1': { climbs: [climb('keep', '1'), climb('gone', '1', { stripped: true })] } } });
    expect(toSnapshot(input, 'memorial', 'x').climbs.map((c) => c.sourceId)).toEqual(['keep']);
  });

  it('grade names map to V labels', () => {
    const input = data({
      grades: [{ id: 'g4', name: 'V4' }, { id: 'gx', name: 'Intro' }],
      wallsets: { 'set-1': { climbs: [climb('a', '1'), climb('b', '1', { grade_id: 'gx' }), climb('c', '1', { grade_id: 'nope' })] } },
    });
    expect(toSnapshot(input, 'memorial', 'x').climbs.map((c) => c.grade)).toEqual(['V4', 'V?', 'V?']);
  });

  it('hold colours come from circuits', () => {
    const input = data({
      circuits: [{ id: 'c1', color: '#112233', color_secondary: '#445566' }, { id: 'c2', color: '#aabbcc', color_secondary: null }],
      wallsets: { 'set-1': { climbs: [climb('a', '1'), climb('b', '1', { circuit_id: 'c2' })] } },
    });
    const [a, b] = toSnapshot(input, 'memorial', 'x').climbs;
    expect([a!.holdColor, a!.holdColor2]).toEqual(['#112233', '#445566']);
    expect([b!.holdColor, b!.holdColor2]).toEqual(['#aabbcc', null]);
  });

  it('maps the rest of the Snapshot shape', () => {
    const snap = toSnapshot(data(), 'memorial', '2026-11-27T00:00:00.000Z');
    expect(snap.gym).toMatchObject({ slug: 'memorial', sourceSlug: 'momentummemorialcity', frame: [1000, 600] });
    const [w] = snap.walls;
    expect(w).toMatchObject({ sourceId: '1', setDate: '2026-11-01T00:00:00.000Z' });
    expect(w!.polyline[0]).toEqual([251, 151]); // centre of the frame lands at posX+251, posY+151
    expect(w!.labelAt).toEqual([291, 171]);
    expect(snap.climbs[0]).toMatchObject({ pin: [301, 176], consensus: null, ascentCount: null, wallSetId: 'set-1', tagIds: ['9'], stripped: false, setDate: '2026-11-02T00:00:00.000Z' });
  });
});
