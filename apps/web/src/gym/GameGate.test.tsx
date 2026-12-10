import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { GameGate } from './GameGate';

let mockGameOn = true;
let mockPending = true;
vi.mock('./useGameOn', () => ({ useGameOn: () => mockGameOn }));
vi.mock('./useGymPayload', () => ({ useGymPayloadPending: () => mockPending }));
vi.mock('@tanstack/react-router', () => ({ Navigate: () => <i data-redirect /> }));

const html = () => renderToStaticMarkup(<GameGate>{<b data-board />}</GameGate>);

describe('GameGate', () => {
  it('shows nothing while the gym loads, so the board never flashes', () => {
    mockPending = true;
    mockGameOn = true;
    expect(html()).toBe('');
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
