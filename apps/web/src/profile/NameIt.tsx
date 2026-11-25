// Name it: the FA holder names their Feature. The word filter's rejection is shown without saying which word matched.
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { ApiError, postFaName } from '../session';
import { PROFILE_KEY } from './useProfile';

const MESSAGES: Record<string, string> = {
  name_not_allowed: 'That name is not allowed. Try another.',
  invalid: "Use 3 to 24 characters: letters, numbers, space and . ' _ -",
  not_fa_holder: 'The first ascent on this climb is not yours.',
  climb_not_found: 'This set has ended, so the name is locked.',
};

export function NameIt({ climbId, label }: { climbId: string; label: string }) {
  const qc = useQueryClient();
  const id = useId();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await postFaName(climbId, name.trim());
      await Promise.all([qc.invalidateQueries({ queryKey: PROFILE_KEY }), qc.invalidateQueries({ queryKey: ['gym'] })]);
    } catch (err) {
      setError(err instanceof ApiError ? (MESSAGES[err.code] ?? "Couldn't save the name. Try again.") : "Couldn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label={`Name ${label}`} data-name-it className="flex flex-col gap-1.5">
      <div className="flex">
        <label htmlFor={id} className="sr-only">
          Name for {label}
        </label>
        <input
          id={id}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={24}
          autoComplete="off"
          spellCheck={false}
          placeholder="Name this feature"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className="h-11 min-w-0 flex-1 rounded-none border-b border-fg bg-transparent px-1 text-[15px] text-fg placeholder:text-fg-muted"
        />
        <button
          type="submit"
          disabled={busy || name.trim().length < 3}
          className="vekt-press inline-flex h-11 shrink-0 items-center px-3 text-[15px] font-medium underline underline-offset-4 disabled:no-underline disabled:opacity-40"
        >
          Name it
        </button>
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" data-name-error className="text-[15px] text-[var(--ink-vermilion-text)]">
          {error}
        </p>
      )}
    </form>
  );
}
