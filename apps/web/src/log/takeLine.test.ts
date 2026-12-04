import type { LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import type { Prediction } from '../map/logReaction';
import type { Viewer } from '../map/print';
import { takeLine } from './takeLine';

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

describe('takeLine', () => {
  it('a wall named with a number takes no article: "Zone 5", while "the Cave" keeps it', () => {
    const zone = { ...base, wallName: 'Zone 5' };
    const l = layer('ana', { ana: 230, me: 100 });
    expect(takeLine({ ...zone, prediction: pred({ claim: true, flip: true }), layer: undefined, viewer: solo })).toBe('Zone 5 is yours');
    expect(takeLine({ ...zone, prediction: pred({ flip: true }), layer: layer('ana', { ana: 150, me: 100 }), viewer: solo })).toBe('You took Zone 5 from Ana');
    expect(takeLine({ ...zone, prediction: pred(), layer: l, viewer: solo })).toBe('1 more send takes Zone 5');
    expect(takeLine({ ...zone, prediction: pred(), layer: layer('me', { me: 100, ana: 60 }), viewer: solo })).toBe('You hold Zone 5. Ana needs 2 sends to take it');
  });

  it('took the wall from a solo player: names the player', () => {
    const l = layer('ana', { ana: 150, me: 100 });
    expect(takeLine({ ...base, prediction: pred({ flip: true }), layer: l, viewer: solo, mySide: 'me' })).toBe('You took the Cave from Ana');
  });

  it('took the wall from a crew member: names the crew', () => {
    const l = layer('ana', { ana: 150, me: 100 });
    const side = (id: string) => (id === 'ana' ? 'High Tide' : sideName(id));
    expect(takeLine({ ...base, prediction: pred({ flip: true }), layer: l, viewer: solo, sideName: side })).toBe('You took the Cave from High Tide');
  });

  it('claimed an open wall', () => {
    expect(takeLine({ ...base, prediction: pred({ claim: true, flip: true }), layer: undefined, viewer: solo })).toBe('The Cave is yours');
  });

  it('short of taking it: the gap in sends, a tie still short by one', () => {
    const l = layer('ana', { ana: 230, me: 100 });
    expect(takeLine({ ...base, prediction: pred(), layer: l, viewer: solo })).toBe('1 more send takes the Cave');
    expect(takeLine({ ...base, batch: 130, prediction: pred(), layer: l, viewer: solo })).toBe('1 more send takes the Cave');
    expect(takeLine({ ...base, prediction: pred(), layer: layer('ana', { ana: 450, me: 100 }), viewer: solo })).toBe('3 more sends take the Cave');
  });

  it('already held: how many sends the best rival needs', () => {
    const l = layer('me', { me: 100, ana: 60 });
    expect(takeLine({ ...base, prediction: pred(), layer: l, viewer: solo })).toBe('You hold the Cave. Ana needs 2 sends to take it');
  });

  it('already held: a crewmate is never the rival, the best other side is', () => {
    const l = layer('me', { me: 100, mate: 90, ana: 60 });
    expect(takeLine({ ...base, prediction: pred(), layer: l, viewer: crewed })).toBe('You hold the Cave. Ana needs 2 sends to take it');
    expect(takeLine({ ...base, prediction: pred(), layer: layer('me', { me: 100, mate: 90 }), viewer: crewed })).toBeNull();
  });

  it('already held with no rival says nothing', () => {
    expect(takeLine({ ...base, prediction: pred(), layer: layer('me', { me: 100 }), viewer: solo })).toBeNull();
  });

  it('signed out says nothing', () => {
    const out: Viewer = { userId: null, crewUserIds: new Set() };
    expect(takeLine({ ...base, prediction: pred(), layer: layer('ana', { ana: 5 }), viewer: out })).toBeNull();
  });

  it('a solo viewer never gets an area line', () => {
    const area = { name: 'Hummingbird', holder: 'crew2', counts: { crew2: 3, me: 1 }, walls: 7 };
    const l = layer('ana', { ana: 500, me: 0 });
    expect(takeLine({ ...base, batch: 0, prediction: pred(), layer: l, viewer: solo, area, mySide: 'me' })).toBe('6 more sends take the Cave');
    expect(takeLine({ ...base, prediction: pred({ claim: true, flip: true }), layer: undefined, viewer: solo, area, mySide: 'me' })).toBe('The Cave is yours');
  });

  describe('crew member', () => {
    const area = { name: 'Hummingbird', holder: 'crew2', counts: { crew2: 3, crew1: 2 }, walls: 7 };

    it('a flip that makes the crew the area holder: the area line wins', () => {
      const l = layer('ana', { ana: 50, me: 0 });
      const one = { ...area, counts: { crew2: 3, crew1: 3 } };
      expect(takeLine({ ...base, prediction: pred({ flip: true }), layer: l, viewer: crewed, area: one, mySide: 'crew1' })).toBe('Low Tide took the Hummingbird');
    });

    it('a flip that only ties the area keeps the wall line', () => {
      const l = layer('ana', { ana: 50, me: 0 });
      const tie = { ...area, counts: { crew2: 3, crew1: 2 } };
      expect(takeLine({ ...base, prediction: pred({ flip: true }), layer: l, viewer: crewed, area: tie, mySide: 'crew1' })).toBe('You took the Cave from Ana');
    });

    it('a flip that adds a wall without taking the area keeps the wall line', () => {
      const l = layer(null, {});
      expect(takeLine({ ...base, prediction: pred({ claim: true, flip: true }), layer: l, viewer: crewed, area: { ...area, counts: { crew2: 5, crew1: 1 } }, mySide: 'crew1' })).toBe('The Cave is yours');
    });

    it('short: the wall line first, not the area', () => {
      const l = layer('ana', { ana: 230, me: 0 });
      expect(takeLine({ ...base, prediction: pred(), layer: l, viewer: crewed, area, mySide: 'crew1' })).toBe('2 more sends take the Cave');
    });

    it('a mate holds the wall: crew progress line, counting nothing extra', () => {
      const l = layer('mate', { mate: 200, me: 0 });
      expect(takeLine({ ...base, prediction: pred(), layer: l, viewer: crewed, area, mySide: 'crew1' })).toBe('Low Tide holds 2 of 7 in the Hummingbird');
    });

    it('a mate holds the wall and the crew already holds the area: it took it already, so progress', () => {
      const l = layer('mate', { mate: 200, me: 0 });
      const held = { ...area, holder: 'crew1', counts: { crew1: 4, crew2: 3 } };
      expect(takeLine({ ...base, prediction: pred(), layer: l, viewer: crewed, area: held, mySide: 'crew1' })).toBe('Low Tide holds 4 of 7 in the Hummingbird');
    });

    it('no area data: no area line', () => {
      const l = layer('mate', { mate: 200, me: 0 });
      expect(takeLine({ ...base, prediction: pred(), layer: l, viewer: crewed, mySide: 'crew1' })).toBeNull();
    });
  });
});
