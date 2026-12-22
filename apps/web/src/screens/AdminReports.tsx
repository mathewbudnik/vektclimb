// /admin/reports: the owner's review page (spec C1 §4). A plain tool, not a game screen: each reported thing is a group of
// the sheet kit's rows (what it is, then each report), with its actions as glass capsules under it; map-first, the ones
// that take something away are red and a clip is the kit's link row (with the switch off, as before). Anyone not on the
// server's owner list sees the same page an unknown address shows.
import type { AdminAction, AdminReports, ClimbReportReason, MissingClimbReason, ReportReason, ReportTarget } from '@vekt/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';
import { SheetRows } from '../design/sheetKit';
import { apiUrl } from '../beta/useBeta';
import { mapFirstOn } from '../map/mapFirst';
import { NotFoundPage } from '../missing/NotFoundPage';
import { fetchAdminReports, resolveReport } from '../safety/api';
import { PlainPage } from '../settings/PlainPage';
import { LinkRow } from '../settings/rows';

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
  wrong_info: 'Wrong grade or color',
  missing_climb: 'Not in the app',
};
const TYPE: Record<ReportTarget, string> = { player: 'Player name', crew: 'Crew name', fa: 'FA name', comment: 'Comment', clip: 'Beta video', climb: 'Climb', climb_comment: 'Climb comment', list: 'List name', gym_post: 'Gym post', missing_climb: 'Missing climb', spray_problem: 'Spray problem', spray_comment: 'Spray comment', spray_list: 'Spray list name' };
/** `danger`: the action takes something away (the thing, or the player's name), so it is red. */
const ACTIONS: { id: AdminAction; label: string; danger?: true }[] = [
  { id: 'keep', label: 'Keep' },
  { id: 'remove', label: 'Remove', danger: true },
  { id: 'suspend7', label: 'Suspend 7 days', danger: true },
  { id: 'suspend_forever', label: 'Suspend for good', danger: true },
];

/** A climb's condition is only read, so the one action is marking it seen. */
const CLIMB_ACTIONS: { id: AdminAction; label: string; danger?: true }[] = [{ id: 'keep', label: 'Seen' }];

const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

type Item = AdminReports['items'][number];

function Act({ children, busy, danger = false, onTap }: { children: string; busy: boolean; danger?: boolean; onTap: () => void }) {
  return (
    <GlassButton shape="capsule" radius={20} disabled={busy} onClick={onTap} className="h-10 justify-center px-4 text-[14px] font-semibold disabled:opacity-50">
      {/* The red of a destructive action (settings/rows.tsx FillButton's danger). On the label: glass.css sets the button's colour. */}
      {danger ? <span className="text-[#FF6961]">{children}</span> : children}
    </GlassButton>
  );
}

function ItemCard({ item }: { item: Item }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const mapFirst = mapFirstOn();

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
    <li className="flex flex-col gap-3">
      <SheetRows className="mx-0! mt-0!">
        <div className="flex min-h-[54px] items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] leading-[1.3] font-semibold break-all">{item.label || '(gone)'}</h2>
            <p className="type-caption text-fg-muted">{TYPE[item.targetType]}</p>
          </div>
          {item.held && <span className="type-label shrink-0 rounded-full bg-white/[0.1] px-2.5 py-1">Hidden</span>}
        </div>
        {item.mediaUrl &&
          (mapFirst ? (
            <LinkRow title="Open clip" href={apiUrl(item.mediaUrl)} external data="clip" />
          ) : (
            <a href={apiUrl(item.mediaUrl)} target="_blank" rel="noopener" className="flex h-[46px] items-center gap-2 px-4 text-[16px] text-[var(--select)]">
              Open clip
              <RemixIcon name="externalLink" className="size-4" />
            </a>
          ))}
        {/* No box of its own, so each report is a row of the group, with the group's line above it. */}
        <ul className="contents">
          {item.reports.map((r, i) => (
            <li key={i} className="flex flex-col gap-0.5 border-t border-white/[0.08] px-4 py-2.5 text-[15px] leading-[1.4]">
              <span>
                <span className="font-semibold">{REASON[r.reason]}</span>
                <span className="text-fg-muted"> · {when(r.at)}</span>
              </span>
              {r.note && <span className="break-words text-[#D9D8DE]">“{r.note}”</span>}
            </li>
          ))}
          {item.reports.length === 0 && <li className="border-t border-white/[0.08] px-4 py-2.5 text-[15px] text-fg-muted">No reports left.</li>}
        </ul>
      </SheetRows>
      {confirming ? (
        <div className="flex flex-col gap-2 px-1">
          <p className="text-[15px] font-medium">Suspend for good? They can’t pick a name again.</p>
          <div className="flex flex-wrap gap-2">
            <Act busy={busy} danger={mapFirst} onTap={() => void run('suspend_forever')}>
              Yes, suspend for good
            </Act>
            <Act busy={busy} onTap={() => setConfirming(false)}>
              Cancel
            </Act>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 px-1">
          {(item.targetType === 'climb' || item.targetType === 'missing_climb' ? CLIMB_ACTIONS : ACTIONS).map((a) => (
            <Act key={a.id} busy={busy} danger={mapFirst && a.danger} onTap={() => (a.id === 'suspend_forever' ? setConfirming(true) : void run(a.id))}>
              {a.label}
            </Act>
          ))}
        </div>
      )}
      <p role="alert" className="min-h-5 px-1 text-[15px] font-medium">
        {error}
      </p>
    </li>
  );
}

export function AdminReportsScreen() {
  const q = useQuery({ queryKey: KEY, queryFn: fetchAdminReports, retry: false });

  if (q.data === null) return <NotFoundPage />;

  let body;
  if (q.isPending)
    body = (
      <p className="type-body text-fg-muted" aria-busy="true">
        Loading reports
      </p>
    );
  else if (q.isError)
    body = (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="type-body font-semibold">Could not load reports.</p>
        <GlassButton shape="capsule" radius={22} onClick={() => void q.refetch()} className="h-11 justify-center px-5 text-[15px] font-semibold">
          Try again
        </GlassButton>
      </div>
    );
  else if (q.data.items.length === 0) body = <p className="type-body">Nothing to review.</p>;
  else
    body = (
      <ul className="flex flex-col gap-7">
        {q.data.items.map((item) => (
          <ItemCard key={`${item.targetType}:${item.targetId}`} item={item} />
        ))}
      </ul>
    );

  const count = q.data?.items.length;
  return <PlainPage title={count == null ? 'Reports' : `Reports (${count})`}>{body}</PlainPage>;
}
