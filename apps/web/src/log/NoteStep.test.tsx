import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NoteForm, NoteStep, canSave, noteTarget, saveNote } from './NoteStep';
import type { TickRun } from './TickMoment';

const scoutable = (clientId: string) => ({ clientId, climbId: `climb-${clientId}`, grade: 'V3', holdName: 'Blue', canScout: false });
const base = { id: 1, wallId: 'w', wallName: 'Wall 1', sends: 2, startedAt: 0, scoutables: [scoutable('s1'), scoutable('s2')] } as TickRun;
const synced = (ids: string[]) => ({ ...base, outcome: { status: 'synced', accepted: ids.map((clientId) => ({ clientId })), rejected: [] } }) as unknown as TickRun;
const queued = { ...base, outcome: { status: 'queued' } } as unknown as TickRun;

describe('the note after logging', () => {
  it('targets the first synced send of the run, or the first queued one', () => {
    expect(noteTarget(synced(['s2']))).toBe('s2');
    expect(noteTarget(synced(['s1', 's2']))).toBe('s1');
    expect(noteTarget(queued)).toBe('s1');
  });

  it('has no target for a failed log, no outcome, or nothing accepted', () => {
    expect(noteTarget(base)).toBeNull();
    expect(noteTarget({ ...base, outcome: { status: 'failed' } } as unknown as TickRun)).toBeNull();
    expect(noteTarget(synced([]))).toBeNull();
  });

  it('shows "Add a note" collapsed, with no text area', () => {
    const html = renderToStaticMarkup(<NoteStep run={synced(['s1'])} userId="u1" />);
    expect(html).toContain('Add a note');
    expect(html).not.toContain('<textarea');
    expect(html).toContain('min-h-11');
  });

  it('renders nothing when there is no send to attach to', () => {
    expect(renderToStaticMarkup(<NoteStep run={base} userId="u1" />)).toBe('');
  });

  it('the open form has a 500 character text area, a counter and 44 px buttons, with no game wording', () => {
    const html = renderToStaticMarkup(<NoteForm initial="abc" onSave={() => {}} onCancel={() => {}} />);
    expect(html).toContain('<textarea');
    expect(html).toContain('maxLength="500"');
    expect(html).toContain('3/500');
    expect(html).toContain('Save note');
    expect(html).toContain('min-h-11');
    expect(html).not.toMatch(/\b(XP|territory|tier|holder)\b/i);
  });

  it('editing opens the saved text, and a saved note may be saved empty to clear it', () => {
    const html = renderToStaticMarkup(<NoteForm initial="old note" onSave={() => {}} onCancel={() => {}} />);
    expect(html).toContain('old note');
    expect(html).toContain('8/500');
    expect(canSave('', 'old note')).toBe(true);
    expect(canSave('   ', '')).toBe(false);
    expect(canSave('hi', '')).toBe(true);
  });

  it('shows a plain error line, keeping the text, when the save failed', () => {
    const html = renderToStaticMarkup(<NoteForm initial="keep me" failed onSave={() => {}} onCancel={() => {}} />);
    expect(html).toContain("Couldn&#x27;t save the note");
    expect(html).toContain('keep me');
    expect(renderToStaticMarkup(<NoteForm onSave={() => {}} onCancel={() => {}} />)).not.toContain('save the note');
  });

  it('saveNote is true once the queue holds the note (and asks it to flush), false when the write fails', async () => {
    const ok = { put: vi.fn(async () => {}), flush: vi.fn(async () => {}) };
    expect(await saveNote('u1', 's1', 'hi', ok)).toBe(true);
    expect(ok.put).toHaveBeenCalledWith('u1', 's1', 'hi');
    expect(ok.flush).toHaveBeenCalledWith('u1');
    const bad = { put: vi.fn(async () => { throw new Error('no idb'); }), flush: vi.fn(async () => {}) };
    expect(await saveNote('u1', 's1', 'hi', bad)).toBe(false);
    expect(bad.flush).not.toHaveBeenCalled();
  });
});
