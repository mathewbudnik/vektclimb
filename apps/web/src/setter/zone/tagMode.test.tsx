import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { BulkTag, BulkTagResult, SetterClimb, SetterTag } from '@vekt/shared';
import { ClimbCard } from '../ClimbCard';
import { TagModeBar } from './TagModeBar';
import { createTapper, hasTag, pickTag, revert, settle, tagModeLabel, type Pending } from './tagMode';
import { hideCompleted } from './zoneList';

const climb = (id: string, over: Partial<SetterClimb> = {}) => ({ id, grade: 3, colorId: 'red', status: 1, setterIds: [], tags: [], dateSet: 0, ...over }) as SetterClimb;
const gymTag = (key: string, name: string, over: Partial<SetterTag> = {}): SetterTag => ({ id: key, key, name, type: 'custom', color: '#d33', icon: 'star', builtin: false, retired: false, ...over });
const ok = (id: string): BulkTagResult => ({ changed: [id], skipped: [] });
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
});

describe('a card in tag mode', () => {
  it('names the tag in the checkbox label', () => {
    const card = { id: 'c1', grade: 'V4', hex: '#000', hex2: null, setAt: null, wallName: 'Hummingbird 7', setterName: null, hasTags: false, hasMedia: false, placed: false, statusLabel: 'Complete' };
    const html = renderToStaticMarkup(<ClimbCard climb={card} onOpen={noop} onStatus={noop} onMenu={noop} selectable onSelect={noop} selectLabel="League Boulder on V4 on Hummingbird 7" />);
    expect(html).toContain('aria-label="League Boulder on V4 on Hummingbird 7"');
    expect(html).not.toContain('aria-label="Select V4');
  });

  it('asks for a tag when none is picked', () => {
    const card = { id: 'c1', grade: 'V4', hex: '#000', hex2: null, setAt: null, wallName: 'Hummingbird 7', setterName: null, hasTags: false, hasMedia: false, placed: false, statusLabel: 'Complete' };
    expect(renderToStaticMarkup(<ClimbCard climb={card} onOpen={noop} onStatus={noop} onMenu={noop} selectable onSelect={noop} selectLabel={tagModeLabel(null, [], 'V4 on Hummingbird 7')} />)).toContain('aria-label="Pick a tag first"');
    expect(tagModeLabel('tag-a', [gymTag('tag-a', 'League Boulder')], 'V4 on Hummingbird 7')).toBe('League Boulder on V4 on Hummingbird 7');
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
    expect(await first.done).toEqual({ ok: true });
    expect(await second.done).toEqual({ ok: true });
    expect(send.mock.calls.map(([b]) => b)).toEqual([
      { ids: ['c1'], add: ['tag-a'], remove: [] },
      { ids: ['c1'], add: [], remove: ['tag-a'] },
    ]);
  });

  it('calls for one climb run in order', async () => {
    let release = noop as () => void;
    const send = vi.fn((b: BulkTag) => (send.mock.calls.length === 1 ? new Promise<BulkTagResult>((r) => (release = () => r(ok(b.ids[0]!)))) : Promise.resolve(ok(b.ids[0]!))));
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
    const skipped = createTapper(async () => ({ changed: [], skipped: [{ id: 'c1', reason: 'not_yours' as const }] }));
    expect(await skipped.tap({ tag: 'tag-a', pending: new Map() }, climb('c1'), new Set(['c1']))!.done).toEqual({ ok: false, notice: '1 skipped: they’re someone else’s.' });
    const failed = createTapper(async () => {
      throw new Error('offline');
    });
    expect(await failed.tap({ tag: 'tag-a', pending: new Map() }, climb('c1'), new Set(['c1']))!.done).toEqual({ ok: false, notice: null });
  });
});
