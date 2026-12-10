import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TickRun } from './TickMoment';

let mockGameOn = false;
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => mockGameOn }));
vi.mock('./NoteStep', () => ({ NoteStep: () => <i data-note-step /> }));
vi.mock('./RateStep', () => ({ RateStep: () => <i data-rate-step /> }));
vi.mock('./TagStep', () => ({ TagStep: () => <i data-tag-step />, ScoutResultLine: () => null }));

const { TagOnly, tagRunFor } = await import('./TagOnly');
const { ScoutResultLine } = await vi.importActual<typeof import('./TagStep')>('./TagStep');

const run = { id: 1, wallId: 'w', wallName: 'Wall 1', sends: 3, startedAt: 0 } as TickRun;

describe('the game-off tag step', () => {
  it('opens after a synced or queued log, not a failed one', () => {
    expect(tagRunFor(run, { status: 'synced', accepted: [], rejected: [] } as never)?.outcome?.status).toBe('synced');
    expect(tagRunFor(run, { status: 'queued' } as never)).not.toBeNull();
    expect(tagRunFor(run, { status: 'failed' } as never)).toBeNull();
  });

  it('shows the tag step and a Done button, no XP, helix or wall-change text', () => {
    const html = renderToStaticMarkup(<TagOnly run={{ ...run, outcome: { status: 'queued' } as never }} userId="u1" onDone={() => {}} />);
    expect(html).toContain('data-tag-step');
    expect(html).toContain('data-note-step');
    expect(html.indexOf('data-tag-step')).toBeLessThan(html.indexOf('data-note-step'));
    expect(html).toContain('data-rate-step');
    expect(html.indexOf('data-note-step')).toBeLessThan(html.indexOf('data-rate-step'));
    expect(html).toContain('Done');
    for (const t of ['XP', 'LV', 'No change', 'data-tick-tile']) expect(html).not.toContain(t);
  });

  it('the scout XP line hides with the game off and stays with it on', () => {
    mockGameOn = false;
    expect(renderToStaticMarkup(<ScoutResultLine paid={20} gameOn={false} />)).toBe('');
    expect(renderToStaticMarkup(<ScoutResultLine paid={20} gameOn />)).toContain('+20 XP: scout, accurate');
    expect(renderToStaticMarkup(<ScoutResultLine paid={5} gameOn />)).toContain('+5 XP scout');
  });
});
