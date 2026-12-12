import type { SprayProblem } from '@vekt/shared';
import { describe, expect, it, vi } from 'vitest';
import { initForm } from './problemForm';
import { composePatch, deliverSentIt, holdsChanged, isDirty, makeOnce, runSave, sentItLog, type SaveActions } from './problemSave';

const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
const C = '00000000-0000-4000-8000-000000000003';
const NEW = '00000000-0000-4000-8000-0000000000aa';
const picks = (...r: ['start' | 'hand' | 'finish', string][]) => r.map(([x, h]) => ({ h, r: x }));
const base = picks(['start', A], ['finish', B]);
const stored = (over: Partial<SprayProblem> = {}): SprayProblem => ({
  id: 'p1', version: 4, name: 'Quiet Otter', grade: 3, footRule: { key: 'marked', text: null }, description: null, tags: [], status: 'draft',
  createdAt: 1, updatedAt: 1, publishedAt: null,
  wall: { id: 'w1', name: '30° wall', angleDeg: 30 }, gym: { slug: 'sst', name: 'SST' }, photo: { id: 'ph1', width: 2048, height: 1536, version: 1, current: true, replacedAt: null },
  setter: null, own: true, canEdit: true, canEditHolds: true, canHide: false, canDelete: false, hidden: false, benchmark: false,
  holds: [{ id: A, role: 'start', points: [], removed: false }, { id: B, role: 'finish', points: [], removed: false }], ...over,
});
const actions = (): SaveActions & { create: ReturnType<typeof vi.fn>; patch: ReturnType<typeof vi.fn> } => ({
  create: vi.fn(async () => stored({ id: 'made' })),
  patch: vi.fn(async (id: string) => stored({ id, version: 5 })),
});
const input = (over: Partial<Parameters<typeof runSave>[0]> = {}): Parameters<typeof runSave>[0] => ({
  problem: stored(), form: initForm(stored()), picked: base, holdsChanged: false, kind: 'draft', photoId: 'ph1', newId: NEW, wallId: 'w1', ...over,
});

describe('numbered holds', () => {
  const numbered = base.map((h, i) => ({ ...h, n: i + 1 }));
  it('turning numbers on, off or round is a change to the holds; the same numbers are not', () => {
    expect(holdsChanged(numbered, base, true)).toBe(true);
    expect(holdsChanged(base, numbered, true)).toBe(true);
    expect(holdsChanged(base.map((h, i) => ({ ...h, n: 2 - i })), numbered, true)).toBe(true);
    expect(holdsChanged([...numbered].reverse(), numbered, true)).toBe(false);
  });
  it('a holds change sends n back on patch and on create', async () => {
    expect(composePatch(input({ picked: numbered, holdsChanged: true }))).toEqual({ holds: numbered, photoId: 'ph1' });
    const a = actions();
    await runSave(input({ problem: null, picked: numbered }), a);
    expect(a.create.mock.calls[0]![1].holds).toEqual(numbered);
  });
});

describe('composePatch', () => {
  it('sends only what changed, and never holds that were not touched', () => {
    const p = stored();
    expect(composePatch(input({ form: { ...initForm(p), name: 'New' } }))).toEqual({ name: 'New' });
    expect(composePatch(input())).toEqual({});
  });
  it('sends the holds, with the photo, only when the picks changed', () => {
    const picked = picks(['start', A], ['hand', C], ['finish', B]);
    expect(composePatch(input({ picked, holdsChanged: true }))).toEqual({ holds: picked, photoId: 'ph1' });
  });
  it('publishing a draft adds the status; changes to a published problem never do; kind draft never does', () => {
    expect(composePatch(input({ kind: 'publish' }))).toEqual({ status: 'published' });
    expect(composePatch(input({ kind: 'publish', problem: stored({ status: 'published' }) }))).toEqual({});
    expect(composePatch(input({ kind: 'changes', problem: stored({ status: 'published' }) }))).toEqual({});
    expect(composePatch(input({ kind: 'draft' })).status).toBeUndefined();
  });
  it('overwrite sends every editable field as typed, not a diff against the stale problem', () => {
    const p = stored();
    const f = { ...initForm(p), name: 'Mine', description: 'Words', footKey: 'custom' as const, footText: 'Own' };
    expect(composePatch(input({ form: f, overwrite: true }))).toEqual({ name: 'Mine', grade: 3, footRule: { key: 'custom', text: 'Own' }, description: 'Words', tags: [] });
    const untouched = composePatch(input({ overwrite: true }));
    expect(untouched).toEqual({ name: 'Quiet Otter', grade: 3, footRule: { key: 'marked' }, description: null, tags: [] });
    expect(untouched.holds).toBeUndefined();
  });
  it('overwrite sends the holds as I have them when I changed them', () => {
    const picked = picks(['start', A], ['finish', C]);
    expect(composePatch(input({ overwrite: true, picked, holdsChanged: true })).holds).toEqual(picked);
  });
});

describe('runSave', () => {
  it('creates a new problem with the photo, its id and the wall', async () => {
    const a = actions();
    const f = { ...initForm(null), name: 'Mine' };
    await runSave(input({ problem: null, form: f, picked: base, kind: 'publish' }), a);
    expect(a.patch).not.toHaveBeenCalled();
    expect(a.create).toHaveBeenCalledTimes(1);
    expect(a.create.mock.calls[0]).toEqual(['w1', expect.objectContaining({ id: NEW, name: 'Mine', status: 'published', photoId: 'ph1', holds: base })]);
    await runSave(input({ problem: null, form: f, kind: 'draft' }), a);
    expect(a.create.mock.calls[1]![1].status).toBe('draft');
  });
  it('patches against the problem version, or the one the server just told us', async () => {
    const a = actions();
    const f = { ...initForm(stored()), name: 'New' };
    await runSave(input({ form: f }), a);
    expect(a.patch.mock.calls[0]).toEqual(['p1', { baseVersion: 4, name: 'New' }]);
    await runSave(input({ form: f, baseVersion: 9, overwrite: true }), a);
    expect(a.patch.mock.calls[1]![1]).toMatchObject({ baseVersion: 9, name: 'New', grade: 3 });
  });
  it('makes no call when nothing changed, and returns the problem it has', async () => {
    const a = actions();
    const out = await runSave(input(), a);
    expect(a.patch).not.toHaveBeenCalled();
    expect(out.id).toBe('p1');
  });
  it('publishing an unchanged draft sends just the status', async () => {
    const a = actions();
    await runSave(input({ kind: 'publish' }), a);
    expect(a.patch.mock.calls[0]).toEqual(['p1', { baseVersion: 4, status: 'published' }]);
  });
  it('lets a refusal through unchanged', async () => {
    const a = actions();
    const err = Object.assign(new Error('problem_changed'), { code: 'problem_changed', version: 7 });
    a.patch.mockRejectedValueOnce(err);
    await expect(runSave(input({ form: { ...initForm(stored()), name: 'N' } }), a)).rejects.toBe(err);
  });
});

describe('makeOnce', () => {
  it('runs a job once however many taps arrive while it is out', async () => {
    const once = makeOnce();
    let release: () => void = () => {};
    const job = vi.fn(() => new Promise<void>((r) => (release = r)));
    const first = once(job);
    const second = once(job);
    const third = once(job);
    expect(job).toHaveBeenCalledTimes(1);
    expect(await second).toBe(false);
    expect(await third).toBe(false);
    release();
    expect(await first).toBe(true);
    const next = vi.fn(async () => {});
    expect(await once(next)).toBe(true);
    expect(next).toHaveBeenCalledTimes(1);
  });
  it('lets the next one in after a failure', async () => {
    const once = makeOnce();
    await expect(once(async () => { throw new Error('x'); })).rejects.toThrow('x');
    const job = vi.fn(async () => {});
    await once(job);
    expect(job).toHaveBeenCalledTimes(1);
  });
});

describe('dirty', () => {
  it('holds are changed only when the picks differ from what was loaded', () => {
    expect(holdsChanged(base, base, true)).toBe(false);
    expect(holdsChanged([...base].reverse(), base, true)).toBe(false);
    expect(holdsChanged(picks(['start', A]), base, true)).toBe(true);
    expect(holdsChanged(picks(['hand', A], ['finish', B]), base, true)).toBe(true);
    expect(holdsChanged(picks(['start', A]), base, false)).toBe(false);
  });
  it('a new problem is dirty once something is picked or typed', () => {
    expect(isDirty({ problem: null, form: initForm(null), picked: [], initialPicks: [], canPick: true })).toBe(false);
    expect(isDirty({ problem: null, form: initForm(null), picked: base, initialPicks: [], canPick: true })).toBe(true);
    expect(isDirty({ problem: null, form: { ...initForm(null), name: 'x' }, picked: [], initialPicks: [], canPick: true })).toBe(true);
  });
  it('an edit is clean when opened, even if a hold was taken off the wall; dirty on a real change', () => {
    const p = stored({ holds: [{ id: A, role: 'start', points: [], removed: false }, { id: B, role: 'finish', points: [], removed: true }] });
    const loaded = picks(['start', A]);
    expect(isDirty({ problem: p, form: initForm(p), picked: loaded, initialPicks: loaded, canPick: true })).toBe(false);
    expect(isDirty({ problem: p, form: { ...initForm(p), name: 'x' }, picked: loaded, initialPicks: loaded, canPick: true })).toBe(true);
    expect(isDirty({ problem: p, form: initForm(p), picked: picks(['start', A], ['hand', C]), initialPicks: loaded, canPick: true })).toBe(true);
  });
});

describe('sentItLog', () => {
  const CID = '00000000-0000-4000-8000-0000000000cc';
  const input = { kind: 'publish' as const, sentIt: true, saved: stored({ status: 'published', id: 'made' }), userId: 'u1', clientId: CID, now: Date.UTC(2026, 11, 10, 5, 30) };
  it('is one send for today, no tries, on the saved problem, when publishing with the switch on', () => {
    expect(sentItLog(input)).toEqual({ userId: 'u1', problemId: 'made', body: { clientId: CID, result: 'send', day: '2026-12-09' }, at: input.now });
  });
  it('is nothing with the switch off, on a draft save, on a changes save or when the problem did not publish', () => {
    expect(sentItLog({ ...input, sentIt: false })).toBeNull();
    expect(sentItLog({ ...input, kind: 'draft' })).toBeNull();
    expect(sentItLog({ ...input, kind: 'changes' })).toBeNull();
    expect(sentItLog({ ...input, saved: stored({ status: 'draft' }) })).toBeNull();
  });
});

describe('deliverSentIt', () => {
  const log = { userId: 'u1', problemId: 'made', body: { clientId: '00000000-0000-4000-8000-0000000000cc', result: 'send' as const, day: '2026-12-10' }, at: 1 };
  it('queues then flushes', async () => {
    const q = { put: vi.fn(async () => {}), flush: vi.fn(async () => {}) };
    const post = vi.fn();
    expect(await deliverSentIt(log, q, post)).toBe('sent');
    expect(q.flush).toHaveBeenCalledWith('u1');
    expect(post).not.toHaveBeenCalled();
  });
  it('with storage blocked still tries the network, and says so when that fails too', async () => {
    const q = { put: vi.fn(async () => Promise.reject(new Error('blocked'))), flush: vi.fn(async () => {}) };
    const ok = vi.fn(async () => {});
    expect(await deliverSentIt(log, q, ok)).toBe('sent');
    expect(ok).toHaveBeenCalledWith('made', log.body);
    const bad = vi.fn(async () => Promise.reject(new TypeError('offline')));
    expect(await deliverSentIt(log, q, bad)).toBe('unsaved');
  });
});
