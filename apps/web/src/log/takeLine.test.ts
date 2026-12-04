import type { LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import type { Prediction } from '../map/logReaction';
import type { Viewer } from '../map/print';
import { takeLine, takeStatus } from './takeLine';

const solo: Viewer = { userId: 'me', crewUserIds: new Set(['me']), sideId: 'me', crewed: false };
const crewed: Viewer = { userId: 'me', crewUserIds: new Set(['me', 'mate']), sideId: 'crew1', crewed: true };
const names: Record<string, string> = { me: 'Mat', ana: 'Ana', mate: 'Bo', crew1: 'Low Tide', crew2: 'High Tide' };
const sideName = (id: string) => names[id] ?? '';

const layer = (holder: string | null, live: Record<string, number>): LayerStateDTO => ({
  key: 'w:BASE',
  unit: 'w',
  unitKind: 'wall',
  tier: 'BASE',
  holder: holder === null ? null : { userId: holder, displayName: names[holder] ?? holder },
  heldPct: 1,
  contested: false,
  fading: false,
  standings: Object.entries(live).map(([userId, v]) => ({ userId, displayName: names[userId] ?? userId, live: v })),
});
const pred = (over: Partial<Prediction> = {}): Prediction => ({ climbId: 'c', holdColor: '#000', claim: false, flip: false, shareBefore: 0, shareAfter: 0, ...over });
const base = { wallName: 'Cave', batch: 100, perSend: 100, mySide: null as string | null, sideName };

describe('takeStatus', () => {
  const st = (status: string, detail: string) => ({ status, detail });

  it('claim of an open piece: Held, first send here', () => {
    expect(takeStatus({ ...base, prediction: pred({ claim: true, flip: true }), layer: undefined, viewer: solo })).toEqual(st('Held', 'first send here'));
  });

  it('flip from a solo holder: Taken, from the player', () => {
    const l = layer('ana', { ana: 150, me: 100 });
    expect(takeStatus({ ...base, prediction: pred({ flip: true }), layer: l, viewer: solo, mySide: 'me' })).toEqual(st('Taken', 'from Ana'));
  });

  it('flip from a crew member: Taken, from the crew', () => {
    const l = layer('ana', { ana: 150, me: 100 });
    const side = (id: string) => (id === 'ana' ? 'High Tide' : sideName(id));
    expect(takeStatus({ ...base, prediction: pred({ flip: true }), layer: l, viewer: solo, sideName: side })).toEqual(st('Taken', 'from High Tide'));
  });

  it('behind the holder: the gap in sends, one and many, a tie still short by one', () => {
    const l = layer('ana', { ana: 230, me: 100 });
    expect(takeStatus({ ...base, prediction: pred(), layer: l, viewer: solo })).toEqual(st('Behind', '1 send to take it'));
    expect(takeStatus({ ...base, batch: 130, prediction: pred(), layer: l, viewer: solo })).toEqual(st('Behind', '1 send to take it'));
    expect(takeStatus({ ...base, prediction: pred(), layer: layer('ana', { ana: 330, me: 100 }), viewer: solo })).toEqual(st('Behind', '2 sends to take it'));
  });

  it('you hold it, a rival close: how many sends the rival needs, one and many', () => {
    expect(takeStatus({ ...base, prediction: pred(), layer: layer('me', { me: 100, ana: 60 }), viewer: solo })).toEqual(st('Held', 'Ana needs 2 sends'));
    expect(takeStatus({ ...base, batch: 0, prediction: pred(), layer: layer('me', { me: 100, ana: 60 }), viewer: solo })).toEqual(st('Held', 'Ana needs 1 send'));
  });

  it('you hold it: a crewmate is never the rival, the best other side is', () => {
    expect(takeStatus({ ...base, prediction: pred(), layer: layer('me', { me: 100, mate: 90, ana: 60 }), viewer: crewed })).toEqual(st('Held', 'Ana needs 2 sends'));
    expect(takeStatus({ ...base, prediction: pred(), layer: layer('me', { me: 100, mate: 90 }), viewer: crewed })).toBeNull();
  });

  it('held with no rival, or signed out: nothing', () => {
    expect(takeStatus({ ...base, prediction: pred(), layer: layer('me', { me: 100 }), viewer: solo })).toBeNull();
    const out: Viewer = { userId: null, crewUserIds: new Set() };
    expect(takeStatus({ ...base, prediction: pred(), layer: layer('ana', { ana: 5 }), viewer: out })).toBeNull();
  });

  it('a solo viewer never gets an area status', () => {
    const area = { name: 'Hummingbird', holder: 'crew2', counts: { crew2: 3, me: 1 }, walls: 7 };
    expect(takeStatus({ ...base, batch: 0, prediction: pred(), layer: layer('ana', { ana: 500, me: 0 }), viewer: solo, area, mySide: 'me' })).toEqual(st('Behind', '6 sends to take it'));
    expect(takeStatus({ ...base, prediction: pred({ claim: true, flip: true }), layer: undefined, viewer: solo, area, mySide: 'me' })).toEqual(st('Held', 'first send here'));
  });

  describe('crew member', () => {
    const area = { name: 'Hummingbird', holder: 'crew2', counts: { crew2: 3, crew1: 2 }, walls: 7 };

    it('a flip that makes the crew the area holder: Taken, area · crew', () => {
      const one = { ...area, counts: { crew2: 3, crew1: 3 } };
      expect(takeStatus({ ...base, prediction: pred({ flip: true }), layer: layer('ana', { ana: 50, me: 0 }), viewer: crewed, area: one, mySide: 'crew1' })).toEqual(st('Taken', 'Hummingbird · Low Tide'));
    });

    it('a flip that only ties the area keeps the piece status', () => {
      expect(takeStatus({ ...base, prediction: pred({ flip: true }), layer: layer('ana', { ana: 50, me: 0 }), viewer: crewed, area, mySide: 'crew1' })).toEqual(st('Taken', 'from Ana'));
    });

    it('a claim that adds a piece without taking the area keeps the piece status', () => {
      const behind = { ...area, counts: { crew2: 5, crew1: 1 } };
      expect(takeStatus({ ...base, prediction: pred({ claim: true, flip: true }), layer: layer(null, {}), viewer: crewed, area: behind, mySide: 'crew1' })).toEqual(st('Held', 'first send here'));
    });

    it('short: the piece status first, not the area', () => {
      expect(takeStatus({ ...base, prediction: pred(), layer: layer('ana', { ana: 230, me: 0 }), viewer: crewed, area, mySide: 'crew1' })).toEqual(st('Behind', '2 sends to take it'));
    });

    it('a mate holds the piece: Held, count of total in area · crew, one and many', () => {
      const l = layer('mate', { mate: 200, me: 0 });
      expect(takeStatus({ ...base, prediction: pred(), layer: l, viewer: crewed, area, mySide: 'crew1' })).toEqual(st('Held', '2 of 7 in Hummingbird · Low Tide'));
      const one = { ...area, counts: { crew2: 3, crew1: 1 } };
      expect(takeStatus({ ...base, prediction: pred(), layer: l, viewer: crewed, area: one, mySide: 'crew1' })).toEqual(st('Held', '1 of 7 in Hummingbird · Low Tide'));
    });

    it('no area data: no area status', () => {
      expect(takeStatus({ ...base, prediction: pred(), layer: layer('mate', { mate: 200, me: 0 }), viewer: crewed, mySide: 'crew1' })).toBeNull();
    });
  });
});

describe('takeLine', () => {
  it('is the status and detail joined, for the map line', () => {
    expect(takeLine({ ...base, prediction: pred({ flip: true }), layer: layer('ana', { ana: 150, me: 100 }), viewer: solo })).toBe('Taken · from Ana');
    expect(takeLine({ ...base, prediction: pred({ claim: true, flip: true }), layer: undefined, viewer: solo })).toBe('Held · first send here');
    expect(takeLine({ ...base, prediction: pred(), layer: layer('ana', { ana: 330, me: 100 }), viewer: solo })).toBe('Behind · 2 sends to take it');
  });
  it('joins with a middle dot, so status and detail read as two parts', () => {
    expect(takeLine({ ...base, prediction: pred(), layer: layer('me', { me: 100, ana: 60 }), viewer: solo })).toBe('Held · Ana needs 2 sends');
  });
  it('is null when there is no status', () => {
    expect(takeLine({ ...base, prediction: pred(), layer: layer('me', { me: 100 }), viewer: solo })).toBeNull();
  });
});
