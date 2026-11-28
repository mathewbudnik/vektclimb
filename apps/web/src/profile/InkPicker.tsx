// An ink picker: your own (the colour other climbers see you in on the map's Individual view) or your crew's
// (its sections on the Crew Map). You always see yourself, and your crew, in indigo.
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { INKS, type InkId } from '@vekt/shared';
import { useRef, useState } from 'react';
import { ME_KEY } from '../session';
import { postInk } from './api';

const OWN_NOTE = 'This is how other climbers see you on the map. You always see yourself in indigo.';

type Props = {
  current: InkId;
  label?: string;
  note?: string;
  save?: (ink: InkId) => Promise<void>;
  /** Queries to refresh once the server has the new ink. */
  refresh?: QueryKey[];
};

export function InkPicker({ current, label = 'Your ink', note = OWN_NOTE, save = postInk, refresh = [ME_KEY] }: Props) {
  const qc = useQueryClient();
  const [checked, setChecked] = useState<InkId>(current);
  const [error, setError] = useState(false);
  const latest = useRef(0); // only the newest tap may roll back or show the error
  const saved = useRef<InkId>(current); // the last ink the server confirmed

  async function pick(ink: InkId) {
    if (ink === checked) return;
    const request = ++latest.current;
    setChecked(ink);
    setError(false);
    try {
      await save(ink);
      if (request === latest.current) saved.current = ink;
      await Promise.all(refresh.map((queryKey) => qc.invalidateQueries({ queryKey })));
    } catch {
      if (request !== latest.current) return;
      setChecked(saved.current);
      setError(true);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label={label} className="flex flex-wrap">
        {INKS.map((ink) => (
          <button
            key={ink.id}
            type="button"
            role="radio"
            aria-checked={checked === ink.id}
            aria-label={ink.name}
            title={ink.name}
            data-ink={ink.id}
            onClick={() => void pick(ink.id)}
            className="vekt-press grid size-11 place-items-center"
          >
            <span
              aria-hidden="true"
              className={`size-8 rounded-full ${checked === ink.id ? 'ring-2 ring-fg ring-offset-2 ring-offset-bg' : ''}`}
              style={{ background: ink.hex }}
            />
          </button>
        ))}
      </div>
      <p className="text-[15px] leading-[1.4] text-fg-muted">{note}</p>
      {error && (
        <p role="alert" className="text-[15px] font-medium">
          Couldn't save. Try again.
        </p>
      )}
    </div>
  );
}
