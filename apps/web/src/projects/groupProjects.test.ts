import type { GymSlug, ProjectRow } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { groupProjects, sentTry, shortDate } from './groupProjects';

const row = (climbId: string, gym: GymSlug, wallId: string, wall = wallId): ProjectRow => ({
  climbId,
  gym,
  wallId,
  wall,
  grade: 'V4',
  hold: 'Blue',
  holdColor: '#376BFB',
  setStartedAt: null,
  tries: 0,
  sentOnTry: null,
  sentAt: null,
  createdAt: 0,
});

describe('groupProjects', () => {
  it('groups by gym, then by wall in the order the rows came', () => {
    const rows = [row('a', 'sst', 'comp', 'Comp Wall'), row('b', 'sst', 'pearl', 'Pearl'), row('c', 'sst', 'comp', 'Comp Wall')];
    expect(groupProjects(rows, 'sst')).toEqual([
      {
        gym: 'sst',
        walls: [
          { wallId: 'comp', wall: 'Comp Wall', rows: [rows[0], rows[2]] },
          { wallId: 'pearl', wall: 'Pearl', rows: [rows[1]] },
        ],
      },
    ]);
  });

  it('puts the gym on the map first and keeps the others in order', () => {
    const rows = [row('a', 'memorial', 'm1'), row('b', 'katy', 'k1'), row('c', 'sst', 's1')];
    expect(groupProjects(rows, 'sst').map((g) => g.gym)).toEqual(['sst', 'memorial', 'katy']);
    expect(groupProjects(rows, null).map((g) => g.gym)).toEqual(['memorial', 'katy', 'sst']);
  });

  it('has nothing to group with no projects', () => {
    expect(groupProjects([], 'sst')).toEqual([]);
  });
});

describe('project words', () => {
  it('names the try a project was sent on', () => {
    expect(sentTry(1)).toBe('Flash');
    expect(sentTry(6)).toBe('6th try');
    expect(sentTry(null)).toBeNull();
  });

  it('writes a date as the wall sheet does, in the gyms\' zone', () => {
    expect(shortDate(Date.UTC(2026, 10, 12, 23))).toBe('12 Nov');
    // 8:30 PM on 12 Dec in Houston is already 13 Dec in UTC.
    expect(shortDate(Date.UTC(2026, 11, 13, 2, 30))).toBe('12 Dec');
  });
});
