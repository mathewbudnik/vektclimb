import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NoteForm, NoteStep, noteTarget } from './NoteStep';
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
});
