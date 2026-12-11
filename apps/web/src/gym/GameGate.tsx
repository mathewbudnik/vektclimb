import { Navigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { InboxBell } from '../inbox/InboxBell';
import { useGameOn } from './useGameOn';
import { useGymPayloadPending } from './useGymPayload';

/** A screen that exists only where the territory game is on. A loading line until the gym has loaded (useGameOn says off while loading), then the screen or a redirect to the map. Offline with no saved gym nothing is loading and the game counts as off, so it redirects to the map. */
export function GameGate({ children }: { children: ReactNode }) {
  const pending = useGymPayloadPending();
  const gameOn = useGameOn();
  if (pending) {
    return (
      <Frame title="Divisions" action={<InboxBell />}>
        <p className="px-4 text-[15px] text-fg-muted" aria-busy>
          Loading the league.
        </p>
      </Frame>
    );
  }
  return gameOn ? children : <Navigate to="/" replace />;
}
