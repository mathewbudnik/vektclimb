import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { RateForm, RateStep, rateTarget, ratingBodyOf, saveRating } from './RateStep';
import type { TickRun } from './TickMoment';

const scoutable = (clientId: string, canScout = false) => ({ clientId, climbId: `climb-${clientId}`, grade: 'V3', holdName: 'Blue', canScout });
const base = { id: 1, wallId: 'w', wallName: 'Wall 1', sends: 2, startedAt: 0, scoutables: [scoutable('s1'), scoutable('s2')] } as TickRun;
const synced = (ids: string[], run: TickRun = base) =>
  ({ ...run, outcome: { status: 'synced', accepted: ids.map((clientId) => ({ clientId, countsForTerritory: true })), rejected: [] } }) as unknown as TickRun;
const queued = { ...base, outcome: { status: 'queued' } } as unknown as TickRun;

describe('the rate step after logging', () => {
  it('targets the first kept climb of the run, or the first one while queued offline', () => {
    expect(rateTarget(synced(['s2']))).toMatchObject({ climbId: 'climb-s2', grade: 'V3', kind: 'both' });
    expect(rateTarget(synced(['s1', 's2']))?.climbId).toBe('climb-s1');
    expect(rateTarget(queued)?.climbId).toBe('climb-s1');
  });

  it('has no target for a failed log, no outcome, or nothing accepted', () => {
    expect(rateTarget(base)).toBeNull();
    expect(rateTarget({ ...base, outcome: { status: 'failed' } } as unknown as TickRun)).toBeNull();
    expect(rateTarget(synced([]))).toBeNull();
  });

  it('asks stars only when the scout step has just asked about this climb', () => {
    const run = synced(['s1'], { ...base, scoutables: [scoutable('s1', true), scoutable('s2')] } as TickRun);
    expect(rateTarget(run)?.kind).toBe('stars');
    const other = synced(['s2'], { ...base, scoutables: [scoutable('s1', true), scoutable('s2')] } as TickRun);
    expect(rateTarget(other)?.kind).toBe('both');
  });

  it('shows "Rate this climb" collapsed, with a 44 px button and no stars', () => {
    const html = renderToStaticMarkup(<RateStep run={synced(['s1'])} userId="u1" />);
    expect(html).toContain('Rate this climb');
    expect(html).toContain('min-h-11');
    expect(html).not.toContain('data-star');
  });

  it('renders nothing for a failed log', () => {
    expect(renderToStaticMarkup(<RateStep run={base} userId="u1" />)).toBe('');
  });

  it('the open form has five stars, the three pills, Save and Cancel, all 44 px, no game wording', () => {
    const html = renderToStaticMarkup(<RateForm kind="both" setGrade="V3" onSave={() => {}} onCancel={() => {}} />);
    expect(html.match(/data-star=/g)).toHaveLength(5);
    for (const t of ['Softer', 'As set', 'Harder', 'How did the grade feel?', 'Save', 'Cancel']) expect(html).toContain(t);
    expect(html.match(/min-h-11/g)!.length).toBeGreaterThanOrEqual(10);
    expect(html).not.toMatch(/\b(XP|territory|tier|holder|scout)\b/i);
    expect(html).not.toMatch(/\bdue\b/i);
  });

  it('hides the grade pills on an ungraded or hidden-grade climb (V? / 5.?)', () => {
    for (const grade of ['V?', '5.?']) {
      const run = synced(['s1'], { ...base, scoutables: [{ ...scoutable('s1'), grade }, scoutable('s2')] } as TickRun);
      expect(rateTarget(run)).toMatchObject({ grade, kind: 'stars' });
    }
    expect(rateTarget(synced(['s1']))?.kind).toBe('both');
  });

  it('sends only the parts the climber touched', () => {
    expect(ratingBodyOf({ stars: 4 }, undefined)).toEqual({ stars: 4 });
    expect(ratingBodyOf({ gradeVote: 0 }, { stars: 2, gradeVote: null })).toEqual({ gradeVote: 0 });
    expect(ratingBodyOf({}, { stars: 2, gradeVote: null })).toBeNull();
    expect(ratingBodyOf({ stars: null }, { stars: 2, gradeVote: 1 })).toEqual({ stars: null });
  });

  it('the stars-only form has no grade pills', () => {
    const html = renderToStaticMarkup(<RateForm kind="stars" setGrade="V3" onSave={() => {}} onCancel={() => {}} />);
    expect(html).toContain('data-star');
    expect(html).not.toContain('Softer');
  });

  it('Edit shows the saved values pressed', () => {
    const html = renderToStaticMarkup(<RateForm kind="both" setGrade="V3" initial={{ stars: 2, gradeVote: 1 }} onSave={() => {}} onCancel={() => {}} />);
    expect(html).toMatch(/data-star="2"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/data-grade-vote="1"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/data-grade-vote="0"[^>]*aria-pressed="false"/);
  });

  it('shows a plain error line when the save failed', () => {
    const html = renderToStaticMarkup(<RateForm kind="both" setGrade="V3" failed onSave={() => {}} onCancel={() => {}} />);
    expect(html).toContain('Couldn&#x27;t save the rating');
  });

  it('saveRating is true once the queue holds it (and asks it to flush), false when the write fails', async () => {
    const ok = { put: vi.fn(async () => {}), flush: vi.fn(async () => {}) };
    expect(await saveRating('u1', 'c1', { stars: 3 }, ok)).toBe(true);
    expect(ok.put).toHaveBeenCalledWith('u1', 'c1', { stars: 3 });
    expect(ok.flush).toHaveBeenCalledWith('u1');
    const bad = { put: vi.fn(async () => { throw new Error('no idb'); }), flush: vi.fn(async () => {}) };
    expect(await saveRating('u1', 'c1', { stars: 3 }, bad)).toBe(false);
    expect(bad.flush).not.toHaveBeenCalled();
  });
});
