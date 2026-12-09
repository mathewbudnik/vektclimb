// Round 4 (track W): in the finish sheet of a climb you hold, swap its grade or colour with another climb of the day, or change its pair.
// The day comes from the board's cached read (only its date is taken here); nothing renders when no cached day holds the climb's set.
// When a swap or change lands its sheet closes and `onDone` tells the finish sheet, which stays open.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { SetterClimb, SetterDay } from '@vekt/shared';
import { pill } from '../../design/pill';
import { ChangePairSheet } from './ChangePairSheet';
import { SwapSheet } from './SwapSheet';
import { dateOfSet } from './swaps';

type Props = { slug: string; climb: SetterClimb; onDone: () => void };

export function SwapButton({ slug, climb, onDone }: Props) {
  const qc = useQueryClient();
  const [open, setOpen] = useState<'swap' | 'change' | null>(null);
  const days = qc
    .getQueriesData<SetterDay>({ queryKey: ['setter', 'day', slug] })
    .map(([, d]) => d)
    .filter((d): d is SetterDay => d != null);
  const date = dateOfSet(days, climb.setId);
  if (!date) return null;

  const close = () => setOpen(null);
  const done = () => {
    close();
    onDone();
  };
  return (
    <div className="flex gap-2">
      <button type="button" className={`${pill} flex-1`} onClick={() => setOpen('swap')}>
        Swap
      </button>
      <button type="button" className={`${pill} flex-1`} onClick={() => setOpen('change')}>
        Change
      </button>
      {open === 'swap' && <SwapSheet slug={slug} date={date} climb={climb} onClose={close} onDone={done} />}
      {open === 'change' && <ChangePairSheet slug={slug} date={date} climb={climb} onClose={close} onDone={done} />}
    </div>
  );
}
