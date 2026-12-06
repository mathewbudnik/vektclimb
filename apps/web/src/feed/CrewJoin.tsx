// Feed, Crew with no crew: the start and join forms, copied from the Crew screen's NoCrew and Entry (spec call 17).
import { useQueryClient } from '@tanstack/react-query';
import { CREW_MAX_MEMBERS } from '@vekt/shared';
import { useId, useState, type FormEvent } from 'react';
import { CREW_KEY } from '../crew/useCrew';
import { ApiError, createCrew, joinCrew, useRefreshMe } from '../session';
import { Lede } from '../screens/Stage';

const MESSAGES: Record<string, string> = {
  name_not_allowed: 'That name is not allowed. Try another.',
  invalid: 'A crew name is 3 to 24 characters and an invite code is 6.',
  invite_not_found: 'No crew has that code.',
  crew_full: `That crew is full, ${CREW_MAX_MEMBERS} of ${CREW_MAX_MEMBERS}.`,
  already_in_crew: 'You are already in a crew.',
  rate_limited: 'Too many tries. Wait an hour.',
};
const explain = (err: unknown) =>
  err instanceof ApiError ? (MESSAGES[err.code] ?? 'Could not save. Try again.') : 'No connection. Try again.';

/** One field and its action: the start and join forms. */
function Entry({ name, field, placeholder, action: verb, max, code, primary, onSubmit, ready }: {
  name: string; field: string; placeholder: string; action: string; max: number; code?: boolean; primary?: boolean;
  onSubmit: (value: string) => Promise<unknown>; ready: (v: string) => boolean;
}) {
  const qc = useQueryClient();
  const refreshMe = useRefreshMe();
  const id = useId();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit(value.trim());
      await Promise.all([qc.invalidateQueries({ queryKey: CREW_KEY }), qc.invalidateQueries({ queryKey: ['feed'] }), refreshMe()]);
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} aria-label={name} data-crew-form={name} className="flex flex-col gap-1">
      <h2 className="text-[17px] font-semibold">{name}</h2>
      <div className="flex items-center gap-4">
        <input
          id={id}
          value={value}
          onChange={(e) => setValue(code ? e.target.value.toUpperCase() : e.target.value)}
          maxLength={max}
          autoComplete="off"
          autoCapitalize={code ? 'characters' : 'off'}
          spellCheck={false}
          placeholder={placeholder}
          aria-label={field}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className={`h-11 min-w-0 flex-1 rounded-none border-0 border-b border-fg bg-transparent px-0 text-[17px] text-fg placeholder:text-fg-muted ${code ? 'tracking-[0.2em] uppercase placeholder:tracking-normal placeholder:normal-case' : ''}`}
        />
        <button type="submit" disabled={busy || !ready(value.trim())} className={`${primary ? 'vekt-cta' : 'vekt-chip'} shrink-0 text-[16px]`}>
          {verb}
        </button>
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" data-crew-error className="text-[15px] font-medium">
          {error}
        </p>
      )}
    </form>
  );
}

export function CrewJoin() {
  return (
    <div data-crew-join className="flex flex-col gap-4">
      <Lede>Hold walls together. Start a crew and pass on its code, or join with one a crewmate gave you.</Lede>
      <div className="flex flex-col gap-4 pt-2">
        <Entry name="Start a crew" field="Crew name" placeholder="Crew name" action="Create" max={24} primary onSubmit={createCrew} ready={(v) => v.length >= 3} />
        <Entry name="Join with a code" field="Invite code" placeholder="6-character code" action="Join" max={6} code onSubmit={joinCrew} ready={(v) => v.length === 6} />
      </div>
    </div>
  );
}
