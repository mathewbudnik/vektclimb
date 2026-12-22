// Set or edit a problem (/spray/$wallId/new, /spray/problem/$problemId/edit). Three steps: pick the holds and their roles on the photo,
// then the details, then check and save. Nothing is saved until the last step; "Save as draft" keeps it on the server.
// Game-free. `ProblemSetterView` is router-free (tests render it); the steps are props-only so each can be rendered on its own.
import { useBlocker, useParams, useRouter } from '@tanstack/react-router';
import {
  SPRAY_FOOT_RULES,
  SPRAY_PROBLEM_DESC_MAX,
  SPRAY_PROBLEM_HOLDS_MIN,
  SPRAY_PROBLEM_NAME_MAX,
  SETTER_TAGS,
  SPRAY_FOOT_RULE_TEXT_MAX,
  MAX_BOULDER_GRADE,
  footRuleLabel,
  gradeLabelOf,
  holdAt,
  type FootRuleKey,
  type PhotoSize,
  type SprayHold,
  type SprayProblem,
  type SprayRole,
  type SprayWallPage,
} from '@vekt/shared';
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { GLASS_FILL_PILL, GLASS_PILL, SprayFrame, SprayPill, sprayTextButton, useSprayGlass } from './glass';
import { GlassConfirm } from '../design/confirm';
import { Pick, Radio, SelectRow } from './glassRows';
import { SheetRow } from '../design/sheetKit';
import { SwitchRow, fieldInput, fieldLabel } from '../settings/rows';
import { Segmented } from '../design/Segmented';
import { pill } from '../design/pill';
import { FIELD, TEXT_BUTTON } from '../lists/styles';
import { useMe } from '../session';
import { SprayBack, useSprayDone } from './SprayBack';
import { BUILTIN_SETTER_TAGS, tagName } from '../setter/tags';
import { CHIP } from './chipStyle';
import { HoldPicker } from './HoldPicker';
import { PhotoViewer, type KeyContext } from './PhotoViewer';
import { ProblemLayer, type ProblemHold } from './ProblemLayer';
import { form, formIssue, initForm, issueLine, presetOf, type Form, type FormAction, type Issue } from './problemForm';
import { clearBackup, readBackup, writeBackup, type Backup } from './problemBackup';
import { initPick, loadDropped, pick, pickCounts, pickProblem, pickedHolds } from './problemPick';
import { holdsChanged, isDirty, makeOnce, runSave, sentItLog, type SaveKind } from './problemSave';
import { signedOut, type ProblemError } from './problemsApi';
import { iSentIt, sentUnsaved } from './socialCopy';
import { droppedLine, holdGoneNote, holdsLocked, leavePrompt, noHolds, notPublished, notYours, notice, pickHelp, roleProblem, roleSummaryText, saveError, stylesMax } from './problemsCopy';
import { selectionOrder } from './holdEdits';
import { useFootRules } from './useBrowse';
import { useHolds } from './useHolds';
import { usePhotoUrl } from './usePhotoUrl';
import { useProblem, useProblemActions } from './useProblems';
import { navigateOptions } from './problemNav';
import { useSprayWall } from './useSpray';

export type Guard = { blocked: boolean; proceed: () => void; stay: () => void };
/** Blocks leaving the screen while `isDirty()` says there is unsaved work. Asked at the moment of leaving, so a save that has just finished doesn't trip it. */
export type UseGuard = (isDirty: () => boolean) => Guard;
const noGuard: UseGuard = () => ({ blocked: false, proceed: () => {}, stay: () => {} });
/** `replace` swaps the setter's own history entry for the saved problem, so Back from it doesn't reopen the setter. */
type Go = (href: string, opts?: { replace?: boolean }) => void;

const RING = 'outline-hidden focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg';
const BTN = `${pill} px-4 ${RING}`;
/** Map-first: each step's way forward (Next, Publish, Save changes) is the screen's one filled glass action. */
const FORWARD = GLASS_FILL_PILL;
const HIT_PX = 22;
const ROLE_ORDER: SprayRole[] = ['start', 'hand', 'foot', 'finish'];
const ROLE_WORD: Record<SprayRole, string> = { start: 'Start', hand: 'Hand', foot: 'Foot', finish: 'Finish' };
const STEPS = { holds: 'Step 1 of 3: Holds', details: 'Step 2 of 3: Details', check: 'Step 3 of 3: Check' } as const;
type Step = keyof typeof STEPS;
/** The step the header Back goes to; none from the first, where Back leaves the screen. */
export const stepBefore = (s: Step): Step | null => (s === 'check' ? 'details' : s === 'details' ? 'holds' : null);

/** The header Back's first try (SprayBack `first`): steps back one and answers true, doing nothing mid-save; false from the first step, so Back leaves. */
export function stepBackFirst(step: Step, saving: boolean, goStep: (s: Step) => void): boolean {
  const s = stepBefore(step);
  if (!s) return false;
  if (!saving) goStep(s);
  return true;
}
const noStep = () => false;
/** The header Back's first try: the steps' body steps back one and answers true, else Back leaves (SprayBack `first`). */
const StepBack = createContext<RefObject<() => boolean> | null>(null);

const Quiet = ({ children }: { children: ReactNode }) => <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;

function A({ href, go, className, children }: { href: string; go: (href: string) => void; className: string; children: ReactNode }) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        go(href);
      }}
      className={className}
    >
      {children}
    </a>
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

/** The line under a failed save, with the two ways out when the problem was changed on another phone. */
export function ProblemSaveError({ error, onLoad, onKeep }: { error: unknown; onLoad: () => void; onKeep: () => void }) {
  const changed = (error as { code?: unknown } | null)?.code === 'problem_changed';
  return (
    <div role="alert" className="flex flex-col items-start gap-1 border-b border-hair px-4 py-2">
      <p className="text-[15px] leading-[1.4]">{saveError(error)}</p>
      {(error as { status?: unknown } | null)?.status === 401 && <p className="text-[15px] leading-[1.4]">Your problem is kept on this phone.</p>}
      {changed && (
        <div className="flex flex-wrap gap-2">
          <SprayPill data-load-saved onClick={onLoad} plain={BTN}>Load the saved version</SprayPill>
          <SprayPill data-save-mine onClick={onKeep} plain={BTN}>Save mine over it</SprayPill>
        </div>
      )}
    </div>
  );
}

const StepLine = ({ step }: { step: Step }) => <p data-step={step} className="px-4 pt-3 pb-2 text-[15px] text-fg-muted">{STEPS[step]}</p>;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 px-4 text-[15px]">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  );
}

const FOOT_KEYS = Object.keys(SPRAY_FOOT_RULES) as (keyof typeof SPRAY_FOOT_RULES)[];
const GRADES = Array.from({ length: MAX_BOULDER_GRADE + 1 }, (_, i) => i);
const DESC_SHOW_AT = 450;

/** Step 2: the name, grade, foot rule, styles and description. */
export function DetailsStep({
  form: f,
  dispatch,
  angleDeg,
  issue,
  presets = [],
  rand = Math.random,
  onBack,
  onNext,
}: {
  form: Form;
  dispatch: Dispatch<FormAction>;
  angleDeg: number;
  issue: Issue | null;
  /** The gym's own foot rules. One is stored as the problem's own words, so the problem keeps it if the gym removes the rule. */
  presets?: { id: string; label: string }[];
  rand?: () => number;
  onBack?: () => void;
  onNext?: () => void;
}) {
  const full = f.tags.length >= 3;
  // Own words that read exactly as a gym rule show as that rule, unless "Your own words" was picked on purpose (so typing never flips the box away).
  const [own, setOwn] = useState<boolean | null>(null);
  const matched = presetOf(f, presets);
  const isOwn = f.footKey === 'custom' && (own ?? matched === null);
  const glass = useSprayGlass();
  if (glass) return <GlassDetails f={f} dispatch={dispatch} angleDeg={angleDeg} issue={issue} presets={presets} rand={rand} onBack={onBack} onNext={onNext} isOwn={isOwn} matched={matched} setOwn={setOwn} />;
  return (
    <div data-details className="flex flex-col gap-4 pb-6">
      <StepLine step="details" />
      <p className="px-4 text-[15px] text-fg-muted">{angleDeg}° wall</p>
      <div className="flex gap-2 px-4 text-[15px]">
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-medium">Name</span>
          <input type="text" value={f.name} maxLength={SPRAY_PROBLEM_NAME_MAX} onChange={(e) => dispatch({ type: 'name', value: e.target.value })} className={FIELD} autoComplete="off" />
        </label>
        <SprayPill aria-label="Random name" onClick={() => dispatch({ type: 'random', rand })} plain={`${BTN} self-end`} glassClass={`${GLASS_PILL} self-end`}>Random</SprayPill>
      </div>
      <Field label="Grade">
        <select data-grade value={f.grade === null ? '' : String(f.grade)} onChange={(e) => dispatch({ type: 'grade', value: e.target.value === '' ? null : Number(e.target.value) })} className={FIELD}>
          <option value="">{gradeLabelOf(null, 'boulder')}</option>
          {GRADES.map((g) => (
            <option key={g} value={g}>{gradeLabelOf(g, 'boulder')}</option>
          ))}
        </select>
      </Field>
      <fieldset className="flex flex-col px-4">
        <legend className="pb-1 text-[15px] font-medium">Foot rule</legend>
        {FOOT_KEYS.map((key) => (
          <label key={key} className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="radio" name="foot-rule" value={key} checked={f.footKey === key} onChange={() => (setOwn(null), dispatch({ type: 'footKey', value: key }))} className="size-5 accent-[var(--fg)]" />
            {SPRAY_FOOT_RULES[key]}
          </label>
        ))}
        {presets.map((p) => (
          <label key={p.id} className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="radio" name="foot-rule" value={`p:${p.id}`} checked={!isOwn && matched?.id === p.id} onChange={() => (setOwn(false), dispatch({ type: 'preset', label: p.label }))} className="size-5 accent-[var(--fg)]" />
            {p.label}
          </label>
        ))}
        <label className="flex min-h-11 items-center gap-3 text-[15px]">
          <input type="radio" name="foot-rule" value="custom" checked={isOwn} onChange={() => (setOwn(true), dispatch({ type: 'footKey', value: 'custom' }))} className="size-5 accent-[var(--fg)]" />
          Your own words
        </label>
        {isOwn && (
          <input data-foot-text type="text" aria-label="Your own foot rule" value={f.footText} maxLength={SPRAY_FOOT_RULE_TEXT_MAX} onChange={(e) => dispatch({ type: 'footText', value: e.target.value })} className={FIELD} autoComplete="off" />
        )}
      </fieldset>
      <div className="flex flex-col gap-2 px-4">
        <p className="text-[15px] font-medium">Style</p>
        <div role="group" aria-label="Style" className="flex flex-wrap gap-2">
          {SETTER_TAGS.map((t) => {
            const on = f.tags.includes(t);
            return (
              <button key={t} type="button" data-style={t} aria-pressed={on} disabled={!on && full} onClick={() => dispatch({ type: 'tag', value: t })} className={CHIP}>
                {tagName(BUILTIN_SETTER_TAGS, t)}
              </button>
            );
          })}
        </div>
        {full && <p className="text-[13px] text-fg-muted">{stylesMax}</p>}
      </div>
      <Field label="Description">
        <textarea value={f.description} maxLength={SPRAY_PROBLEM_DESC_MAX} rows={4} onChange={(e) => dispatch({ type: 'description', value: e.target.value })} className="w-full rounded-xl border border-hair bg-tile px-3.5 py-2 text-[16px] text-fg focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-fg" />
        {f.description.length >= DESC_SHOW_AT && <span data-desc-count className="text-[13px] text-fg-muted">{f.description.length} / {SPRAY_PROBLEM_DESC_MAX}</span>}
      </Field>
      {issue && <p role="status" data-issue className="px-4 text-[15px]">{issueLine(issue)}</p>}
      <div className="flex gap-2 px-4">
        <SprayPill onClick={onBack} plain={BTN}>Back</SprayPill>
        <SprayPill data-next disabled={issue !== null} onClick={onNext} plain={BTN}>Next</SprayPill>
      </div>
    </div>
  );
}

/**
 * Map-first: step 2 in the glass sheet's fields and rows. The foot rule and the styles are rows that say what is picked and
 * open their check list (FilterRows.tsx), not walls of pills (owner 2026-12-13); the grade is the phone's own picker.
 */
function GlassDetails({
  f,
  dispatch,
  angleDeg,
  issue,
  presets,
  rand,
  onBack,
  onNext,
  isOwn,
  matched,
  setOwn,
}: {
  f: Form;
  dispatch: Dispatch<FormAction>;
  angleDeg: number;
  issue: Issue | null;
  presets: { id: string; label: string }[];
  rand: () => number;
  onBack?: () => void;
  onNext?: () => void;
  isOwn: boolean;
  matched: { id: string; label: string } | null;
  setOwn: (v: boolean | null) => void;
}) {
  const [open, setOpen] = useState<'foot' | 'style' | null>(null);
  const toggle = (k: 'foot' | 'style') => setOpen((o) => (o === k ? null : k));
  const full = f.tags.length >= 3;
  const footLabel = isOwn ? 'Your own words' : f.footKey === 'custom' ? (matched?.label ?? 'Your own words') : SPRAY_FOOT_RULES[f.footKey as keyof typeof SPRAY_FOOT_RULES];
  return (
    <div data-details className="flex flex-col pb-6">
      <StepLine step="details" />
      <p className="px-4 text-[15px] text-fg-muted">{angleDeg}° wall</p>
      <div className="mx-4 mt-4 flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-2">
          <span className={`${fieldLabel} px-1`}>Name</span>
          <input type="text" value={f.name} maxLength={SPRAY_PROBLEM_NAME_MAX} onChange={(e) => dispatch({ type: 'name', value: e.target.value })} className={fieldInput} autoComplete="off" />
        </label>
        <SprayPill aria-label="Random name" onClick={() => dispatch({ type: 'random', rand })} plain={BTN} glassClass={`${GLASS_PILL} h-12`}>Random</SprayPill>
      </div>
      <div className="-mt-1">
        <div className="mx-4 mt-5 overflow-hidden rounded-[14px] bg-white/[0.06]">
          <SelectRow
            label="Grade"
            value={f.grade === null ? '' : String(f.grade)}
            options={[{ value: '', label: gradeLabelOf(null, 'boulder') }, ...GRADES.map((g) => ({ value: String(g), label: gradeLabelOf(g, 'boulder') }))]}
            onChange={(v) => dispatch({ type: 'grade', value: v === '' ? null : Number(v) })}
            data="grade"
            attrs={{ 'data-grade': '' }}
          />
        </div>
      </div>
      <Pick title="Foot rule" summary={footLabel} open={open === 'foot'} onToggle={() => toggle('foot')} data="foot-rule">
        {FOOT_KEYS.map((key) => (
          <Radio key={key} title={SPRAY_FOOT_RULES[key]} on={f.footKey === key} onTap={() => (setOwn(null), dispatch({ type: 'footKey', value: key }))} data={`foot-${key}`} />
        ))}
        {presets.map((p) => (
          <Radio key={p.id} title={p.label} on={!isOwn && matched?.id === p.id} onTap={() => (setOwn(false), dispatch({ type: 'preset', label: p.label }))} data={`foot-p-${p.id}`} />
        ))}
        <Radio title="Your own words" on={isOwn} onTap={() => (setOwn(true), dispatch({ type: 'footKey', value: 'custom' }))} data="foot-custom" />
      </Pick>
      {isOwn && (
        <div className="mx-4 mt-3">
          <input data-foot-text type="text" aria-label="Your own foot rule" value={f.footText} maxLength={SPRAY_FOOT_RULE_TEXT_MAX} onChange={(e) => dispatch({ type: 'footText', value: e.target.value })} className={fieldInput} autoComplete="off" />
        </div>
      )}
      <Pick title="Style" summary={f.tags.length ? f.tags.map((t) => tagName(BUILTIN_SETTER_TAGS, t)).join(', ') : 'None'} open={open === 'style'} onToggle={() => toggle('style')} data="style">
        {SETTER_TAGS.map((t) => {
          const on = f.tags.includes(t);
          const off = !on && full;
          return <SheetRow key={t} title={tagName(BUILTIN_SETTER_TAGS, t)} checked={on} onTap={() => !off && dispatch({ type: 'tag', value: t })} data={`style-${t}`} attrs={{ 'data-style': t, 'aria-disabled': off || undefined }} />;
        })}
      </Pick>
      {full && <p className="mx-8 mt-2 text-[13px] text-[#8E8D95]">{stylesMax}</p>}
      <label className="mx-4 mt-5 flex flex-col gap-2">
        <span className={`${fieldLabel} px-1`}>Description</span>
        <textarea value={f.description} maxLength={SPRAY_PROBLEM_DESC_MAX} rows={4} onChange={(e) => dispatch({ type: 'description', value: e.target.value })} className={`${fieldInput} h-auto resize-none py-3 leading-[1.4]`} />
        {f.description.length >= DESC_SHOW_AT && <span data-desc-count className="px-1 text-[13px] text-fg-muted">{f.description.length} / {SPRAY_PROBLEM_DESC_MAX}</span>}
      </label>
      {issue && <p role="status" data-issue className="mx-5 mt-4 text-[15px]">{issueLine(issue)}</p>}
      <div className="mt-5 flex gap-2 px-4">
        <SprayPill onClick={onBack} plain={BTN}>Back</SprayPill>
        <SprayPill data-next disabled={issue !== null} onClick={onNext} plain={BTN} glassClass={FORWARD}>Next</SprayPill>
      </div>
    </div>
  );
}

export type Summary = { name: string; grade: number | null; rule: string; roles: string; tags: string[]; angleDeg: number };

/** Step 3: the photo with the marks, the facts, and the ways to save. */
export function CheckStep({
  kind,
  busy,
  summary,
  sentIt,
  onSentIt,
  children,
  error,
  onDraft,
  onPublish,
  onChanges,
  onBack,
  canPublish = true,
}: {
  kind: 'new' | 'draft' | 'published';
  /** False for a draft on a photo from before a reset: it can be saved, never published. */
  canPublish?: boolean;
  busy: boolean;
  summary: Summary;
  /** `I sent it`: publishing also logs a send of this problem. Only offered while there is still a Publish. */
  sentIt: boolean;
  onSentIt: (on: boolean) => void;
  children: ReactNode;
  error?: ReactNode;
  onDraft: () => void;
  onPublish: () => void;
  onChanges: () => void;
  onBack: () => void;
}) {
  const glass = useSprayGlass();
  return (
    <div data-check className="flex flex-col pb-6">
      <StepLine step="check" />
      {children}
      <div className="flex flex-col gap-1 px-4 pt-3 text-[15px] leading-[1.4]">
        <p className="text-[17px] font-semibold">{summary.name}</p>
        <p>{gradeLabelOf(summary.grade, 'boulder')} · {summary.rule} · {summary.angleDeg}° wall</p>
        <p>{summary.roles}</p>
        {summary.tags.length > 0 && <p className="text-fg-muted">{summary.tags.join(' · ')}</p>}
      </div>
      {error}
      {kind !== 'published' && canPublish && glass && (
        // Map-first: the one glass switch, in a kit row.
        <div className="mx-4 mt-3 overflow-hidden rounded-[14px] bg-white/[0.06]">
          <SwitchRow label={iSentIt} on={sentIt} onToggle={() => onSentIt(!sentIt)} data="sent-it" />
        </div>
      )}
      {kind !== 'published' && canPublish && !glass && (
        <button type="button" role="switch" aria-checked={sentIt} data-sent-it onClick={() => onSentIt(!sentIt)} className={`vekt-press mx-4 mt-3 flex min-h-11 items-center justify-between gap-3 text-[15px] ${RING}`}>
          {iSentIt}
          <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full ring-1 ring-inset ring-hair-strong ${sentIt ? 'bg-fg' : 'bg-tile'}`}>
            <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-bg shadow-[0_1px_3px_rgb(0_0_0/0.3)] motion-safe:transition-transform motion-safe:duration-100 ${sentIt ? 'translate-x-4' : ''}`} />
          </span>
        </button>
      )}
      <div className="flex flex-wrap gap-2 px-4 pt-4">
        <SprayPill disabled={busy} onClick={onBack} plain={BTN}>Back</SprayPill>
        {kind === 'published' ? (
          <SprayPill data-save disabled={busy} onClick={onChanges} plain={BTN} glassClass={FORWARD}>Save changes</SprayPill>
        ) : (
          <>
            <SprayPill data-save disabled={busy} onClick={onDraft} plain={BTN} glassClass={canPublish ? undefined : FORWARD}>Save as draft</SprayPill>
            {canPublish && <SprayPill data-save disabled={busy} onClick={onPublish} plain={BTN} glassClass={FORWARD}>Publish</SprayPill>}
          </>
        )}
      </div>
    </div>
  );
}

type BodyProps = {
  wallId: string;
  wallName: string;
  angleDeg: number;
  gymName: string;
  photo: PhotoSize & { id: string };
  /** The wall's live holds to pick from; null when this problem's holds can't change (it is on an older photo). */
  live: SprayHold[] | null;
  problem: SprayProblem | null;
  go: Go;
  useGuard: UseGuard;
  reload: () => Promise<SprayProblem | null>;
  /** Fetch the wall's holds again: after a hold was refused as gone, and when the window comes back into focus. */
  refreshLive: () => void;
};

/** A hold that is gone from the wall is dropped from the picks; this is what the rest of the picks look like without it. */
const startState = (problem: SprayProblem | null, backup: Backup | null) =>
  backup ? pick(initPick(), { type: 'load', holds: backup.picks.map((p) => ({ id: p.h, role: p.r, removed: false, n: p.n })) }) : problem ? pick(initPick(), { type: 'load', holds: problem.holds }) : initPick();

function SetterBody({ wallId, wallName, angleDeg, gymName, photo: photoMeta, live, problem, go, useGuard, reload, refreshLive }: BodyProps) {
  const actions = useProblemActions();
  const glass = useSprayGlass();
  const photo = useMemo<PhotoSize>(() => ({ width: photoMeta.width, height: photoMeta.height }), [photoMeta.width, photoMeta.height]);
  const scope = problem ? `edit:${problem.id}` : `new:${wallId}`;
  const me = useMe();
  // Whose work this is, as the screen opened: a save refused because they were signed out is still kept as theirs.
  const [user] = useState(() => me.data?.id ?? '');
  const [backup] = useState(() => readBackup(user, scope));
  const [pk, dispatchPick] = useReducer(pick, undefined, () => startState(problem, backup));
  const [f, dispatchForm] = useReducer(form, undefined, () => backup?.form ?? initForm(problem));
  // The picks as loaded, with holds already off the wall left out: only a change from these is a change to the holds.
  const [initialPicks] = useState(() => pickedHolds(startState(problem, null)));
  const [step, setStep] = useState<Step>('holds');
  const [newId] = useState(() => crypto.randomUUID());
  const [sentIt, setSentIt] = useState(false);
  const [unsavedId, setUnsavedId] = useState<string | null>(null);
  const [k, setK] = useState(1);
  const [zoomed, setZoomed] = useState(false);
  const [saving, setSaving] = useState(false);
  const once = useRef(makeOnce()).current;
  const savedRef = useRef(false);
  const leaveTo = useSprayDone(go);
  // To the saved problem: a new one takes the editor's place; an edit goes back to the page it was opened from, so Back doesn't show it twice.
  const openSaved = (id: string) => (problem ? leaveTo(`/spray/problem/${encodeURIComponent(id)}`) : go(`/spray/problem/${encodeURIComponent(id)}`, { replace: true }));
  const lastKind = useRef<SaveKind>('draft');
  const [error, setError] = useState<unknown>(null);
  const [asking, setAsking] = useState(false);
  const [goneNote, setGoneNote] = useState(false);
  const { url, failed, retry } = usePhotoUrl(photoMeta.id);
  const presets = useFootRules(wallId).data?.presets ?? [];
  const dropped = problem ? loadDropped(problem.holds) : 0;
  const canPickHolds = live !== null;

  const picked = pickedHolds(pk);
  const changedHolds = holdsChanged(picked, initialPicks, canPickHolds);
  const dirty = isDirty({ problem, form: f, picked, initialPicks, canPick: canPickHolds });
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const guard = useGuard(() => dirtyRef.current && !savedRef.current);

  // Unsaved work is kept on this phone shortly after each change, so it comes back if the app is closed mid-way; it is dropped
  // once there is nothing unsaved, once it is saved, and when the person chooses Leave.
  useEffect(() => {
    if (!dirty) return clearBackup(user, scope);
    const t = setTimeout(() => {
      if (!savedRef.current) writeBackup(user, scope, { form: f, picks: pickedHolds(pk) });
    }, 400);
    return () => clearTimeout(t);
  }, [dirty, f, pk, user, scope]);

  // The wall's holds can change while this is open (staff save the holds again): drop any picked hold that has gone, and say so.
  useEffect(() => {
    if (!live) return;
    const ids = new Set(live.map((h) => h.id));
    const gone = [...pk.roles.keys()].filter((id) => !ids.has(id));
    if (gone.length === 0) return;
    dispatchPick({ type: 'drop', ids: gone });
    setGoneNote(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  // Coming back to the window on the pick step looks at the wall again.
  useEffect(() => {
    if (step !== 'holds' || !canPickHolds) return;
    window.addEventListener('focus', refreshLive);
    return () => window.removeEventListener('focus', refreshLive);
  }, [step, canPickHolds, refreshLive]);

  const order = useMemo(() => (live ? selectionOrder(live, photo) : []), [live, photo]);
  const pointsOf = useMemo(() => new Map((live ?? []).map((h) => [h.id, h.points] as const)), [live]);
  const marks: ProblemHold[] = canPickHolds
    ? picked.flatMap((h) => {
        const points = pointsOf.get(h.h);
        return points ? [{ id: h.h, role: h.r, points: [...points], removed: false, n: h.n }] : [];
      })
    : (problem?.holds ?? []);
  const counts = pickCounts(pk);
  // A problem opened for editing keeps its holds as they are until they are touched, so its name and details stay editable.
  const holdsProblem = canPickHolds && (!problem || changedHolds) ? pickProblem(pk) : null;
  const issue = formIssue(f);

  const findTarget = (norm: readonly [number, number], scale: number) => {
    const h = live ? holdAt(live, [norm[0], norm[1]], photo, HIT_PX / scale) : null;
    return h ? ({ kind: 'hold', id: h.id, selected: false } as const) : ({ kind: 'empty' } as const);
  };
  const onKey = (e: KeyboardEvent, ctx: KeyContext): boolean => {
    if (e.key !== 'Enter') return false;
    if (e.repeat) return true;
    const h = live ? holdAt(live, [ctx.centre[0], ctx.centre[1]], photo, HIT_PX / ctx.k) : null;
    if (h) dispatchPick({ type: 'tap', id: h.id, t: Date.now() });
    return true;
  };

  async function submit(kind: SaveKind, baseVersion?: number, overwrite?: boolean) {
    lastKind.current = kind;
    await once(async () => {
      setSaving(true);
      setError(null);
      try {
        const saved = await runSave({ problem, form: f, picked, holdsChanged: changedHolds, kind, photoId: photoMeta.id, newId, wallId, baseVersion, overwrite }, actions);
        savedRef.current = true;
        clearBackup(user, scope);
        // `I sent it`: the send goes through the same queue as any log, so it is kept if there is no signal.
        const log = sentItLog({ kind, sentIt, saved, userId: me.data?.id ?? '', clientId: crypto.randomUUID(), now: Date.now() });
        if (log && log.userId && (await actions.sentIt(log)) === 'unsaved') {
          // Published, but the send could not be kept anywhere: say so instead of leaving silently.
          setUnsavedId(saved.id);
          return;
        }
        openSaved(saved.id);
      } catch (e) {
        const o = e as { status?: unknown; code?: unknown; reason?: unknown };
        if (o.status === 401) writeBackup(user, scope, { form: f, picks: picked });
        if (o.code === 'not_current' || (o.code === 'invalid' && o.reason === 'hold_gone')) refreshLive();
        setError(e);
      } finally {
        setSaving(false);
      }
    });
  }

  async function loadSaved() {
    setAsking(false);
    const fresh = await reload().catch(() => null);
    if (!fresh) return setError(new TypeError('offline'));
    // The parent swaps in the fresh problem, which remounts this body with it.
    setError(null);
  }

  const top = useRef<HTMLDivElement>(null);
  const goStep = (s: Step) => {
    setError(null);
    setStep(s);
    // The steps share one scroller: each opens at its top, not where the last one was left.
    const scroller = top.current?.closest('[data-setter-scroll]');
    if (scroller) scroller.scrollTop = 0;
  };
  // The header Back steps back one step past the first; mid-save it does nothing, as the Check step's own Back is off then.
  const stepBack = useContext(StepBack);
  useEffect(() => {
    if (!stepBack) return;
    stepBack.current = () => stepBackFirst(step, saving, goStep);
    return () => {
      stepBack.current = noStep;
    };
  });
  const names = f.tags.map((t) => tagName(BUILTIN_SETTER_TAGS, t));
  const summary: Summary = { name: f.name.trim(), grade: f.grade, rule: footRuleLabel(f.footKey, f.footText.trim() || null), roles: roleSummaryText(counts), tags: names, angleDeg };
  const ratio = { aspectRatio: `${photo.width} / ${photo.height}`, maxHeight: step === 'holds' ? '55dvh' : '45dvh' };

  const photoNode = (mode: 'edit' | 'view', dim: boolean) =>
    url ? (
      <PhotoViewer
        photo={photo}
        url={url}
        alt={`Photo of ${wallName}, the ${angleDeg}° spray wall at ${gymName}`}
        mode={mode}
        touch={mode === 'edit' || zoomed ? 'none' : 'pan-y'}
        wheel={mode === 'edit' ? 'always' : 'gated'}
        help={mode === 'edit' ? pickHelp : undefined}
        findTarget={mode === 'edit' ? findTarget : undefined}
        onIntent={mode === 'edit' ? (intent) => intent.kind === 'tap' && intent.target.kind === 'hold' && dispatchPick({ type: 'tap', id: intent.target.id, t: Date.now() }) : undefined}
        onKey={mode === 'edit' ? onKey : undefined}
        onSettle={(s) => {
          setK(s.k);
          setZoomed(s.zoomed);
        }}
        className="w-full bg-tile"
        style={ratio}
      >
        <ProblemLayer holds={marks} allHolds={mode === 'edit' ? (live ?? undefined) : undefined} photo={photo} k={k} dim={dim} chosen={mode === 'edit' ? pk.chosen : null} />
      </PhotoViewer>
    ) : failed ? (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load the photo.</p>
        <button type="button" onClick={retry} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </Quiet>
    ) : (
      <div className="grid w-full place-items-center bg-tile text-[15px] text-fg-muted" style={ratio} aria-busy="true">Loading the photo</div>
    );

  return (
    <div ref={top} className="flex flex-col">
      {/* Fixed at the top of the scrolling screen, so the question is in view whatever step or scroll position it comes up at. */}
      {guard.blocked && (
        <div data-leave-prompt className="sticky top-0 z-20 bg-bg shadow-[0_1px_0_var(--hair)]">
          <Ask name="leave" text={leavePrompt} yes="Leave" no="Stay" discards onYes={() => { clearBackup(user, scope); guard.proceed(); }} onNo={guard.stay} />
        </div>
      )}
      {backup && <p data-restored role="status" className="px-4 pt-3 text-[15px] leading-[1.4]">Your unsaved problem is back, as you left it.</p>}
      {step === 'holds' && (
        <div data-holds className="flex flex-col gap-3 pb-6">
          <StepLine step="holds" />
          {photoNode(canPickHolds ? 'edit' : 'view', marks.length > 0)}
          {canPickHolds ? (
            <>
              <div className="flex px-4">
                <Segmented
                  label="Role"
                  value={pk.active}
                  options={ROLE_ORDER.map((r) => ({ value: r, label: `${ROLE_WORD[r]} ${counts[r]}` }))}
                  onChange={(role) => dispatchPick({ type: 'active', role })}
                />
              </div>
              {glass ? (
                // Map-first: the one glass switch, in a kit row.
                <div className="mx-4 overflow-hidden rounded-[14px] bg-white/[0.06]">
                  <SwitchRow label="Number the holds" on={pk.numbered} onToggle={() => dispatchPick({ type: 'number', on: !pk.numbered })} data="number-holds" />
                </div>
              ) : (
              <button type="button" role="switch" aria-checked={pk.numbered} data-number-holds onClick={() => dispatchPick({ type: 'number', on: !pk.numbered })} className={`vekt-press mx-4 flex min-h-11 items-center justify-between gap-3 text-[15px] ${RING}`}>
                Number the holds
                <span aria-hidden="true" className={`relative h-6 w-10 shrink-0 rounded-full ring-1 ring-inset ring-hair-strong ${pk.numbered ? 'bg-fg' : 'bg-tile'}`}>
                  <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-bg shadow-[0_1px_3px_rgb(0_0_0/0.3)] motion-safe:transition-transform motion-safe:duration-100 ${pk.numbered ? 'translate-x-4' : ''}`} />
                </span>
              </button>
              )}
              <HoldPicker order={order} state={pk} dispatch={dispatchPick} />
              {dropped > 0 && <p className="px-4 text-[15px] leading-[1.4]">{droppedLine(dropped)}</p>}
              {goneNote && <p data-gone-note role="status" className="px-4 text-[15px] leading-[1.4]">{holdGoneNote}</p>}
              <p data-reason className="px-4 text-[15px] leading-[1.4]">{pk.notice ? notice(pk.notice) : holdsProblem ? roleProblem(holdsProblem) : ''}</p>
            </>
          ) : (
            <p className="px-4 text-[15px] leading-[1.4]">{problem && problem.own && !problem.canDelete ? holdsLocked : saveError({ code: 'not_current' })}</p>
          )}
          <p role="status" aria-live="polite" className="sr-only">{pk.notice ? notice(pk.notice) : roleSummaryText(counts)}</p>
          <div className="px-4">
            <SprayPill data-next disabled={holdsProblem !== null} onClick={() => goStep('details')} plain={BTN} glassClass={FORWARD}>Next</SprayPill>
          </div>
        </div>
      )}
      {step === 'details' && <DetailsStep form={f} dispatch={dispatchForm} angleDeg={angleDeg} issue={issue} presets={presets} onBack={() => goStep('holds')} onNext={() => goStep('check')} />}
      {step === 'check' && (
        <CheckStep
          kind={problem ? problem.status : 'new'}
          canPublish={!problem || problem.photo.current}
          busy={saving}
          summary={summary}
          sentIt={sentIt}
          onSentIt={setSentIt}
          error={
            unsavedId !== null ? (
              <div className="flex flex-col items-start gap-1 px-4 pt-3">
                <p role="status" className="text-[15px] leading-[1.4]">{sentUnsaved}</p>
                <SprayPill onClick={() => openSaved(unsavedId)} plain={BTN}>Open the problem</SprayPill>
              </div>
            ) :
            error !== null &&
            (asking ? (
              <Ask name="load-saved" text="Load the saved version? Your changes on this phone will be lost." yes="Load the saved version" no="Cancel" discards onYes={() => void loadSaved()} onNo={() => setAsking(false)} />
            ) : (
              <ProblemSaveError error={error} onLoad={() => setAsking(true)} onKeep={() => void submit(lastKind.current, (error as ProblemError).version, true)} />
            ))
          }
          onDraft={() => void submit('draft')}
          onPublish={() => void submit('publish')}
          onChanges={() => void submit('changes')}
          onBack={() => goStep('details')}
        >
          {photoNode('view', true)}
        </CheckStep>
      )}
    </div>
  );
}

type Source = { mode: 'new'; page: SprayWallPage } | { mode: 'edit'; problem: SprayProblem };

/** Loads the wall's live holds when they can change, and holds the body up once everything is in. */
function Loader({ source, go, useGuard, reload }: { source: Source; go: Go; useGuard: UseGuard; reload: () => Promise<SprayProblem | null> }) {
  const problem = source.mode === 'edit' ? source.problem : null;
  const photoMeta = source.mode === 'edit' ? source.problem.photo : source.page.wall.photo!;
  const needHolds = source.mode === 'new' || source.problem.canEditHolds;
  const q = useHolds(photoMeta.id, needHolds);
  const first = useRef<SprayHold[] | null>(null);
  // The latest holds that loaded: a refetch replaces them (staff may have saved the wall again), and a failed one keeps the last good set.
  if (needHolds && q.data) first.current = q.data.holds;
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || q.error instanceof TypeError;
  const live = needHolds ? first.current : null;

  if (needHolds && !live) {
    if (offline)
      return (
        <Quiet>
          <p role="status" className="text-[17px] leading-[1.4]">You're offline. Setting a problem needs a connection.</p>
          <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
        </Quiet>
      );
    if (q.data === null)
      return (
        <Quiet>
          <p data-spray-missing className="text-[17px] leading-[1.4]">This photo isn't available.</p>
        </Quiet>
      );
    if (q.isPending) return <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the holds</p></Quiet>;
    return (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load the holds.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </Quiet>
    );
  }
  if (source.mode === 'new' && (live?.length ?? 0) < SPRAY_PROBLEM_HOLDS_MIN) return <Quiet><p data-no-holds className="text-[17px] leading-[1.4]">{noHolds}</p></Quiet>;

  const wall = source.mode === 'edit' ? { id: source.problem.wall.id, name: source.problem.wall.name, angleDeg: source.problem.wall.angleDeg, gym: source.problem.gym.name } : { id: source.page.wall.id, name: source.page.wall.name, angleDeg: source.page.wall.angleDeg, gym: source.page.gym.name };
  return (
    <SetterBody
      key={problem ? `${problem.id}:${problem.version}` : 'new'}
      wallId={wall.id}
      wallName={wall.name}
      angleDeg={wall.angleDeg}
      gymName={wall.gym}
      photo={photoMeta}
      live={live}
      problem={problem}
      go={go}
      useGuard={useGuard}
      reload={reload}
      refreshLive={() => void q.refetch()}
    />
  );
}

/** The screen for a new problem (`wallId`) or an edit (`problemId`). Router-free: links go through `go`, the back control comes in as `back`. */
export function ProblemSetterView({ wallId, problemId, go, back, useGuard = noGuard }: { wallId?: string; problemId?: string; go: Go; back?: ReactNode; useGuard?: UseGuard }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  const editing = problemId !== undefined;
  const pq = useProblem(problemId ?? '', ok && editing, false);
  const wq = useSprayWall(wallId ?? '', ok && !editing, false);
  const q = editing ? pq : wq;
  const [fresh, setFresh] = useState<SprayProblem | null>(null);
  // Once the problem has loaded, its own copy is the truth: a later refetch doesn't replace what is being edited.
  const firstProblem = useRef<SprayProblem | null>(null);
  if (pq.data && !firstProblem.current) firstProblem.current = pq.data;
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || q.error instanceof TypeError;
  const what = editing ? 'problem' : 'spray wall';
  const stepBack = useRef<() => boolean>(noStep);

  let body: ReactNode;
  if ((!me.isPending && !me.isError && !ok) || signedOut(q.error))
    body = (
      <Quiet>
        <p className="text-[17px] leading-[1.4]">Sign in to set a problem.</p>
        <A href="/onboarding" go={go} className={sprayTextButton('vekt-cta text-[15px]')}>{user ? 'Finish profile' : 'Sign in'}</A>
      </Quiet>
    );
  else if (offline && !firstProblem.current)
    body = (
      <Quiet>
        <p role="status" className="text-[17px] leading-[1.4]">You're offline. Setting a problem needs a connection.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </Quiet>
    );
  else if (q.data === null && !firstProblem.current)
    body = (
      <Quiet>
        <p data-spray-missing className="text-[17px] leading-[1.4]">This {what} isn't available.</p>
        <A href="/" go={go} className={sprayTextButton(TEXT_BUTTON)}>Back to the map</A>
      </Quiet>
    );
  else if ((me.isPending || q.isPending) && !firstProblem.current) body = <Quiet><p className="text-[15px] text-fg-muted" aria-busy="true">Loading the {what}</p></Quiet>;
  else if ((q.isError || me.isError || q.data === undefined) && !firstProblem.current)
    body = (
      <Quiet>
        <p role="alert" className="text-[17px] font-semibold">Couldn't load the {what}.</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>Try again</button>
      </Quiet>
    );
  else if (editing) {
    const p = fresh ?? firstProblem.current ?? pq.data!;
    body = !p.canEdit ? (
      <Quiet><p data-not-yours className="text-[17px] leading-[1.4]">{notYours}</p></Quiet>
    ) : (
      <Loader
        source={{ mode: 'edit', problem: p }}
        go={go}
        useGuard={useGuard}
        reload={async () => {
          const r = await pq.refetch();
          const next = r.isError ? null : (r.data ?? null);
          if (next) setFresh(next);
          return next;
        }}
      />
    );
  } else {
    const page = wq.data!;
    body =
      page.wall.status !== 'published' || !page.wall.photo ? (
        <Quiet><p data-not-published className="text-[17px] leading-[1.4]">{notPublished}</p></Quiet>
      ) : (
        <Loader source={{ mode: 'new', page }} go={go} useGuard={useGuard} reload={async () => null} />
      );
  }

  return (
    <StepBack.Provider value={stepBack}>
      <SprayFrame name="setter" title={editing ? 'Edit problem' : 'Set a problem'} back={back}>
        <div data-setter-scroll className="absolute inset-0 flex flex-col overflow-y-auto">
          <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col">{body}</div>
        </div>
      </SprayFrame>
    </StepBack.Provider>
  );
}

/** The setter's header Back: one step back past the first step, else away from the screen. */
function SetterBack({ go, fallback }: { go: Go; fallback: string }) {
  const stepBack = useContext(StepBack);
  return <SprayBack go={go} fallback={fallback} first={() => stepBack?.current() ?? false} />;
}

function useLeaveGuard(isDirty: () => boolean): Guard {
  const b = useBlocker({ shouldBlockFn: () => isDirty(), enableBeforeUnload: () => isDirty(), withResolver: true });
  return b.status === 'blocked' ? { blocked: true, proceed: b.proceed, stay: b.reset } : { blocked: false, proceed: () => {}, stay: () => {} };
}

export function ProblemNewScreen() {
  const router = useRouter();
  const { wallId } = useParams({ from: '/spray/$wallId/new' });
  const go: Go = (href, opts) => void router.navigate(navigateOptions(href, opts));
  return <ProblemSetterView wallId={wallId} go={go} back={<SetterBack go={go} fallback={`/spray/${encodeURIComponent(wallId)}`} />} useGuard={useLeaveGuard} />;
}

export function ProblemEditScreen() {
  const router = useRouter();
  const { problemId } = useParams({ from: '/spray/problem/$problemId/edit' });
  const go: Go = (href, opts) => void router.navigate(navigateOptions(href, opts));
  return <ProblemSetterView problemId={problemId} go={go} back={<SetterBack go={go} fallback={`/spray/problem/${encodeURIComponent(problemId)}`} />} useGuard={useLeaveGuard} />;
}
