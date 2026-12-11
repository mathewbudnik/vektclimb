// /admin/reports: the owner's review page (spec C1 §4). A plain tool, not a game screen. Anyone not on the
// server's owner list sees the same page an unknown address shows.
import type { AdminAction, AdminReports, ClimbReportReason, MissingClimbReason, ReportReason, ReportTarget } from '@vekt/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Frame } from '../design/Frame';
import { apiUrl } from '../beta/useBeta';
import { fetchAdminReports, resolveReport } from '../safety/api';
import { BackButton, action } from './Settings';

const KEY = ['admin-reports'] as const;

const REASON: Record<ReportReason | ClimbReportReason | MissingClimbReason, string> = {
  spam: 'Spam',
  harassment: 'Harassment or bullying',
  hate: 'Hate',
  sexual: 'Sexual content',
  violence: 'Violence or threats',
  impersonation: 'Impersonation',
  other: 'Something else',
  loose_hold: 'Loose or spinning hold',
  broken_hold: 'Broken hold',
  safety: 'Safety problem',
  wrong_info: 'Wrong grade or colour',
  missing_climb: 'Not in the app',
};
const TYPE: Record<ReportTarget, string> = { player: 'Player name', crew: 'Crew name', fa: 'FA name', comment: 'Comment', clip: 'Beta video', climb: 'Climb', climb_comment: 'Climb comment', list: 'List name', gym_post: 'Gym post', missing_climb: 'Missing climb', spray_problem: 'Spray problem', spray_comment: 'Spray comment', spray_list: 'Spray list name' };
const ACTIONS: { id: AdminAction; label: string }[] = [
  { id: 'keep', label: 'Keep' },
  { id: 'remove', label: 'Remove' },
  { id: 'suspend7', label: 'Suspend 7 days' },
  { id: 'suspend_forever', label: 'Suspend for good' },
];

/** A climb's condition is only read, so the one action is marking it seen. */
const CLIMB_ACTIONS: { id: AdminAction; label: string }[] = [{ id: 'keep', label: 'Seen' }];

const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

type Item = AdminReports['items'][number];

function ItemCard({ item }: { item: Item }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');

  async function run(a: AdminAction) {
    setBusy(true);
    setError('');
    try {
      await resolveReport(item.targetType, item.targetId, a);
      await qc.invalidateQueries({ queryKey: KEY });
    } catch {
      setError('Couldn’t save. Try again.');
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-col gap-3 border-t border-hair-strong pt-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-[20px] leading-[1.2] font-bold break-all">{item.label || '(gone)'}</h2>
        <span className="text-[14px] text-fg-muted">{TYPE[item.targetType]}</span>
        {item.held && <span className="rounded-full border border-fg px-2 text-[13px] font-semibold">Hidden</span>}
      </div>
      {item.mediaUrl && (
        <a href={apiUrl(item.mediaUrl)} target="_blank" rel="noopener" className={action}>
          Open clip
        </a>
      )}
      <ul className="flex flex-col gap-2">
        {item.reports.map((r, i) => (
          <li key={i} className="flex flex-col text-[15px] leading-[1.4]">
            <span>
              <span className="font-semibold">{REASON[r.reason]}</span>
              <span className="text-fg-muted"> · {when(r.at)}</span>
            </span>
            {r.note && <span className="break-words">“{r.note}”</span>}
          </li>
        ))}
        {item.reports.length === 0 && <li className="text-[15px] text-fg-muted">No reports left.</li>}
      </ul>
      {confirming ? (
        <div className="flex flex-col gap-1">
          <p className="text-[15px] font-medium">Suspend for good? They can’t pick a name again.</p>
          <div className="flex flex-wrap gap-x-5">
            <button type="button" disabled={busy} onClick={() => void run('suspend_forever')} className={action}>
              Yes, suspend for good
            </button>
            <button type="button" disabled={busy} onClick={() => setConfirming(false)} className={action}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-x-5">
          {(item.targetType === 'climb' || item.targetType === 'missing_climb' ? CLIMB_ACTIONS : ACTIONS).map((a) => (
            <button
              key={a.id}
              type="button"
              disabled={busy}
              onClick={() => (a.id === 'suspend_forever' ? setConfirming(true) : void run(a.id))}
              className={action}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
      <p role="alert" className="min-h-5 text-[15px] font-medium">
        {error}
      </p>
    </li>
  );
}

export function AdminReportsScreen() {
  const q = useQuery({ queryKey: KEY, queryFn: fetchAdminReports, retry: false });

  if (q.data === null) {
    return (
      <Frame title="Not found">
        <div className="flex flex-col gap-3 px-4 py-6 lg:px-8 lg:py-10">
          <p className="max-w-[34ch] text-[17px] leading-[1.4]">This address isn’t part of VEKT.</p>
          <Link to="/" className={action}>
            Open the map
          </Link>
        </div>
      </Frame>
    );
  }

  let body;
  if (q.isPending) body = <p className="text-[14px] text-fg-muted" aria-busy="true">Loading reports</p>;
  else if (q.isError)
    body = (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-[20px] leading-[1.2] font-bold">Could not load reports.</p>
        <button type="button" onClick={() => void q.refetch()} className={action}>
          Try again
        </button>
      </div>
    );
  else if (q.data.items.length === 0) body = <p className="text-[17px] leading-[1.4]">Nothing to review.</p>;
  else
    body = (
      <ul className="flex flex-col gap-6">
        {q.data.items.map((item) => (
          <ItemCard key={`${item.targetType}:${item.targetId}`} item={item} />
        ))}
      </ul>
    );

  const count = q.data?.items.length;
  return (
    <Frame title={count == null ? 'Reports' : `Reports (${count})`} back={<BackButton />}>
      <div className="flex flex-col gap-6 px-4 py-6 lg:max-w-[720px] lg:px-8 lg:py-10">{body}</div>
    </Frame>
  );
}
