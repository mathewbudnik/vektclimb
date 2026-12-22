// The hold editor (/spray/$wallId/holds): staff mark the holds on a wall's published photo. View mode pans and zooms; Edit mode taps to
// place a hold, then drags its points. One explicit Save sends the whole set. `HoldEditorView` is router-free (tests render it).
import { useBlocker, useParams, useRouter } from '@tanstack/react-router';
import { checkHold, moveBy, pointInPolygon, ringAt, roundCoord, type PhotoSize, type Pt, type SprayHold, type SprayHoldCheck, type SprayHoldSet, type SprayWallPage } from '@vekt/shared';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { GLASS_PILL, GlassBack, SprayFrame, SprayPill, sprayTextButton, useSprayGlass } from './glass';
import { GlassConfirm } from '../design/confirm';
import { pill } from '../design/pill';
import { Segmented } from '../design/Segmented';
import { RemixIcon } from '../design/remixIcons';
import { TEXT_BUTTON } from '../lists/styles';
import { useMe } from '../session';
import { signedOut } from './api';
import { angleLine } from './copy';
import type { Intent, Mode } from './gesture';
import { holdDetector, type HoldDetector } from './holdDetector';
import { clearBackup, readBackup, writeBackup, type Backup } from './holdsBackup';
import { HoldLayer, type HoldPreview } from './HoldLayer';
import { changeCount, copyCandidates, copyNoteShown, defaultRadius, edit, initEdit, isDirty, isSameHold, isSmallOnScreen, removedIds, reviewRemoval, selectionOrder, targetAt, type EditAction, type EditState } from './holdEdits';
import { checkFailed, copiedLine, copyHoldsButton, copyHoldsNote, holdCheckHeadline, holdCheckLines, holdCount, keepEditing, leavePrompt, loadTheirsConfirm, restorePrompt, saveAnyway, saveError, unsaved, zoomHint, findingShape, shapeFound } from './holdsCopy';
import { PhotoViewer, type KeyContext } from './PhotoViewer';
import { toNorm, toPhotoPx, type View } from './viewer';
import { usePhotoUrl } from './usePhotoUrl';
import { useSprayWall } from './useSpray';
import { useHolds, useSaveHolds } from './useHolds';
import { checkHolds } from './resetApi';
import { useCopyOutlines, usePhotoHistory } from './useReset';

export type Guard = { blocked: boolean; proceed: () => void; stay: () => void };
/** Blocks leaving the screen while there are unsaved changes. The router's blocker in the app, nothing in tests. */
export type UseGuard = (dirty: boolean) => Guard;
const noGuard: UseGuard = () => ({ blocked: false, proceed: () => {}, stay: () => {} });

const RING = 'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';
const BTN = `${pill} px-4 ${RING}`;
/** The hold buttons: tighter, and never shrunk, so Done fits one row at 390 px (the row scrolls sideways if Remove point joins). */
const ACT = `${pill} shrink-0 px-3! ${RING}`;
const MODES = [
  { value: 'view', label: 'View' },
  { value: 'edit', label: 'Edit' },
] as const;
const KEY_MOVE_PX = 1;
const KEY_MOVE_SHIFT_PX = 10;
const SCALE_STEP = 1.2;

const Quiet = ({ children }: { children: ReactNode }) => <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;

/** The line under a failed save, with the two ways out when someone else saved first. */
export function SaveProblem({ error, onLoadTheirs, onSaveMine }: { error: unknown; onLoadTheirs: () => void; onSaveMine: () => void }) {
  const changed = (error as { code?: unknown } | null)?.code === 'holds_changed';
  return (
    <div role="alert" className="flex flex-col items-start gap-1 border-b border-hair px-4 py-2">
      <p className="text-[15px] leading-[1.4]">{saveError(error)}</p>
      {changed && (
        <div className="flex flex-wrap gap-2">
          <SprayPill data-load-theirs onClick={onLoadTheirs} plain={BTN}>Load their holds</SprayPill>
          <SprayPill data-save-mine onClick={onSaveMine} plain={BTN}>Save mine over theirs</SprayPill>
        </div>
      )}
    </div>
  );
}

/** A question in a strip under the header. One whose Yes throws changes away (`discards`) answers through the app's one confirm in the map-first look: Yes in red. */
function Ask({ text, yes, no, onYes, onNo, name, discards = false }: { text: string; yes: string; no: string; onYes: () => void; onNo: () => void; name: string; discards?: boolean }) {
  const glass = useSprayGlass();
  return (
    <div role="alert" data-ask={name} className="flex flex-col items-start gap-1 border-b border-hair px-4 py-2">
      <p className="text-[15px] leading-[1.4]">{text}</p>
      {glass && discards ? (
        <div className="w-full pt-1">
          <GlassConfirm yes={yes} no={no} onYes={onYes} onNo={onNo} />
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <SprayPill onClick={onYes} plain={BTN}>{yes}</SprayPill>
          <SprayPill onClick={onNo} plain={BTN}>{no}</SprayPill>
        </div>
      )}
    </div>
  );
}

/** The question before a save takes holds off the wall: which problems use them. They stay either way, with the hold shown as taken off. */
export function RemovalCheck({ removed, check, onSave, onKeep, onRetry }: { removed: number; check: SprayHoldCheck | 'failed'; onSave: () => void; onKeep: () => void; onRetry: () => void }) {
  const lines = check === 'failed' ? [] : holdCheckLines(check);
  return (
    <div role="alert" data-ask="removal" className="flex flex-col items-start gap-1 border-b border-hair px-4 py-2">
      <p className="text-[15px] leading-[1.4]">{check === 'failed' ? checkFailed : holdCheckHeadline(removed, check.total)}</p>
      {lines.length > 0 && (
        <ul className="flex max-h-40 w-full flex-col gap-1 overflow-y-auto text-[15px] leading-[1.4]">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <SprayPill data-save-anyway autoFocus onClick={onSave} plain={BTN}>{saveAnyway}</SprayPill>
        <SprayPill onClick={onKeep} plain={BTN}>{keepEditing}</SprayPill>
        {check === 'failed' && <SprayPill data-retry-check onClick={onRetry} plain={BTN}>Try again</SprayPill>}
      </div>
    </div>
  );
}

/** On a new photo with no holds yet: copy the last photo's outlines as a starting point. After it, how many were copied. */
export function CopyOutlines({ onCopy, copied }: { onCopy: () => void; copied: number | null }) {
  if (copied !== null) return <p role="status" data-copied className="shrink-0 border-b border-hair px-4 py-2 text-[15px] leading-[1.4]">{copiedLine(copied)}</p>;
  return (
    <div data-copy-outlines className="flex shrink-0 flex-col items-start gap-1 border-b border-hair px-4 py-2">
      <p className="text-[15px] leading-[1.4]">{copyHoldsNote}</p>
      <SprayPill onClick={onCopy} plain={BTN}>{copyHoldsButton}</SprayPill>
    </div>
  );
}

type BarProps = {
  count: number;
  unsavedCount: number;
  /** A tapped hold's shape is being found. */
  finding?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  saveLabel: 'Save' | 'Saving' | 'Saved';
  /** Edit mode: the second row is there (at one fixed height) so nothing moves when a hold is selected. */
  editing?: boolean;
  selected: boolean;
  hasPoint: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onSmaller: () => void;
  onBigger: () => void;
  onRemovePoint: () => void;
  onDelete: () => void;
  onDone: () => void;
};

/** The bar under the photo: undo, redo, the count and Save, and a second row while a hold is selected. */
export function EditBar(p: BarProps) {
  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-hair px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
      <div className="flex flex-wrap items-center gap-2">
        <SprayPill data-undo disabled={!p.canUndo} onClick={p.onUndo} plain={BTN}>Undo</SprayPill>
        <SprayPill data-redo disabled={!p.canRedo} onClick={p.onRedo} plain={BTN}>Redo</SprayPill>
        <p data-hold-count className="min-w-0 flex-1 text-[15px] leading-tight">
          {holdCount(p.count)}
          {(p.finding || p.unsavedCount > 0) && <span data-hold-note className="block text-[13px] text-fg-muted">{p.finding ? findingShape : unsaved(p.unsavedCount)}</span>}
        </p>
        <SprayPill data-save disabled={p.saveLabel !== 'Save'} onClick={p.onSave} plain={BTN}>{p.saveLabel}</SprayPill>
      </div>
      {(p.editing ?? p.selected) && (
        <div data-hold-actions className="flex h-11 items-center gap-2">
          {p.selected ? (
            <>
              <div data-hold-scroll className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
                <SprayPill onClick={p.onSmaller} plain={ACT} glassClass={`${GLASS_PILL} px-3!`}>Smaller</SprayPill>
                <SprayPill onClick={p.onBigger} plain={ACT} glassClass={`${GLASS_PILL} px-3!`}>Bigger</SprayPill>
                {p.hasPoint && <SprayPill onClick={p.onRemovePoint} plain={ACT} glassClass={`${GLASS_PILL} px-3!`}>Remove point</SprayPill>}
                <SprayPill aria-label="Delete hold" onClick={p.onDelete} plain={ACT} glassClass={`${GLASS_PILL} px-3!`}>Delete</SprayPill>
              </div>
              <SprayPill data-done onClick={p.onDone} plain={ACT} glassClass={`${GLASS_PILL} px-3!`}>Done</SprayPill>
            </>
          ) : (
            <p className="text-[15px] text-fg-muted">Tap to add or pick a hold. Tap it again to add one on top.</p>
          )}
        </div>
      )}
    </div>
  );
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

type BodyProps = {
  page: SprayWallPage;
  set: SprayHoldSet;
  url: string | null;
  failed: boolean;
  retryPhoto: () => void;
  reload: () => Promise<SprayHoldSet | null | undefined>;
  useGuard: UseGuard;
  offline: boolean;
};

function EditorBody({ page, set, url, failed, retryPhoto, reload, useGuard, offline }: BodyProps) {
  const photoMeta = page.wall.photo!;
  const photoId = photoMeta.id;
  const photo = useMemo<PhotoSize>(() => ({ width: set.width, height: set.height }), [set.width, set.height]);
  const saver = useSaveHolds(photoId);

  const [s, setS] = useState<EditState>(() => initEdit(set));
  const sRef = useRef(s);
  const [mode, setMode] = useState<Mode>('view');
  const [k, setK] = useState(1);
  const [preview, setPreview] = useState<HoldPreview>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [problem, setProblem] = useState<unknown>(null);
  const [say, setSay] = useState('');
  const [pending] = useState<Backup | null>(() => {
    const b = readBackup(photoId);
    return b && JSON.stringify(b.holds) !== JSON.stringify(set.holds) ? b : null;
  });
  const [ask, setAsk] = useState<'restore' | 'loadTheirs' | null>(pending ? 'restore' : null);
  // Taking holds off asks which problems use them first: `check` is the answer on screen, `checking` while it is out.
  const [check, setCheck] = useState<{ removed: number; result: SprayHoldCheck | 'failed'; theirs?: SprayHoldSet } | null>(null);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState<SprayHold[] | null>(null);
  const [finding, setFinding] = useState(0);
  const detector = useRef<HoldDetector | null>(null);
  useEffect(
    () => () => {
      detector.current?.close();
      detector.current = null;
    },
    [url],
  );

  const dirty = useMemo(() => isDirty(s), [s.holds, s.savedHolds]); // eslint-disable-line react-hooks/exhaustive-deps
  const changes = useMemo(() => changeCount(s), [s.holds, s.savedHolds]); // eslint-disable-line react-hooks/exhaustive-deps
  const guard = useGuard(dirty);

  /** The one way the state changes. Returns whether anything changed. */
  const apply = (a: EditAction): boolean => {
    const next = edit(sRef.current, a, photo);
    if (next === sRef.current) return false;
    sRef.current = next;
    setS(next);
    return true;
  };
  /** Edits from the person: not while a save is out or a question is waiting. */
  const act = (a: EditAction): boolean => !savingRef.current && ask === null && check === null && !checking && apply(a);

  // Unsaved work is kept on this phone after each change, and dropped once it is saved or the question about it is answered.
  useEffect(() => {
    if (ask === 'restore') return;
    if (dirty) writeBackup(photoId, { baseVersion: s.version, holds: s.holds });
    else clearBackup(photoId);
  }, [ask, dirty, s.holds, s.version, photoId]);

  // A shape arrives after later renders, so it goes through the newest `act`: not during a save or a waiting question.
  const actRef = useRef(act);
  actRef.current = act;
  /** The round outline is already on the photo; if the hold's own shape can be found, it takes its place. */
  const findShape = (hold: SprayHold, at: Pt) => {
    if (!url) return;
    detector.current ??= holdDetector(url);
    setFinding((n) => n + 1);
    void detector.current.find(at).then((points) => {
      setFinding((n) => n - 1);
      if (points && actRef.current({ type: 'reshape', id: hold.id, from: hold.points as Pt[], points })) setSay(shapeFound);
    });
  };

  /** A second tap on the picked hold adds one sitting on it, when a clearly smaller shape is there. No shape at all still adds the round outline. */
  const addOnTop = (under: SprayHold, at: Pt) => {
    if (!url) return;
    detector.current ??= holdDetector(url);
    setFinding((n) => n + 1);
    void detector.current.find(at).then((points) => {
      setFinding((n) => n - 1);
      if (sRef.current.selected !== under.id) return;
      // The round outline is judged too, so taps where no shape is found can't pile rings on one small hold.
      if (isSameHold(points ?? ringAt(at, defaultRadius(photo), photo), under.points as Pt[], photo)) return;
      placeRef.current(at, points ?? undefined);
    });
  };

  /** A new hold at `at`: with `shape` if it is already known, else a round outline and then a look for the shape. */
  const place = (at: Pt, shape?: Pt[]) => {
    if (at[0] < 0 || at[0] > 1 || at[1] < 0 || at[1] > 1) return;
    const id = crypto.randomUUID();
    if (!act({ type: 'place', at, id })) return;
    setSay(`Hold added. ${holdCount(sRef.current.holds.length)}.`);
    const hold = sRef.current.holds.find((h) => h.id === id)!;
    if (shape) act({ type: 'reshape', id, from: hold.points as Pt[], points: shape });
    else findShape(hold, at);
  };
  const placeRef = useRef(place);
  placeRef.current = place;
  const remove = () => {
    if (act({ type: 'delete' })) setSay('Hold deleted.');
  };

  async function save(baseVersion?: number) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setProblem(null);
    const sent = sRef.current.holds;
    try {
      const out = await saver.save({ baseVersion: baseVersion ?? sRef.current.version, holds: sent });
      apply({ type: 'markSaved', version: out.version });
      setCopied(null);
      setProblem(null);
      setSay(`Saved. ${holdCount(sent.length)}.`);
    } catch (e) {
      setProblem(e);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  /** Save, after asking which problems use the holds this save takes off (if any). The save itself is S2's, unchanged. */
  async function review(theirs?: SprayHoldSet) {
    if (savingRef.current || checking) return;
    // Saving over someone else's holds takes off what is in their set and not in mine, so that is what is checked.
    const removed = removedIds(theirs ? theirs.holds : sRef.current.savedHolds, sRef.current.holds);
    if (removed.length === 0) return void save(theirs?.version);
    setChecking(true);
    const out = await reviewRemoval(removed, (ids) => checkHolds(photoId, ids));
    setChecking(false);
    if (out.kind === 'save') return void save(theirs?.version);
    setCheck({ removed: removed.length, result: out.kind === 'warn' ? out.check : 'failed', theirs });
  }

  /** `Save mine over theirs`: fetch their set first, so the check is against what their save left on the wall. */
  async function saveOverTheirs() {
    const theirs = await reload().catch(() => null);
    if (!theirs) return setProblem(new TypeError('offline'));
    void review(theirs);
  }

  const focusSave = () => setTimeout(() => document.querySelector<HTMLElement>('[data-save]')?.focus(), 0);

  async function loadTheirs() {
    setAsk(null);
    const theirs = await reload().catch(() => null);
    if (!theirs) return setProblem(new TypeError('offline'));
    setProblem(null);
    setPreview(null);
    apply({ type: 'load', set: theirs });
  }

  const onIntent = (intent: Intent, view: View) => {
    const holds = sRef.current.holds;
    switch (intent.kind) {
      case 'tap': {
        const t = intent.target;
        if (t.kind === 'empty') return place(toNorm(toPhotoPx(view, intent.at), { w: photo.width, h: photo.height }));
        if (t.kind === 'hold') {
          const tapped = toNorm(toPhotoPx(view, intent.at), { w: photo.width, h: photo.height });
          const under = t.selected ? holds.find((h) => h.id === t.id) : undefined;
          if (under && pointInPolygon(tapped, under.points as Pt[], photo)) return addOnTop(under, tapped);
          return void act({ type: 'select', id: t.id });
        }
        if (t.kind === 'point') return void act({ type: 'selectPoint', index: t.index });
        return void act({ type: 'addPoint', id: t.id, afterIndex: t.index });
      }
      case 'dragHold': {
        const h = holds.find((x) => x.id === intent.id);
        if (!h || savingRef.current || ask !== null) return setPreview(null);
        const dx = intent.dx / view.k / photo.width;
        const dy = intent.dy / view.k / photo.height;
        setPreview(intent.done ? null : { id: h.id, points: moveBy(h.points, dx, dy) });
        if (intent.done) act({ type: 'moveHold', id: h.id, dx, dy });
        return;
      }
      case 'dragPoint': {
        const h = holds.find((x) => x.id === intent.id);
        if (!h || savingRef.current || ask !== null) return setPreview(null);
        const at = toNorm(toPhotoPx(view, intent.at), { w: photo.width, h: photo.height });
        const to: Pt = [roundCoord(clamp01(at[0])), roundCoord(clamp01(at[1]))];
        const points = h.points.map((p, i): Pt => (i === intent.index ? to : p));
        const bad = checkHold(points, photo) !== null;
        if (sRef.current.point !== intent.index) act({ type: 'selectPoint', index: intent.index });
        setPreview(intent.done ? null : { id: h.id, points, bad });
        if (intent.done && !bad) act({ type: 'movePoint', id: h.id, index: intent.index, to });
        return;
      }
      case 'cancelDrag':
        return setPreview(null);
      default:
        return;
    }
  };

  const onKey = (e: KeyboardEvent, ctx: KeyContext): boolean => {
    if (mode !== 'edit') return false;
    const selected = sRef.current.selected !== null;
    if (e.key === 'Enter') return place(ctx.centre), true;
    if (e.key === 'Escape' && selected) return act({ type: 'select', id: null }), true;
    if ((e.key === 'Delete' || e.key === 'Backspace') && selected) return remove(), true;
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir && selected && sRef.current.selected) {
      const px = e.shiftKey ? KEY_MOVE_SHIFT_PX : KEY_MOVE_PX;
      act({ type: 'moveHold', id: sRef.current.selected, dx: (dir[0]! * px) / ctx.k / photo.width, dy: (dir[1]! * px) / ctx.k / photo.height, at: Date.now() });
      return true;
    }
    return false;
  };

  const rootKey = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
    e.preventDefault();
    act({ type: e.shiftKey ? 'redo' : 'undo' });
  };

  const order = useMemo(() => selectionOrder(s.holds, photo), [s.holds, photo]);
  const selHold = mode === 'edit' && s.selected !== null ? s.holds.find((h) => h.id === s.selected) : undefined;
  const showZoomHint = selHold !== undefined && isSmallOnScreen(selHold.points, photo, k);
  const saveLabel = saving || checking ? 'Saving' : dirty ? 'Save' : 'Saved';

  // A new photo with no holds yet can start from the last photo's outlines, when it was taken from about the same spot.
  const empty = s.holds.length === 0;
  const history = usePhotoHistory(page.wall.id, empty && photoMeta.version !== null && photoMeta.version > 1);
  const sources = empty ? copyCandidates(history.data?.photos, { id: photoId, version: photoMeta.version, width: photo.width, height: photo.height }) : [];
  const previous = useCopyOutlines(sources, empty);
  const copyable = empty && previous.data ? previous.data.holds : [];
  return (
    <div className="absolute inset-0 flex flex-col" onKeyDown={rootKey}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2">
        <p className="min-w-0 truncate text-[15px] text-fg-muted">
          {page.wall.name} · {angleLine(page.wall.angleDeg)}
          {photoMeta.version !== null ? ` · Photo ${photoMeta.version}` : ''}
        </p>
        <Segmented
          label="Mode"
          value={mode}
          options={MODES}
          onChange={(m) => {
            setMode(m);
            if (m === 'view') act({ type: 'select', id: null });
          }}
        />
      </div>
      {offline && <p role="status" data-offline-banner className="shrink-0 border-b border-hair px-4 py-2 text-[15px]">You're offline. Your changes are kept on this phone.</p>}
      {ask === 'restore' && pending && (
        <Ask
          name="restore"
          text={restorePrompt}
          yes="Restore"
          no="Discard"
          onYes={() => {
            setAsk(null);
            apply({ type: 'restore', holds: pending.holds as SprayHold[], baseVersion: pending.baseVersion });
          }}
          onNo={() => {
            setAsk(null);
            clearBackup(photoId);
          }}
        />
      )}
      {ask === 'loadTheirs' && <Ask name="load-theirs" text={loadTheirsConfirm} yes="Load their holds" no="Cancel" discards onYes={() => void loadTheirs()} onNo={() => setAsk(null)} />}
      {guard.blocked && <Ask name="leave" text={leavePrompt} yes="Leave" no="Stay" discards onYes={guard.proceed} onNo={guard.stay} />}
      {check && (
        <RemovalCheck
          removed={check.removed}
          check={check.result}
          onSave={() => {
            setCheck(null);
            void save(check.theirs?.version);
          }}
          onKeep={() => {
            setCheck(null);
            focusSave();
          }}
          onRetry={() => {
            const theirs = check.theirs;
            setCheck(null);
            void review(theirs);
          }}
        />
      )}
      {copyable.length > 0 && (
        <CopyOutlines
          copied={null}
          onCopy={() => {
            if (act({ type: 'copyIn', holds: copyable })) {
              setCopied(sRef.current.holds);
              setSay(copiedLine(copyable.length));
            }
          }}
        />
      )}
      {copied !== null && copyNoteShown(copied, s.holds) && <CopyOutlines copied={copied.length} onCopy={() => {}} />}
      {problem !== null && <SaveProblem error={problem} onLoadTheirs={() => setAsk('loadTheirs')} onSaveMine={() => void saveOverTheirs()} />}
      {url ? (
        <div className="relative flex min-h-0 flex-1 flex-col">
        <PhotoViewer
          photo={photo}
          url={url}
          alt={`Photo of ${page.wall.name}, the ${page.wall.angleDeg}° spray wall at ${page.gym.name}`}
          mode={mode}
          touch="none"
          className="min-h-0 flex-1 bg-tile"
          findTarget={(norm, scale) => targetAt(sRef.current.holds, sRef.current.selected, norm, scale, photo)}
          onIntent={onIntent}
          onSettle={(v) => setK(v.k)}
          onKey={onKey}
        >
          <HoldLayer holds={s.holds} selected={mode === 'edit' ? s.selected : null} point={s.point} preview={preview} photo={photo} k={k} lit={() => true} />
        </PhotoViewer>
        {showZoomHint && <p data-zoom-hint className="pointer-events-none absolute top-2 left-2 rounded-full bg-bg/90 px-3 py-1 text-[13px] ring-1 ring-inset ring-hair-strong">{zoomHint}</p>}
        </div>
      ) : failed ? (
        <div className="flex min-h-0 flex-1 flex-col items-start gap-3 px-4 py-6">
          <p role="alert" className="text-[17px] font-semibold">Couldn't load the photo.</p>
          <button type="button" onClick={retryPhoto} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 place-items-center bg-tile text-[15px] text-fg-muted" aria-busy="true">Loading the photo</div>
      )}
      {mode === 'edit' && s.holds.length > 0 && (
        <label className="sr-only focus-within:not-sr-only flex shrink-0 items-center gap-2 border-t border-hair px-4 py-1 text-[15px]">
          Select a hold
          <select
            data-hold-picker
            value={s.selected ?? ''}
            onChange={(e) => void act({ type: 'select', id: e.target.value || null })}
            className="min-h-11 min-w-11 rounded-full border border-hair bg-bg px-3 outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg"
          >
            <option value="">None</option>
            {order.map((hid, i) => (
              <option key={hid} value={hid}>{`Hold ${i + 1}`}</option>
            ))}
          </select>
        </label>
      )}
      <EditBar
        count={s.holds.length}
        unsavedCount={changes}
        finding={finding > 0}
        canUndo={s.past.length > 0}
        canRedo={s.future.length > 0}
        saveLabel={saveLabel}
        editing={mode === 'edit'}
        selected={mode === 'edit' && s.selected !== null}
        hasPoint={s.point !== null}
        onUndo={() => void act({ type: 'undo' })}
        onRedo={() => void act({ type: 'redo' })}
        onSave={() => void review()}
        onSmaller={() => void act({ type: 'scale', factor: 1 / SCALE_STEP })}
        onBigger={() => void act({ type: 'scale', factor: SCALE_STEP })}
        onRemovePoint={() => void act({ type: 'removePoint' })}
        onDelete={remove}
        onDone={() => void act({ type: 'select', id: null })}
      />
      <p role="status" aria-live="polite" className="sr-only">{say}</p>
    </div>
  );
}

function Editor({ page, go, useGuard, offline: wallOffline }: { page: SprayWallPage; go: (href: string) => void; useGuard: UseGuard; offline: boolean }) {
  const photoId = page.wall.photo!.id;
  const q = useHolds(photoId);
  // Once the holds have loaded the editor stays up whatever a later refetch does: its own copy is the truth.
  const first = useRef<SprayHoldSet | null>(null);
  if (q.data && !first.current) first.current = q.data;
  const data = first.current;
  const { url, failed, retry } = usePhotoUrl(photoId);
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || q.error instanceof TypeError;
  if (!data && offline)
    return (
      <Quiet>
        <p role="status" className="text-[17px] leading-[1.4]">You're offline. Marking holds needs a connection.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </Quiet>
    );
  if (!data && q.data === null)
    return (
      <Quiet>
        <p data-spray-missing className="text-[17px] leading-[1.4]">This photo isn't available.</p>
        <a href="/" onClick={(e) => (e.preventDefault(), go('/'))} className={sprayTextButton(TEXT_BUTTON)}>Back to the map</a>
      </Quiet>
    );
  if (!data && q.isPending) return <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the holds</p></Quiet>;
  if (!data)
    return (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load the holds.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </Quiet>
    );
  if (!data.editable)
    return (
      <Quiet>
        <p className="text-[17px] leading-[1.4]">{saveError({ code: 'not_current' })}</p>
      </Quiet>
    );
  return <EditorBody key={photoId} page={page} set={data} offline={wallOffline || offline} url={url} failed={failed} retryPhoto={retry} reload={async () => {
        const r = await q.refetch();
        return r.isError ? null : r.data;
      }} useGuard={useGuard} />;
}

/** The screen for one wall id. Router-free: links go through `go`, the back control comes in as `back`. */
export function HoldEditorView({ wallId, go, back, useGuard = noGuard }: { wallId: string; go: (href: string) => void; back?: ReactNode; useGuard?: UseGuard }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  const q = useSprayWall(wallId, ok, false);
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || q.error instanceof TypeError;
  // Once the editor is up it stays up: a failed refetch of the wall shows a banner, never a different screen.
  const kept = useRef<SprayWallPage | null>(null);
  if (ok && q.data?.canEdit && q.data.wall.photo && !kept.current) kept.current = q.data;
  const link = (href: string, className: string, label: string) => (
    <a href={href} onClick={(e) => (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 ? undefined : (e.preventDefault(), go(href)))} className={className}>{label}</a>
  );

  let body: ReactNode;
  if (kept.current) body = <Editor page={kept.current} go={go} useGuard={useGuard} offline={offline} />;
  else if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <Quiet>
        <p className="text-[17px] leading-[1.4]">Sign in to see this spray wall.</p>
        {link('/onboarding', sprayTextButton('vekt-cta text-[15px]'), user ? 'Finish profile' : 'Sign in')}
      </Quiet>
    );
  else if (offline)
    body = (
      <Quiet>
        <p role="status" className="text-[17px] leading-[1.4]">You're offline. Marking holds needs a connection.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </Quiet>
    );
  else if (q.data === null)
    body = (
      <Quiet>
        <p data-spray-missing className="text-[17px] leading-[1.4]">This spray wall isn't available.</p>
        {link('/', sprayTextButton(TEXT_BUTTON), 'Back to the map')}
      </Quiet>
    );
  else if (me.isPending || q.isPending) body = <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the spray wall</p></Quiet>;
  else if (q.isError || me.isError || q.data === undefined)
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load the spray wall.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </Quiet>
    );
  else if (!q.data.canEdit) body = <Quiet><p data-not-staff className="text-[17px] leading-[1.4]">Only this gym's staff can mark holds.</p></Quiet>;
  else if (!q.data.wall.photo) body = <Quiet><p data-no-photo className="text-[17px] leading-[1.4]">Publish a photo before marking holds.</p></Quiet>;
  else body = <Editor page={q.data} go={go} useGuard={useGuard} offline={offline} />;

  return (
    <SprayFrame name="holds" title="Mark holds" back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">{body}</div>
    </SprayFrame>
  );
}

function useLeaveGuard(dirty: boolean): Guard {
  const b = useBlocker({ shouldBlockFn: () => dirty, enableBeforeUnload: () => dirty, withResolver: true });
  return b.status === 'blocked' ? { blocked: true, proceed: b.proceed, stay: b.reset } : { blocked: false, proceed: () => {}, stay: () => {} };
}

/**
 * Back. `history.length` counts entries from before the app (a new tab, a shared link), and going back past the app's first entry
 * leaves the page without asking, so the router's own "is there an app entry before this one" decides. Otherwise it goes to the wall
 * through the router, where the leave guard can stop it.
 */
function HoldBackButton({ go, wallId }: { go: (href: string) => void; wallId: string }) {
  const router = useRouter();
  const glass = useSprayGlass();
  const back = () => (router.history.canGoBack() ? router.history.back() : go(`/spray/${encodeURIComponent(wallId)}`));
  if (glass) return <GlassBack onBack={back} />;
  return (
    <button type="button" aria-label="Back" onClick={back} className="vekt-press grid size-11 place-items-center">
      <RemixIcon name="arrowLeft" className="size-6" />
    </button>
  );
}

export function HoldEditorScreen() {
  const router = useRouter();
  const { wallId } = useParams({ from: '/spray/$wallId/holds' });
  const go = (href: string) => void router.navigate({ href });
  return <HoldEditorView wallId={wallId} go={go} back={<HoldBackButton go={go} wallId={wallId} />} useGuard={useLeaveGuard} />;
}
