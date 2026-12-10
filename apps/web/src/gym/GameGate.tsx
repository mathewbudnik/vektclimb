import { Navigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useGameOn } from './useGameOn';
import { useGymPayloadPending } from './useGymPayload';

/** A screen that exists only where the territory game is on. Nothing until the gym has loaded (useGameOn says on while loading), then the screen or a redirect to the map. */
export function GameGate({ children }: { children: ReactNode }) {
  const pending = useGymPayloadPending();
  const gameOn = useGameOn();
  if (pending) return null;
  return gameOn ? children : <Navigate to="/" replace />;
}
