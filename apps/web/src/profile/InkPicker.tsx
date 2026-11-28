// Your ink: the colour other climbers see you in on the map's Individual view. You always see yourself in indigo.
import { useQueryClient } from '@tanstack/react-query';
import { INKS, type InkId } from '@vekt/shared';
import { useState } from 'react';
import { ME_KEY } from '../session';
import { postInk } from './api';

export function InkPicker({ current }: { current: InkId }) {
  const qc = useQueryClient();
  const [checked, setChecked] = useState<InkId>(current);
  const [error, setError] = useState(false);

  async function pick(ink: InkId) {
    if (ink === checked) return;
    const before = checked;
    setChecked(ink);
    setError(false);
    try {
      await postInk(ink);
      await qc.invalidateQueries({ queryKey: ME_KEY });
    } catch {
      setChecked(before);
      setError(true);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="Your ink" className="flex flex-wrap gap-1">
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
      <p className="text-[15px] leading-[1.4] text-fg-muted">This is how other climbers see you on the map. You always see yourself in indigo.</p>
      {error && (
        <p role="alert" className="text-[15px] font-medium">
          Couldn't save. Try again.
        </p>
      )}
    </div>
  );
}
