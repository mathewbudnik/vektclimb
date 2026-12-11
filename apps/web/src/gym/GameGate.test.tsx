import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { GameGate } from './GameGate';

let mockGameOn = true;
let mockPending = true;
vi.mock('./useGameOn', () => ({ useGameOn: () => mockGameOn }));
vi.mock('./useGymPayload', () => ({ useGymPayloadPending: () => mockPending }));
vi.mock('@tanstack/react-router', () => ({ Navigate: () => <i data-redirect /> }));
vi.mock('../design/Frame', () => ({ Frame: ({ title, children }: { title: string; children: unknown }) => <section data-frame={title}>{children as never}</section> }));
vi.mock('../inbox/InboxBell', () => ({ InboxBell: () => null }));

const html = () => renderToStaticMarkup(<GameGate>{<b data-board />}</GameGate>);

describe('GameGate', () => {
  it('shows a loading line in the Divisions frame while the gym loads, so the board never flashes', () => {
    mockPending = true;
    mockGameOn = true;
    const out = html();
    expect(out).toContain('data-frame="Divisions"');
    expect(out).toContain('Loading');
    expect(out).toContain('aria-busy="true"');
    expect(out).not.toContain('data-board');
    expect(out).not.toContain('data-redirect');
  });

  it('shows the board once the gym is in and the game is on', () => {
    mockPending = false;
    mockGameOn = true;
    expect(html()).toContain('data-board');
  });

  it('redirects once the gym is in and the game is off', () => {
    mockPending = false;
    mockGameOn = false;
    const out = html();
    expect(out).toContain('data-redirect');
    expect(out).not.toContain('data-board');
  });
});
