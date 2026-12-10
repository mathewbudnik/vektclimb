// The setup list at the top of the Feed for a new account: four steps that tick as the climber does them.
// The card is router-free (links go through `go`); the wrapper holds the query and the two actions.
import { useQueryClient } from '@tanstack/react-query';
import type { Checklist as ChecklistData } from '@vekt/shared';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { API_BASE, isNative } from '../native/platform';
import { FOCUS, MUTED, TEXT_BUTTON } from '../lists/styles';
import { hideAction, inviteAction, inviteUrl, useChecklist } from './checklistApi';
import { ShareNote, useShare } from './ShareNote';

const ROW = 'flex min-h-14 w-full items-center gap-3 border-t border-hair px-4 text-left text-[15px]';
const OPEN_ROW = `vekt-press ${ROW} ${FOCUS}`;

type Step = keyof ChecklistData['done'];
const LABELS: readonly { step: Step; label: string }[] = [
  { step: 'notifications', label: 'Turn on notifications' },
  { step: 'follow', label: 'Follow a friend' },
  { step: 'climb', label: 'Log your first climb' },
  { step: 'invite', label: 'Invite a friend' },
];

export const doneCount = (done: ChecklistData['done']): number => Object.values(done).filter(Boolean).length;

type CardProps = {
  data: ChecklistData | null | undefined;
  busy: boolean;
  error: string;
  note: ComponentProps<typeof ShareNote>['note'];
  onHide: () => void;
  onFollow: () => void;
  onInvite: () => void;
  go: (href: string) => void;
};

const Ring = () => <span aria-hidden="true" className="size-5 shrink-0 rounded-full border-2 border-hair-strong" />;

export function ChecklistCard({ data, busy, error, note, onHide, onFollow, onInvite, go }: CardProps) {
  if (!data?.show) return null;
  const open = (step: Step, label: string): ReactNode => {
    const inner = (
      <>
        <Ring />
        <span>{label}</span>
      </>
    );
    if (step === 'notifications' || step === 'climb') {
      const href = step === 'notifications' ? '/settings' : '/';
      return (
        <a
          href={href}
          className={OPEN_ROW}
          onClick={(e) => {
            e.preventDefault();
            go(href);
          }}
        >
          {inner}
        </a>
      );
    }
    return (
      <button type="button" disabled={busy} onClick={step === 'follow' ? onFollow : onInvite} className={`${OPEN_ROW} disabled:opacity-50`}>
        {inner}
      </button>
    );
  };

  return (
    <section data-checklist aria-labelledby="checklist-heading" className="flex flex-col border-b-8 border-tile">
      <div className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="flex flex-col py-1.5">
          <h2 id="checklist-heading" className="text-[17px] font-semibold">
            Get set up
          </h2>
          <p className={MUTED}>{doneCount(data.done)} of 4 done</p>
        </div>
        <button type="button" disabled={busy} aria-label="Hide the setup list" onClick={onHide} className={`${TEXT_BUTTON} -mr-2 disabled:opacity-50`}>
          Hide
        </button>
      </div>
      <p role="alert" className={error ? 'px-4 pb-2 text-[15px] font-medium' : 'sr-only'}>
        {error}
      </p>
      <ul className="mt-1 flex flex-col">
        {LABELS.map(({ step, label }) => (
          <li key={step} data-step={step} data-done={data.done[step]}>
            {data.done[step] ? (
              <div className={`${ROW} text-fg-muted`}>
                <RemixIcon name="check" className="size-5 shrink-0" />
                <span>{label}</span>
              </div>
            ) : (
              open(step, label)
            )}
            {step === 'invite' && <ShareNote note={note} label="Invite link" />}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Checklist({ meId, showName, onFollow, go }: { meId: string; showName: boolean; onFollow: () => void; go: (href: string) => void }) {
  const qc = useQueryClient();
  const q = useChecklist(true);
  const { note, share } = useShare();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (job: () => Promise<string>) => {
    setBusy(true);
    setError('');
    try {
      setError(await job());
    } finally {
      setBusy(false);
    }
  };

  return (
    <ChecklistCard
      data={q.data}
      busy={busy}
      error={error}
      note={note}
      onHide={() => void run(() => hideAction(qc))}
      onFollow={onFollow}
      onInvite={() => void run(() => inviteAction(qc, share, inviteUrl(meId, showName, { native: isNative(), origin: location.origin, apiBase: API_BASE })))}
      go={go}
    />
  );
}
