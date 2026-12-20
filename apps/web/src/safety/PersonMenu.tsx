// The "…" next to a person, crew or FA name (spec C1 §4): a sheet with Report, and Block for a player.
// It is never offered on yourself, your own crew or an FA you named, nor on an "A climber" stranger:
// there's nobody nameable there to act on. Nothing here tells the other person anything.
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BlockForm } from '../climbsheet/forms';
import { CREW_KEY, useCrew } from '../crew/useCrew';
import { HOUSE_CURVE } from '../design/curves';
import { GlassMenu, boxOf } from '../design/GlassMenu';
import { RemixIcon } from '../design/remixIcons';
import { INBOX_KEY } from '../inbox/useInbox';
import { mapFirstOn } from '../map/mapFirst';
import { useProfile } from '../profile/useProfile';
import { useMe } from '../session';
import { LEAGUE_KEY } from '../stack/useLeague';
import { BLOCKS_KEY, blockPlayer } from './api';
import { ReportSheet, SHEET_ACTION, SHEET_ROW } from './ReportSheet';
import { HIDDEN_CREW, HIDDEN_NAME, useMyReports } from './useNameFor';

type Target = { type: 'player' | 'crew' | 'fa' | 'clip'; id: string };

/** The "…" for a player. `name` is the name as you see it (after useNameFor). `onChanged` runs after a report or a block. */
/** Row labels for screens that need more specific words (the session page says "Report climber"). */
type Labels = { report?: string };

export function PersonMenu({ userId, name, className, onChanged, labels }: { userId: string; name: string; className?: string; onChanged?: () => void; labels?: Labels }) {
  const me = useMe().data ?? null;
  const crew = useCrew(me?.crewId != null).data?.members ?? [];
  const reported = useMyReports(me?.profileComplete === true).player.has(userId);
  const crewmate = crew.some((m) => m.userId === userId && !m.you);
  // "A climber" you made by reporting them keeps the menu, so you can still block them; anyone else's doesn't.
  const offered = me !== null && userId !== me.id && (name !== HIDDEN_NAME || crewmate || reported);
  return <Menu offered={offered} target={{ type: 'player', id: userId }} name={name} reported={reported} className={className} onChanged={onChanged} labels={labels} />;
}

/** The "…" for a crew name, an FA name or someone else's beta clip: Report only, and gone once you've reported it. */
export function ReportMenu({ target, name, className }: { target: { type: 'crew' | 'fa' | 'clip'; id: string }; name: string; className?: string }) {
  const me = useMe().data ?? null;
  const complete = me?.profileComplete === true;
  const profile = useProfile(target.type === 'fa' && complete);
  const reported = useMyReports(complete)[target.type].has(target.id);
  // An FA you named: unknown while your profile loads. Without a finished profile you can't have named one.
  // A clip: the caller offers this only on someone else's.
  const yours =
    target.type === 'clip'
      ? false
      : target.type === 'crew'
        ? me?.crewId === target.id
        : complete && !profile.isError && (profile.data === undefined || profile.data.faNames.some((f) => f.climbId === target.id));
  // A held crew reads "A crew": nothing nameable there to report.
  const hidden = target.type === 'crew' && name === HIDDEN_CREW;
  return <Menu offered={me !== null && !yours && !hidden && !reported} target={target} name={name} reported={false} className={className} />;
}

type MenuProps = { offered: boolean; target: Target; name: string; reported: boolean; className?: string; onChanged?: () => void; labels?: Labels };

function Menu({ offered, target, name, reported, className = '', onChanged, labels }: MenuProps) {
  // Map-first: the ⋮ is the kit's small pop-up, and a sheet comes up only for the step picked (owner 2026-12-20).
  const [glass] = useState(mapFirstOn);
  const [at, setAt] = useState<HTMLElement | null>(null);
  const [step, setStep] = useState<Step>('menu');
  // The name at the moment of opening: a report turns it to "A climber" while the sheet is still up.
  const [openAs, setOpenAs] = useState<string | null>(null);
  if (!offered && openAs === null) return null;
  return (
    <>
      {offered && (
        <button
          type="button"
          aria-label={`More for ${name}`}
          aria-haspopup={glass ? 'menu' : 'dialog'}
          data-person-menu
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (glass) setAt(e.currentTarget);
            else setOpenAs(name);
          }}
          className={`vekt-press grid size-11 shrink-0 place-items-center text-fg-muted ${className}`}
        >
          <RemixIcon name="dotsThree" className="size-5" />
        </button>
      )}
      <AnimatePresence>
        {at && (
          <GlassMenu
            from={boxOf(at)}
            align="right"
            label={name}
            width={220}
            groups={[
              [
                reported ? { id: 'reported', label: 'Reported', icon: 'check' } : { id: 'report', label: labels?.report ?? 'Report', icon: 'flag' },
                ...(target.type === 'player' ? [{ id: 'block', label: 'Block', icon: 'forbid' as const }] : []),
              ],
            ]}
            onPick={(id) => {
              setAt(null);
              if (id === 'reported') return;
              setStep(id as Step);
              setOpenAs(name);
            }}
            onClose={() => {
              setAt(null);
              at.focus();
            }}
          />
        )}
      </AnimatePresence>
      {openAs !== null && <ActionSheet start={step} target={target} name={openAs} reported={reported} onChanged={onChanged} labels={labels} onClose={() => setOpenAs(null)} />}
    </>
  );
}

type Step = 'menu' | 'report' | 'block';

type SheetProps = { start: Step; target: Target; name: string; reported: boolean; onClose: () => void; onChanged?: () => void; labels?: Labels };

function ActionSheet({ start, target, name, reported, onClose, onChanged, labels }: SheetProps) {
  const [step, setStep] = useState<Step>(start);
  const player = target.type === 'player';

  const title = step === 'block' ? `Block ${name}?` : step === 'report' ? `Report ${name}` : name;
  return (
    <Sheet title={title} onClose={onClose}>
      {step === 'menu' && (
        <div className="flex flex-col border-b border-hair">
          {reported ? (
            <p data-reported className={`${SHEET_ROW} font-normal text-fg-muted`}>
              Reported
            </p>
          ) : (
            <button type="button" onClick={() => setStep('report')} className={SHEET_ROW}>
              {labels?.report ?? 'Report'}
            </button>
          )}
          {player && (
            <button type="button" onClick={() => setStep('block')} className={SHEET_ROW}>
              Block
            </button>
          )}
        </div>
      )}
      {step === 'report' && <ReportSheet target={target} onDone={onClose} onSent={onChanged} onBlock={player ? () => setStep('block') : undefined} />}
      {step === 'block' && (
        <BlockStep
          userId={target.id}
          onBlocked={() => {
            onChanged?.();
            onClose();
          }}
          onCancel={onClose}
        />
      )}
    </Sheet>
  );
}

type BlockProps = { userId: string; onBlocked: () => void; onCancel: () => void };

/**
 * Block's confirm step: what it does, then Block or Cancel. With the map-first switch on, the glass block form
 * (climbsheet/forms.tsx) in its place, pulled out over its host's padding as ReportSheet's is.
 */
export function BlockStep(props: BlockProps) {
  const [glass] = useState(mapFirstOn);
  if (glass)
    return (
      <div className="-mx-4 -mt-4">
        <BlockForm {...props} />
      </div>
    );
  return <ClassicBlockStep {...props} />;
}

function ClassicBlockStep({ userId, onBlocked, onCancel }: BlockProps) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function block() {
    setBusy(true);
    setError('');
    try {
      await blockPlayer(userId);
      await Promise.all([CREW_KEY, INBOX_KEY, LEAGUE_KEY, BLOCKS_KEY].map((queryKey) => qc.invalidateQueries({ queryKey })));
      onBlocked();
    } catch {
      setError('Couldn’t block. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[17px] leading-[1.4]">They won't be able to see your posts or reach you. They won't be told.</p>
      {error && (
        <p role="alert" className="text-[15px] font-medium">
          {error}
        </p>
      )}
      <div className="-ml-2 flex gap-4">
        <button type="button" disabled={busy} onClick={() => void block()} className={`${SHEET_ACTION} font-semibold`}>
          Block
        </button>
        <button type="button" onClick={onCancel} className={SHEET_ACTION}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** The wall sheet's look (bottom sheet on phones, right panel from `lg`), over a scrim, above everything. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const reduced = useReducedMotion() ?? false;
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    // Capture, so Escape closes this sheet and not the wall sheet underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  const motionProps = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.15, ease: 'linear' as const } }
    : { initial: { y: 24, opacity: 0 }, animate: { y: 0, opacity: 1 }, transition: HOUSE_CURVE };

  return createPortal(
    // React events bubble through portals: keep taps in here from reaching the row or a draggable sheet behind.
    <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <div aria-hidden="true" data-person-scrim onClick={onClose} className="fixed inset-0 z-40 bg-fg/20" />
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-person-sheet
        {...motionProps}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85%] flex-col overflow-y-auto rounded-t-[34px] border-t border-hair-strong bg-tile px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] lg:inset-y-0 lg:right-0 lg:left-auto lg:max-h-none lg:w-[440px] lg:rounded-none lg:border-t-0 lg:border-l lg:px-6 lg:pt-6"
      >
        <header className="flex items-center justify-between gap-3 pb-3 pl-1">
          <h2 ref={heading} id={titleId} tabIndex={-1} className="type-title min-w-0 break-words outline-none">
            {title}
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="vekt-press -mr-3 grid size-11 shrink-0 place-items-center text-fg">
            <RemixIcon name="closeSmall" className="size-6" />
          </button>
        </header>
        {children}
      </motion.section>
    </div>,
    document.body,
  );
}
