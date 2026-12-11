// Track A's helpers and its two wall-screen slots.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { AdminWall, GymDrawing, SetterGym, SetterSet, SetterWall } from '@vekt/shared';
import { KEYS } from '../api';
import { moved } from '../apiAdmin';
import { changeOf } from './BulkEditSheet';
import { viewOf } from './GymDrawing';
import { zoneChoices } from './GymSettingsScreen';
import { WallHeaderActions, deleteWords } from './WallHeaderActions';
import { WallSelectionActions } from './WallSelectionActions';
import { wallFacts } from './WallsAdminScreen';

vi.mock('@tanstack/react-router', async (orig) => ({ ...(await orig<object>()), useNavigate: () => () => undefined }));

const wall = { id: 'w', name: 'Zone 21', gymSlug: 'sst' } as SetterWall;
const climb = (id: string, stripped = false) => ({ id, version: 1, stripped }) as SetterSet['climbs'][number];
const set = (status: SetterSet['status'], climbs = [climb('a'), climb('b', true)]): SetterSet => ({ id: 's', name: 'Zone 21 Dec 7', setDate: 0, notes: null, status, climbs });
const noop = () => undefined;

const withGym = (gym: Partial<SetterGym> | null, el: ReactNode) => {
  const qc = new QueryClient();
  if (gym) qc.setQueryData(KEYS.gym('sst'), { slug: 'sst', name: 'SST', role: 'admin', runByVekt: true, staleWeeks: 8, walls: [], colors: [], staff: [], ...gym });
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
};

describe('wall header actions', () => {
  it('shows nothing until the gym is known, or while Plastic runs it', () => {
    expect(withGym(null, <WallHeaderActions slug="sst" role="admin" wall={wall} set={set('current')} refresh={noop} />)).toBe('');
    expect(withGym({ runByVekt: false }, <WallHeaderActions slug="sst" role="admin" wall={wall} set={set('current')} refresh={noop} />)).toBe('');
  });

  it('a setter sees Add one climb and no delete', () => {
    const html = withGym({ role: 'setter' }, <WallHeaderActions slug="sst" role="setter" wall={wall} set={set('current')} refresh={noop} />);
    expect(html).toContain('Add one climb');
    expect(html).not.toContain('Delete');
  });

  it('an admin sees the delete that fits the set', () => {
    expect(withGym({}, <WallHeaderActions slug="sst" role="admin" wall={wall} set={set('current')} refresh={noop} />)).toContain('Delete this set');
    expect(withGym({}, <WallHeaderActions slug="sst" role="admin" wall={wall} set={set('pending')} refresh={noop} />)).toContain('Delete this plan');
    const past = withGym({}, <WallHeaderActions slug="sst" role="admin" wall={wall} set={set('past')} refresh={noop} />);
    expect(past).toContain('Delete this set');
    expect(past).not.toContain('Add one climb');
  });

  it('says what deleting does', () => {
    expect(deleteWords(set('current'), 'Geo 21').body).toContain('1 climb come off the climber map');
    expect(deleteWords(set('pending'), 'Geo 21').body).toContain('can’t be deleted while someone holds a slot');
    expect(deleteWords(set('past'), 'Geo 21').body).toContain('is marked deleted');
  });
});

describe('wall selection actions', () => {
  it('offers Edit for a set that is up or planned, not a past one', () => {
    const el = (s: SetterSet) => <WallSelectionActions slug="sst" role="setter" wall={wall} set={s} selectedIds={['a']} clearSelection={noop} refresh={noop} />;
    expect(withGym({}, el(set('current')))).toContain('Edit picked');
    expect(withGym({}, el(set('past')))).toBe('');
  });
});

describe('bulk edit form', () => {
  const blank = { status: 'keep', color: 'keep', grade: 'keep', setters: null, date: '' };
  it('changes only what was set', () => {
    expect(changeOf(blank)).toBeNull();
    expect(changeOf({ ...blank, status: '5' })).toEqual({ status: 5 });
    expect(changeOf({ ...blank, color: 'none', grade: '0', setters: [], date: '2026-12-07' })).toEqual({ colorId: null, grade: 0, setterIds: [], dateSet: Date.parse('2026-12-07T12:00:00Z') });
  });
});

describe('walls list', () => {
  const w = (o: Partial<AdminWall>): AdminWall => ({ id: 'w', name: 'Zone 21', label: null, shown: 'Geo 21', order: 0, retiredAt: null, everSet: true, climbsUp: 0, setDate: null, pending: false, madeHere: false, editable: false, rotationWeeks: null, stretchSize: 4, ...o });
  it('describes each wall', () => {
    expect(wallFacts(w({}), 'sst')).toBe('Nothing up');
    expect(wallFacts(w({ climbsUp: 1, pending: true, label: 'Big', madeHere: true }), 'sst')).toBe('1 climb up · planned set · climbers see Geo 21 · added in VEKT');
    expect(wallFacts(w({ rotationWeeks: 0 }), 'sst')).toBe('Nothing up · slow wall');
    expect(wallFacts(w({ retiredAt: Date.UTC(2026, 11, 7, 12) }), 'sst')).toMatch(/^Retired /);
  });

  it('moves one wall a place, and not past the ends', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });
});

describe('gym drawing', () => {
  it('shows the drawn part of the frame with a margin', () => {
    const d: GymDrawing = { frame: [1000, 600], walls: [{ id: 'w', shown: 'A', polyline: [[100, 100], [300, 200]], retired: false }], pads: [], floorLines: [] };
    expect(viewOf(d)).toEqual({ x: 80, y: 80, w: 240, h: 140 });
    expect(viewOf({ ...d, walls: [] })).toEqual({ x: 0, y: 0, w: 1000, h: 600 });
  });
});

describe('gym settings', () => {
  it('offers the gym’s own zone even when it isn’t on the list', () => {
    expect(zoneChoices('America/Chicago')[0]).toBe('America/Chicago');
    expect(zoneChoices('Asia/Tokyo')[0]).toBe('Asia/Tokyo');
  });
});
