// NAME IT: the FA holder names their Feature. The word filter's rejection is shown without saying which word matched.
import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { ApiError, postFaName } from '../session';
import { PROFILE_KEY } from './useProfile';

const MESSAGES: Record<string, string> = {
  name_not_allowed: 'THAT NAME IS NOT ALLOWED // TRY ANOTHER',
  invalid: "3–24 CHARACTERS // LETTERS, NUMBERS, SPACE . ' _ -",
  not_fa_holder: 'THE FA ON THIS CLIMB IS NOT YOURS',
  climb_not_found: 'THIS SET HAS ENDED // NAME LOCKED',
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
      setError(err instanceof ApiError ? (MESSAGES[err.code] ?? 'COULD NOT SAVE // TRY AGAIN') : 'SIGNAL LOST // TRY AGAIN');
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
          placeholder="FA NAME"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className="vekt-mono h-11 min-w-0 flex-1 rounded-none border border-r-0 border-fg bg-transparent px-3 text-[14px] tracking-[0.06em] text-fg uppercase placeholder:text-fg-muted"
        />
        <button
          type="submit"
          disabled={busy || name.trim().length < 3}
          className="vekt-press vekt-display h-11 shrink-0 bg-fg px-4 text-[15px] tracking-[0.04em] text-bg disabled:opacity-40"
        >
          NAME IT
        </button>
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" data-name-error className="vekt-mono flex items-center gap-2 text-[11px] tracking-[0.06em]">
          <span aria-hidden="true" className="inline-block size-2 shrink-0 bg-vermilion" />
          {error}
        </p>
      )}
    </form>
  );
}
