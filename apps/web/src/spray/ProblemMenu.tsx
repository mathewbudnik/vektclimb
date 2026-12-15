// The ⋯ of a problem page: the dim switch and what the marks mean, then edit, delete, hide (gym staff), benchmark and report.
// `ProblemMenuBody` is pure (tests render it).
import { roleCounts, type SprayProblem } from '@vekt/shared';
import { useState } from 'react';
import { pill } from '../design/pill';
import { SpraySheet } from './SpraySheet';
import { ReportSheet } from '../safety/ReportSheet';
import { FOCUS_RING } from './chipStyle';
import { benchmarkWord } from './listsCopy';
import { MenuRows, type MenuRow } from './OverflowMenu';
import { Legend } from './ProblemLayer';
import { hasSends, needsConnection, roleSummaryText, stillSaving } from './problemsCopy';

const BTN = `${pill} ${FOCUS_RING}`;

type BodyProps = {
  p: SprayProblem;
  dim: boolean;
  /** Undefined until the lists have loaded: no Benchmark row yet. */
  lists: { benchmark: boolean; canBenchmark: boolean } | undefined;
  busy: boolean;
  offline: boolean;
  go: (href: string) => void;
  onDim: (on: boolean) => void;
  onBenchmark: (on: boolean) => void;
  onHide: (hidden: boolean) => void;
  onDelete: () => void;
  onReport: () => void;
};

export function ProblemMenuBody({ p, dim, lists, busy, offline, go, onDim, onBenchmark, onHide, onDelete, onReport }: BodyProps) {
  // Hide and Benchmark say why they can't be used rather than doing nothing on a tap.
  const why = offline ? needsConnection : busy ? stillSaving : undefined;
  const rows: MenuRow[] = [
    ...(p.canEdit && !(p.own && p.hidden) ? [{ key: 'edit', label: 'Edit', href: `/spray/problem/${encodeURIComponent(p.id)}/edit` }] : []),
    ...(p.canDelete ? [{ key: 'delete', label: 'Delete', onSelect: onDelete }] : []),
    ...(p.canHide ? [{ key: 'hide', label: p.hidden ? 'Show again' : 'Hide', note: why, disabled: why !== undefined, onSelect: () => !why && onHide(!p.hidden) }] : []),
    ...(lists?.canBenchmark ? [{ key: 'benchmark', label: benchmarkWord, pressed: lists.benchmark, note: [lists.benchmark ? (why ? 'On.' : 'On') : '', why ?? ''].join(' ').trim() || undefined, disabled: why !== undefined, onSelect: () => !why && onBenchmark(!lists.benchmark) }] : []),
    ...(!p.own ? [{ key: 'report', label: 'Report', onSelect: onReport }] : []),
  ];
  return (
    <div className="flex flex-col pb-2">
      <button type="button" role="switch" aria-checked={dim} onClick={() => onDim(!dim)} className={`vekt-press flex min-h-[52px] items-center justify-between gap-3 border-t border-hair text-left text-[16px] font-medium ${FOCUS_RING}`}>
        Dim the wall
        <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full ring-1 ring-inset ring-hair-strong ${dim ? 'bg-fg' : 'bg-bg'}`}>
          <span className={`absolute top-0.5 left-0.5 size-5 rounded-full shadow-[0_1px_3px_rgb(0_0_0/0.3)] motion-safe:transition-transform motion-safe:duration-100 ${dim ? 'translate-x-4 bg-bg' : 'bg-fg'}`} />
        </span>
      </button>
      <div className="-mx-4 border-t border-hair pt-2 pb-3">
        <Legend />
        <p className="px-4 text-[13px] text-fg-muted">{roleSummaryText(roleCounts(p.holds.map((h) => ({ r: h.role }))))}</p>
      </div>
      <MenuRows rows={rows} go={go} />
      {p.own && !p.canDelete && <p data-has-sends className="border-t border-hair pt-3 text-[15px] leading-[1.4] text-fg-muted">{hasSends}</p>}
    </div>
  );
}

/** The sheet, with its own delete question and report step. */
export function ProblemMenu({ onClose, onDelete, ...body }: Omit<BodyProps, 'onDelete' | 'onReport'> & { onClose: () => void; onDelete: () => void }) {
  const [step, setStep] = useState<'menu' | 'delete' | 'report'>('menu');
  const { p, go } = body;
  if (step === 'report')
    return (
      <SpraySheet detent="full" title="Report problem" onClose={onClose}>
        <ReportSheet target={{ type: 'spray_problem', id: p.id }} onDone={onClose} onSent={() => go(`/spray/${encodeURIComponent(p.wall.id)}`)} />
      </SpraySheet>
    );
  return (
    <SpraySheet title={p.name} onClose={onClose}>
      {step === 'delete' ? (
        <div role="alert" className="flex flex-col items-start gap-2 pb-2">
          <p className="text-[15px] leading-[1.4]">Delete this problem? It will be taken off the wall for everyone.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onDelete} className={BTN}>Delete</button>
            <button type="button" onClick={() => setStep('menu')} className={BTN}>Cancel</button>
          </div>
        </div>
      ) : (
        <ProblemMenuBody {...body} onDelete={() => setStep('delete')} onReport={() => setStep('report')} />
      )}
    </SpraySheet>
  );
}
