// composePushes: grouping, copy and tap targets for one sweep's new inbox items (spec C2 push notifications).
import { describe, expect, it } from 'vitest';
import { composePushes, isQuiet } from '../src/push/compose';
import type { SourcedItem } from '../src/inbox/items';

const gymNames = new Map([['sst', 'Silver Street'], ['memorial', 'Memorial City']]);
const item = (over: Partial<SourcedItem> & Pick<SourcedItem, 'id' | 'kind' | 'title'>): SourcedItem => ({
  at: 0, detail: null, gymSlug: 'sst', wallId: null, hasTaker: false, ...over,
});

describe('composePushes', () => {
  it('groups three taken walls into one push: "<first> and 2 more"', () => {
    const items = [
      item({ id: 'lost:1', kind: 'wall_taken', title: 'Ana took The Arch', wallId: 'w1', hasTaker: true }),
      item({ id: 'lost:2', kind: 'wall_taken', title: 'Sam took Cave', wallId: 'w2', hasTaker: true }),
      item({ id: 'lost:3', kind: 'wall_taken', title: 'Ana took Slab', wallId: 'w3', hasTaker: true }),
    ];
    expect(composePushes(items, { gymNames })).toEqual([{
      kind: 'wall_taken',
      ids: ['lost:1', 'lost:2', 'lost:3'],
      payload: { title: 'VEKT', body: 'Ana took The Arch and 2 more', url: '/?gym=sst', tag: 'wall_taken' },
    }]);
  });

  it('one taken wall opens its sheet: /?gym=sst&wall=<id>', () => {
    const items = [item({ id: 'lost:1', kind: 'wall_taken', title: 'Ana took The Arch', wallId: 'w1', hasTaker: true })];
    expect(composePushes(items, { gymNames })[0]!.payload.url).toBe('/?gym=sst&wall=w1');
  });

  it('several taken walls open the map without a sheet', () => {
    const items = ['w1', 'w2', 'w3'].map((wallId, n) => item({ id: `lost:${n}`, kind: 'wall_taken', title: 'Ana took a wall', wallId, hasTaker: true }));
    expect(composePushes(items, { gymNames })[0]!.payload.url).toBe('/?gym=sst');
  });

  it('a wall id is URL-encoded', () => {
    const items = [item({ id: 'lost:1', kind: 'wall_taken', title: 'Ana took The Arch', wallId: 'a b&c', hasTaker: true })];
    expect(composePushes(items, { gymNames })[0]!.payload.url).toBe('/?gym=sst&wall=a%20b%26c');
  });

  describe('new sets (K15)', () => {
    const arch = item({ id: 'newset:w1:d', kind: 'new_set', title: 'New set on The Arch at Silver Street', detail: '12 climbs', wallId: 'w1', wall: 'The Arch' });
    const cave = item({ id: 'newset:w2:d', kind: 'new_set', title: 'New set on Cave at Silver Street', detail: '5 climbs', wallId: 'w2' });
    const memorial = item({ id: 'newset:m1:d', kind: 'new_set', title: 'New set on Memorial Wall at Memorial City', detail: '3 climbs', wallId: 'm1', gymSlug: 'memorial' });

    it('one new set reads "<title>: <detail>" and opens that wall', () => {
      expect(composePushes([arch], { gymNames })[0]!.payload).toEqual({
        title: 'VEKT',
        body: 'New set on The Arch at Silver Street: 12 climbs',
        url: '/?gym=sst&wall=w1',
        tag: 'new_set',
      });
    });

    it('two new sets at one gym read "2 new sets at Silver Street" and open the gym map', () => {
      expect(composePushes([arch, cave], { gymNames })).toEqual([{
        kind: 'new_set',
        ids: ['newset:w1:d', 'newset:w2:d'],
        payload: { title: 'VEKT', body: '2 new sets at Silver Street', url: '/?gym=sst', tag: 'new_set' },
      }]);
    });

    it('new sets at two gyms are one push naming both, opening the inbox', () => {
      const both = composePushes([arch, memorial, cave], { gymNames });
      expect(both).toHaveLength(1);
      expect(both[0]!.payload).toEqual({ title: 'VEKT', body: '3 new sets at Silver Street and Memorial City', url: '/inbox', tag: 'new_set' });
    });

    it('three gyms join with commas and a final "and"; a wall id is encoded', () => {
      const katy = item({ id: 'newset:k1:d', kind: 'new_set', title: 'x', detail: '1 climb', wallId: 'k1', gymSlug: 'katy' });
      const names = new Map([...gymNames, ['katy', 'Katy']]);
      expect(composePushes([arch, memorial, katy], { gymNames: names })[0]!.payload.body).toBe('3 new sets at Silver Street, Memorial City and Katy');
      expect(composePushes([{ ...arch, wallId: 'a b' }], { gymNames })[0]!.payload.url).toBe('/?gym=sst&wall=a%20b');
    });
  });

  it('a bounty payout reads "<title> · <detail>"; new bounties read their title; both per gym, opening the map', () => {
    const paid = item({ id: 'bountypaid:sst:1', kind: 'bounty_paid', title: "You held Cave to the week's end", detail: 'Bounties +45' });
    const up = item({ id: 'bounties:sst:2', kind: 'bounties_up', title: '3 bounties on the map this week' });
    expect(composePushes([paid, up], { gymNames }).map((p) => p.payload)).toEqual([
      { title: 'VEKT', body: "You held Cave to the week's end · Bounties +45", url: '/?gym=sst', tag: 'bounty_paid:sst' },
      { title: 'VEKT', body: '3 bounties on the map this week', url: '/?gym=sst', tag: 'bounties_up:sst' },
    ]);
  });

  it('a league item reads "<title> · <detail>" and opens /stack?gym=', () => {
    const league = item({ id: 'league:1', kind: 'league_week', title: 'Week ended at Memorial City', detail: 'Stayed in Bronze', gymSlug: 'memorial' });
    expect(composePushes([league], { gymNames })).toEqual([{
      kind: 'league_week',
      ids: ['league:1'],
      payload: { title: 'VEKT', body: 'Week ended at Memorial City · Stayed in Bronze', url: '/stack?gym=memorial', tag: 'league_week:memorial' },
    }]);
    expect(composePushes([{ ...league, detail: null }], { gymNames })[0]!.payload.body).toBe('Week ended at Memorial City');
  });

  it('crew sends open /inbox', () => {
    const sends = [
      item({ id: 'send:1', kind: 'crew_send', title: 'Sam sent V4 Purple on The Arch' }),
      item({ id: 'send:2', kind: 'crew_send', title: 'Ana flashed V2 on Cave' }),
    ];
    expect(composePushes(sends, { gymNames })).toEqual([{
      kind: 'crew_send',
      ids: ['send:1', 'send:2'],
      payload: { title: 'VEKT', body: 'Sam sent V4 Purple on The Arch and 1 more', url: '/inbox', tag: 'crew_send' },
    }]);
  });

  it('one push per kind, in the order the kinds first appear', () => {
    const items = [
      item({ id: 'send:1', kind: 'crew_send', title: 'Sam sent V4 on Cave' }),
      item({ id: 'lost:1', kind: 'wall_taken', title: 'Ana took The Arch', hasTaker: true }),
      item({ id: 'send:2', kind: 'crew_send', title: 'Ana sent V2 on Cave' }),
    ];
    expect(composePushes(items, { gymNames }).map((p) => [p.kind, p.ids])).toEqual([
      ['crew_send', ['send:1', 'send:2']],
      ['wall_taken', ['lost:1']],
    ]);
  });
});

describe('composePushes, social kinds (K9)', () => {
  const social = (id: string, kind: SourcedItem['kind'], title: string, url?: string, gymSlug = 'sst') => item({ id, kind, title, gymSlug, ...(url ? { url } : {}), actorId: id });

  it('the tag is the kind, whatever the gym', () => {
    const push = composePushes([social('comment:1', 'comment', 'Sam commented on your session', '/session/x', 'memorial')], { gymNames })[0]!;
    expect(push.payload.tag).toBe('comment');
    expect(push.payload.body).toBe('Sam commented on your session');
  });

  it('a single item opens its own url; without one, the inbox', () => {
    expect(composePushes([social('follow:1', 'follow', 'Sam followed you', '/feed')], { gymNames })[0]!.payload.url).toBe('/feed');
    expect(composePushes([social('reply:c:1', 'reply', 'Sam also commented on V4', '/climb/c1')], { gymNames })[0]!.payload.url).toBe('/climb/c1');
    expect(composePushes([social('follow:1', 'follow', 'Sam followed you')], { gymNames })[0]!.payload.url).toBe('/inbox');
  });

  it('two or more open the inbox, with "and N more"', () => {
    const push = composePushes([
      social('comment:1', 'comment', 'Sam commented on your session', '/session/a'),
      social('comment:2', 'comment', 'Ana commented on your session', '/session/b'),
    ], { gymNames })[0]!;
    expect(push.payload).toEqual({ title: 'VEKT', body: 'Sam commented on your session and 1 more', url: '/inbox', tag: 'comment' });
  });
});

describe('isQuiet', () => {
  // 2026-11-27 is CST (UTC-6).
  const chicago = (h: number, m = 0) => Date.UTC(2026, 10, 27, h + 6, m);
  it('is quiet from 22:00 up to 08:00 local', () => {
    expect([chicago(21, 59), chicago(22), chicago(23, 30), chicago(7, 59), chicago(8)].map((t) => isQuiet(t, 'America/Chicago')))
      .toEqual([false, true, true, true, false]);
  });
});
