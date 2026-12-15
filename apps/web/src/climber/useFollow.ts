// Follow / Following for one climber, shared by the climber page's toggle and the glass profile sheet's Follow.
// Optimistic: flips at once, reverts with an error if the worker refuses.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { follow, unfollow } from '../feed/api';
import { climberKey } from './api';

export function useFollow(id: string, following: boolean) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<boolean | null>(null);
  const [error, setError] = useState(false);
  const on = pending ?? following;

  async function toggle() {
    const next = !on;
    setPending(next);
    setError(false);
    try {
      await (next ? follow(id) : unfollow(id));
      await Promise.all([qc.invalidateQueries({ queryKey: climberKey(id) }), qc.invalidateQueries({ queryKey: ['feed'] })]);
    } catch {
      setError(true);
    } finally {
      setPending(null);
    }
  }

  return { on, busy: pending !== null, error, toggle };
}
