// Settings sheet, Map: pick lists pushed from its rows (one row per choice, a check on the one in use). Ink saves to the
// account like the old picker (profile/InkPicker.tsx); the log menu side and the beta accent are this device's.
import { useQueryClient } from '@tanstack/react-query';
import { INKS, type InkId } from '@vekt/shared';
import { useRef, useState } from 'react';
import { ACCENTS, useAccent } from '../design/accent';
import { BrandMark } from '../design/BrandMark';
import { haptics } from '../design/haptics';
import { SheetRow, SheetRows } from '../design/sheetKit';
import { usePetalSide, type PetalSide } from '../map/hold/petalSide';
import { postInk } from '../profile/api';
import { ME_KEY } from '../session';
import { GroupNote } from './rows';

export const inkName = (id: InkId): string => INKS.find((i) => i.id === id)?.name ?? id;
export const inkHex = (id: InkId): string => INKS.find((i) => i.id === id)?.hex ?? '#8C8A84';

/** A small dot of a colour, for a row's value. */
export const Swatch = ({ hex }: { hex: string }) => <span aria-hidden className="inline-block size-[14px] rounded-full align-[-2px] ring-1 ring-white/20" style={{ background: hex }} />;

export function InkPage({ current, save = postInk }: { current: InkId; save?: (ink: InkId) => Promise<void> }) {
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
    haptics.selectionChanged();
    try {
      await save(ink);
      if (request === latest.current) saved.current = ink;
      await qc.invalidateQueries({ queryKey: ME_KEY });
    } catch {
      if (request !== latest.current) return;
      setChecked(saved.current);
      setError(true);
    }
  }

  return (
    <div data-ink-page>
      <SheetRows>
        {INKS.map((ink) => (
          <div key={ink.id} data-ink={ink.id}>
            <SheetRow title={ink.name} value={<Swatch hex={ink.hex} />} checked={checked === ink.id} onTap={() => void pick(ink.id)} />
          </div>
        ))}
      </SheetRows>
      <GroupNote>This is how other climbers see you on the map. You always see yourself in indigo.</GroupNote>
      {error && <GroupNote alert>Couldn't save. Try again.</GroupNote>}
    </div>
  );
}

export const PETAL_SIDES: { side: PetalSide; label: string; short: string }[] = [
  { side: 'right', label: 'Opens right', short: 'Right' },
  { side: 'left', label: 'Opens left', short: 'Left' },
];

export function PetalPage() {
  const [side, setSide] = usePetalSide();
  return (
    <div>
      <SheetRows>
        {PETAL_SIDES.map(({ side: s, label }) => (
          <div key={s} data-petal-side={s}>
            <SheetRow
              title={label}
              checked={side === s}
              onTap={() => {
                if (side !== s) haptics.selectionChanged();
                setSide(s);
              }}
            />
          </div>
        ))}
      </SheetRows>
      <GroupNote>Hold a climb on the map to log it. The menu opens on this side.</GroupNote>
    </div>
  );
}

export function AccentPage() {
  const [accent, setAccent] = useAccent();
  return (
    <div>
      <SheetRows>
        {ACCENTS.map(({ accent: a, label }) => (
          <div key={a} data-accent-option={a}>
            <SheetRow
              title={label}
              checked={accent === a}
              onTap={() => {
                if (accent !== a) haptics.selectionChanged();
                setAccent(a);
              }}
            />
          </div>
        ))}
      </SheetRows>
      <GroupNote>Pink is VEKT’s own. Momentum is the amber from Momentum’s logo. Soft is a paler orange. Saved on this device.</GroupNote>
      {(accent === 'momentum' || accent === 'momentum-soft') && (
        <div className="mx-8 mt-5">
          <BrandMark className="h-14" />
        </div>
      )}
    </div>
  );
}
