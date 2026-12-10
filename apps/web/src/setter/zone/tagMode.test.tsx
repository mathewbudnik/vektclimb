import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import type { BulkTag, BulkTagResult, SetterClimb, SetterTag, SetterWall } from '@vekt/shared';
import { ClimbCard } from '../ClimbCard';
import { KEYS, SetterError } from '../api';
import { TagModeBar } from './TagModeBar';
import { bulkTagLine, createTapper, hasTag, pickTag, revert, settle, tapFailLine, tapFullLine, tagModeLabel, withSavedTags, writeSavedTags, type Pending, type Sent } from './tagMode';
import { hideCompleted } from './zoneList';

const climb = (id: string, over: Partial<SetterClimb> = {}) => ({ id, grade: 3, colorId: 'red', status: 1, setterIds: [], tags: [], dateSet: 0, ...over }) as SetterClimb;
const gymTag = (key: string, name: string, over: Partial<SetterTag> = {}): SetterTag => ({ id: key, key, name, type: 'custom', color: '#d33', icon: 'star', builtin: false, retired: false, ...over });
const ok = (id: string): Sent => ({ queued: false, result: { changed: [id], skipped: [], saved: [{ id, version: 2, tags: ['tag-a'] }] } });
const noop = () => undefined;

describe('tag mode state', () => {
  it('hasTag prefers the tap over stale data', () => {
    expect(hasTag({ id: 'c1', tags: [] }, 'tag-a', new Map([['c1', true]]))).toBe(true);
    expect(hasTag({ id: 'c1', tags: ['tag-a'] }, 'tag-a', new Map([['c1', false]]))).toBe(false);
    expect(hasTag({ id: 'c1', tags: ['tag-a'] }, 'tag-a', new Map())).toBe(true);
  });

  it('settle keeps a tap the poll hasn’t caught up with', () => {
    const pending: Pending = new Map([['c1', true]]);
    expect(settle(pending, [{ id: 'c1', tags: [] }], 'tag-a').has('c1')).toBe(true);
    expect(settle(pending, [{ id: 'c1', tags: ['tag-a'] }], 'tag-a').size).toBe(0);
  });

  it('settle hands back the same map when nothing drops', () => {
    const pending: Pending = new Map([['c1', true]]);
    expect(settle(pending, [{ id: 'c1', tags: [] }], 'tag-a')).toBe(pending);
  });

  it('settle drops a finished tap on the first read sent after it, even if the read disagrees', () => {
    const pending: Pending = new Map([['c1', true]]);
    const finishedAt = (id: string) => (id === 'c1' ? 100 : undefined);
    expect(settle(pending, [{ id: 'c1', tags: [] }], 'tag-a', { sentAfter: 50, finishedAt }).has('c1')).toBe(true);
    expect(settle(pending, [{ id: 'c1', tags: [] }], 'tag-a', { sentAfter: 150, finishedAt }).size).toBe(0);
  });

  it('a read sent before the call landed but arriving after it keeps the tap; the next read drops it', () => {
    // The call finishes at 100. Reads arrive at 80, 110 (sent before 100), 120. Each read was sent after the one before arrived.
    const pending: Pending = new Map([['c1', true]]);
    const finishedAt = (id: string) => (id === 'c1' ? 100 : undefined);
    const stale = [{ id: 'c1', tags: [] }];
    const afterRead110 = settle(pending, stale, 'tag-a', { sentAfter: 80, finishedAt });
    expect(afterRead110.get('c1')).toBe(true);
    expect(settle(afterRead110, stale, 'tag-a', { sentAfter: 110, finishedAt }).size).toBe(0);
  });

  it('picking the same tag again keeps the taps; another tag starts fresh', () => {
    const mode = { tag: 'tag-a', pending: new Map([['c1', true]]) };
    expect(pickTag(mode, 'tag-a')).toBe(mode);
    expect(pickTag(mode, 'tag-b')).toEqual({ tag: 'tag-b', pending: new Map() });
    expect(pickTag({ tag: null, pending: new Map() }, 'tag-a')).toEqual({ tag: 'tag-a', pending: new Map() });
  });

  it('a revert drops the entry only while it still holds the failed tap', () => {
    expect(revert(new Map([['c1', true]]), 'c1', true).has('c1')).toBe(false);
    expect(revert(new Map([['c1', false]]), 'c1', true).get('c1')).toBe(false);
  });
});

describe('the tag mode bar', () => {
  it('TagModeBar lists live tags only and counts', () => {
    const tags = [gymTag('tag-a', 'Comp'), gymTag('tag-b', 'Old set', { retired: true })];
    const html = renderToStaticMarkup(<TagModeBar tags={tags} picked="tag-a" onPick={noop} count={3} onDone={noop} />);
    expect(html).toContain('Comp');
    expect(html).not.toContain('Old set');
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*Comp/);
    expect(html).toContain('3 climbs have it');
    expect(html).toContain('Done');
    expect(renderToStaticMarkup(<TagModeBar tags={tags} picked="tag-a" onPick={noop} count={1} onDone={noop} />)).toContain('1 climb has it');
  });

  it('asks for a tag before any is picked', () => {
    const html = renderToStaticMarkup(<TagModeBar tags={[gymTag('tag-a', 'Comp')]} picked={null} onPick={noop} count={0} onDone={noop} />);
    expect(html).toContain('Pick a tag, then tap the climbs that have it.');
  });

  it('shows a failed tap in the bar, which stays on screen (audit S2)', () => {
    const line = tapFailLine('League Boulder', 'Red V4 on Hummingbird 7');
    expect(line).toBe('Couldn’t tag Red V4 on Hummingbird 7 with League Boulder. Tap it again.');
    const html = renderToStaticMarkup(<TagModeBar tags={[gymTag('tag-a', 'Comp')]} picked="tag-a" onPick={noop} count={0} onDone={noop} problem={line} />);
    expect(html).toMatch(/role="alert"[^>]*>Couldn’t tag Red V4 on Hummingbird 7 with League Boulder\. Tap it again\.</);
    expect(renderToStaticMarkup(<TagModeBar tags={[]} picked="tag-a" onPick={noop} count={0} onDone={noop} />)).not.toContain('role="alert"');
  });

  it('wraps the chips from lg up and scrolls them on phones (audit S13)', () => {
    const html = renderToStaticMarkup(<TagModeBar tags={[gymTag('tag-a', 'Comp')]} picked={null} onPick={noop} count={0} onDone={noop} />);
    expect(html).toMatch(/class="[^"]*overflow-x-auto[^"]*lg:flex-wrap[^"]*lg:overflow-visible/);
  });
});

describe('a card in tag mode', () => {
  it('names the tag in the checkbox label', () => {
    const card = { id: 'c1', grade: 'V4', hex: '#000', hex2: null, setAt: null, wallName: 'Hummingbird 7', setterName: null, hasTags: false, hasMedia: false, placed: false, statusLabel: 'Complete' };
    const html = renderToStaticMarkup(<ClimbCard climb={card} onOpen={noop} onStatus={noop} onMenu={noop} selectable onSelect={noop} selectLabel="Tag Red V4 on Hummingbird 7 with League Boulder" />);
    expect(html).toContain('aria-label="Tag Red V4 on Hummingbird 7 with League Boulder"');
    expect(html).not.toContain('aria-label="Select V4');
  });

  it('labels the checkbox with the picked tag and the climb', () => {
    expect(tagModeLabel('tag-a', [gymTag('tag-a', 'League Boulder')], 'Red V4 on Hummingbird 7')).toBe('Tag Red V4 on Hummingbird 7 with League Boulder');
  });
});

// The zone page's card taps go through this controller. Vitest runs in node here (no DOM), so the page-level taps are
// driven through the same controller the page uses, with the page's own row list (filter + Hide Completed).
describe('tapping cards in tag mode', () => {
  it('tapping a card calls tagClimbs once with add, a second tap with remove', async () => {
    const send = vi.fn(async (b: BulkTag) => ok(b.ids[0]!));
    const tapper = createTapper(send);
    const c = climb('c1');
    const shown = new Set(['c1']);
    const first = tapper.tap({ tag: 'tag-a', pending: new Map() }, c, shown)!;
    expect(first.pending.get('c1')).toBe(true);
    const second = tapper.tap({ tag: 'tag-a', pending: first.pending }, c, shown)!;
    expect(second.pending.get('c1')).toBe(false);
    expect(await first.done).toEqual({ ok: true, queued: false });
    expect(await second.done).toEqual({ ok: true, queued: false });
    expect(send.mock.calls.map(([b]) => b)).toEqual([
      { ids: ['c1'], add: ['tag-a'], remove: [] },
      { ids: ['c1'], add: [], remove: ['tag-a'] },
    ]);
  });

  it('calls for one climb run in order', async () => {
    let release = noop as () => void;
    const send = vi.fn((b: BulkTag) => (send.mock.calls.length === 1 ? new Promise<Sent>((r) => (release = () => r(ok(b.ids[0]!)))) : Promise.resolve(ok(b.ids[0]!))));
    const tapper = createTapper(send);
    const first = tapper.tap({ tag: 'tag-a', pending: new Map() }, climb('c1'), new Set(['c1']))!;
    const second = tapper.tap({ tag: 'tag-a', pending: first.pending }, climb('c1'), new Set(['c1']))!;
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);
    expect(tapper.busy('c1')).toBe(true);
    release();
    await second.done;
    expect(send).toHaveBeenCalledTimes(2);
    expect(tapper.busy('c1')).toBe(false);
    expect(tapper.finishedAt('c1')).toEqual(expect.any(Number));
  });

  it('a hidden climb is never tagged', () => {
    const send = vi.fn(async (b: BulkTag) => ok(b.ids[0]!));
    const tapper = createTapper(send);
    const climbs = [climb('up'), climb('done', { status: 5 })];
    const rows = hideCompleted(climbs, true);
    expect(rows.map((c) => c.id)).toEqual(['up']);
    expect(tapper.tap({ tag: 'tag-a', pending: new Map() }, climbs[1]!, new Set(rows.map((c) => c.id)))).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('with no tag picked a tap does nothing', () => {
    const send = vi.fn(async (b: BulkTag) => ok(b.ids[0]!));
    expect(createTapper(send).tap({ tag: null, pending: new Map() }, climb('c1'), new Set(['c1']))).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('a skipped climb or a failed call is reported so the page can revert it', async () => {
    const skipped = createTapper(async (): Promise<Sent> => ({ queued: false, result: { changed: [], skipped: [{ id: 'c1', reason: 'not_yours' as const }], saved: [] } }));
    expect(await skipped.tap({ tag: 'tag-a', pending: new Map() }, climb('c1'), new Set(['c1']))!.done).toEqual({ ok: false, notice: '1 skipped: they’re someone else’s.' });
    const failed = createTapper(async () => {
      throw new Error('offline');
    });
    expect(await failed.tap({ tag: 'tag-a', pending: new Map() }, climb('c1'), new Set(['c1']))!.done).toEqual({ ok: false, notice: null, full: false });
  });

  it('hands the saved climb to onSaved before the tap counts as finished (audit S1)', async () => {
    const seen: { busy: boolean; finished: number | undefined; saved: BulkTagResult['saved'] }[] = [];
    const tapper = createTapper(async (b: BulkTag) => ok(b.ids[0]!), {
      onSaved: (res) => seen.push({ busy: tapper.busy('c1'), finished: tapper.finishedAt('c1'), saved: res.saved }),
    });
    await tapper.tap({ tag: 'tag-a', pending: new Map() }, climb('c1'), new Set(['c1']))!.done;
    expect(seen).toEqual([{ busy: true, finished: undefined, saved: [{ id: 'c1', version: 2, tags: ['tag-a'] }] }]);
    expect(tapper.finishedAt('c1')).toEqual(expect.any(Number));
  });

  it('a throwing onSaved never wedges the climb: the tap still finishes and the next one is sent', async () => {
    const send = vi.fn(async (b: BulkTag) => ok(b.ids[0]!));
    const tapper = createTapper(send, {
      onSaved: () => {
        throw new Error('cache write failed');
      },
    });
    const first = tapper.tap({ tag: 'tag-a', pending: new Map() }, climb('c1'), new Set(['c1']))!;
    expect(await first.done).toEqual({ ok: true, queued: false });
    await Promise.resolve();
    expect(tapper.busy('c1')).toBe(false);
    await tapper.tap({ tag: 'tag-a', pending: first.pending }, climb('c1'), new Set(['c1']))!.done;
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('a climb already at 30 tags is reported as full, not as a failed call', async () => {
    const full = createTapper(async () => {
      throw new SetterError(400, 'invalid', [], undefined, undefined, undefined, 'tags');
    });
    expect(await full.tap({ tag: 'tag-a', pending: new Map() }, climb('c1'), new Set(['c1']))!.done).toEqual({ ok: false, notice: null, full: true });
    expect(tapFullLine('Red V4 on Hummingbird 7')).toBe('Red V4 on Hummingbird 7 already has 30 tags.');
  });

  it('a tap kept on the phone stays lit until a read agrees: it never counts as finished (audit S3)', async () => {
    const onSaved = vi.fn();
    const tapper = createTapper(async (): Promise<Sent> => ({ queued: true }), { onSaved });
    const t = tapper.tap({ tag: 'tag-a', pending: new Map() }, climb('c1'), new Set(['c1']))!;
    expect(await t.done).toEqual({ ok: true, queued: true });
    expect(onSaved).not.toHaveBeenCalled();
    expect(tapper.busy('c1')).toBe(false);
    expect(tapper.finishedAt('c1')).toBeUndefined();
    const later = { sentAfter: Date.now() + 60_000, finishedAt: tapper.finishedAt };
    expect(settle(t.pending, [{ id: 'c1', tags: [] }], 'tag-a', later).get('c1')).toBe(true);
    expect(settle(t.pending, [{ id: 'c1', tags: ['tag-a'] }], 'tag-a', later).size).toBe(0);
  });
});

// The status sheet builds its save from the cached climb (version and tags), so a tap's answer goes into the wall's cache.
describe('the wall cache after a tap (audit S1)', () => {
  const set = (climbs: SetterClimb[]) => ({ id: 's', name: 'S', setDate: 0, notes: null, status: 'current' as const, climbs });
  const wall = (over: Partial<SetterWall> = {}) => ({ id: 'w1', current: set([climb('c1', { version: 1 }), climb('c2', { version: 4 })]), pending: null, past: [], rev: 'r1', ...over }) as unknown as SetterWall;

  it('puts the saved version and tags on the climb, in the current or the planned set', () => {
    const w = wall({ pending: set([climb('p1', { version: 7 })]) });
    const next = withSavedTags(w, [{ id: 'c1', version: 2, tags: ['tag-a'] }, { id: 'p1', version: 8, tags: ['tag-b'] }]);
    expect(next.current!.climbs[0]).toMatchObject({ id: 'c1', version: 2, tags: ['tag-a'] });
    expect(next.current!.climbs[1]).toBe(w.current!.climbs[1]);
    expect(next.pending!.climbs[0]).toMatchObject({ id: 'p1', version: 8, tags: ['tag-b'] });
  });

  it('keeps a cached climb a later read already has at a newer version (another setter’s edit)', () => {
    const w = wall({ current: set([climb('c1', { version: 5, tags: ['tag-b'] })]) });
    expect(withSavedTags(w, [{ id: 'c1', version: 3, tags: ['tag-a'] }])).toBe(w);
    expect(withSavedTags(w, [{ id: 'c1', version: 5, tags: ['tag-a'] }])).toBe(w);
    expect(withSavedTags(w, [{ id: 'c1', version: 6, tags: ['tag-a'] }]).current!.climbs[0]).toMatchObject({ version: 6, tags: ['tag-a'] });
  });

  it('hands back the same wall when none of its climbs were saved', () => {
    const w = wall();
    expect(withSavedTags(w, [{ id: 'elsewhere', version: 2, tags: [] }])).toBe(w);
  });

  it('writes every cached read of the wall and keeps its read time, so the tap isn’t mistaken for a new read', () => {
    const qc = new QueryClient();
    qc.setQueryData(KEYS.wall('w1'), wall(), { updatedAt: 1000 });
    qc.setQueryData(KEYS.wall('w1', 'p'), wall(), { updatedAt: 2000 });
    writeSavedTags(qc, [{ id: 'c1', version: 2, tags: ['tag-a'] }]);
    expect(qc.getQueryData<SetterWall>(KEYS.wall('w1'))!.current!.climbs[0]).toMatchObject({ version: 2, tags: ['tag-a'] });
    expect(qc.getQueryState(KEYS.wall('w1'))!.dataUpdatedAt).toBe(1000);
    expect(qc.getQueryData<SetterWall>(KEYS.wall('w1', 'p'))!.current!.climbs[0]).toMatchObject({ version: 2 });
    expect(qc.getQueryState(KEYS.wall('w1', 'p'))!.dataUpdatedAt).toBe(2000);
  });
});

describe('the bulk Tag sheet’s refusals (final review minor 1)', () => {
  const climbs = [
    { name: 'Red V3 on Hummingbird 7', tags: ['tag-a'] },
    { name: 'Red V4 on Hummingbird 7', tags: Array.from({ length: 30 }, (_, i) => String(i)) },
  ];
  it('names the climb that would pass 30 tags', () => {
    expect(bulkTagLine(new SetterError(400, 'invalid', [], undefined, undefined, undefined, 'tags'), climbs, ['tag-b'])).toBe('Red V4 on Hummingbird 7 already has 30 tags.');
  });
  it('says a removed tag should be reloaded', () => {
    expect(bulkTagLine(new SetterError(400, 'unknown_tag'), climbs, ['tag-b'])).toBe('That tag was removed. Reload the tags and try again.');
  });
  it('keeps the old line for anything else', () => {
    expect(bulkTagLine(new TypeError('Failed to fetch'), climbs, ['tag-b'])).toBe('That didn’t go through. Reload and try again.');
  });
});
