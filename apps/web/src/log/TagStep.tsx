// The tag step (spec 2026-12-03-climber-dna-design, section 6): after a send, "What did it use?", one climb at a
// time, hardest first. Each chip tap saves the climb's whole row at once through the offline tag queue. When the
// climb is the scout target, the scout step's grade question sits above the rows and "Send scout" votes with them.
// A send still queued offline is asked too, with no scout step: its tags wait in the queue behind the send.
import { useLayoutEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { DNA_SKILLS, MAX_TAG_CLIMBS, MyTagsSchema, type ClimbTag, type LogAccepted, type MyTags, type ScoutResponse, type SkillsByStrand, type Strand, type StyleId } from '@vekt/shared';
import { SCOUT_CAP } from '@vekt/shared/scout';
import { PROFILE_KEY } from '../profile/useProfile';
import { scoutTarget, type Scoutable } from './scout';
import { skillLabel, suggestions, tagOrder } from './tags';
import { tagQueue } from './tagQueue';
import type { TickRun } from './TickMoment';

type TagKey = keyof ClimbTag;

const ROWS: { key: TagKey; strand: Strand; label: string }[] = [
  { key: 'terrain', strand: 'terrain', label: 'Terrain' },
  { key: 'hold', strand: 'holds', label: 'Holds' },
  { key: 'movement', strand: 'movement', label: 'Movement' },
];

const EMPTY: ClimbTag = { terrain: null, hold: null, movement: null };
const NONE: SkillsByStrand = { terrain: [], hold: [], movement: [] };

const CHOICE = 'vekt-press inline-flex min-h-11 items-center justify-center rounded-xl border-2 px-3 text-[15px] font-semibold';
/** A skill chip: narrower than CHOICE so three and More share a 375 px line. `truncate` only lets ChipRow measure a name that doesn't fit. */
const CHIP = 'vekt-press inline-flex min-h-11 min-w-0 flex-auto items-center justify-center rounded-xl border-2 px-1.5 text-[14px] font-semibold';
const chosen = (on: boolean) => (on ? 'border-indigo bg-indigo text-white' : 'border-hair');
const LINK = 'vekt-press inline-flex min-h-11 items-center px-2 text-[15px] font-medium underline underline-offset-4';
const GRADE_CHOICES = [
  { offset: -1, text: 'Softer' },
  { offset: 0, text: 'As set' },
  { offset: 1, text: 'Harder' },
] as const;

/** "V5" reads 5; "V?" and anything else reads ungraded. */
const gradeOf = (s: Scoutable) => {
  const m = /^V(\d+)$/.exec(s.grade);
  return m ? Number(m[1]) : null;
};

async function fetchTags(climbIds: string[]): Promise<MyTags | null> {
  try {
    const res = await fetch(`/api/me/tags?climbs=${climbIds.map(encodeURIComponent).join(',')}`, { credentials: 'same-origin' });
    return res.ok ? (MyTagsSchema.parse(await res.json()) as MyTags) : null;
  } catch {
    return null; // offline: every climb reads untagged, unless this device tagged it
  }
}

/** The server's tags for these climbs, and the ones this player saved on this device that the server has not taken yet. */
async function loadTags(climbIds: string[], userId: string) {
  const [server, pending] = await Promise.all([fetchTags(climbIds), tagQueue.pending(userId)]);
  return { server, pending };
}

/**
 * The sent climbs to ask about, once each, and the scout target among them. `accepted` null: the send is still
 * queued offline, so every logged climb is asked and none is scouted (scouting needs a send the server counted).
 */
function useClimbsToTag(run: TickRun, accepted: LogAccepted[] | null, userId: string) {
  const kept = accepted ? new Set(accepted.map((a) => a.clientId)) : null;
  const target = accepted ? scoutTarget(accepted, run.scoutables ?? []) : null;
  const sent = (run.scoutables ?? []).filter((s) => !kept || kept.has(s.clientId));
  // One entry per climb; a climb logged twice keeps the scout target's entry.
  const byClimb = new Map<string, Scoutable>();
  for (const s of sent) if (!byClimb.has(s.climbId) || s.clientId === target?.clientId) byClimb.set(s.climbId, s);
  // Only the first MAX_TAG_CLIMBS (the scout target first) are asked: the server reads no more at once, and a
  // climb whose saved row went unread must not be asked from empty, where one tap would overwrite that row.
  const all = [...byClimb.values()];
  const climbs = [...all.filter((s) => s.clientId === target?.clientId), ...all.filter((s) => s.clientId !== target?.clientId)].slice(0, MAX_TAG_CLIMBS);
  const asked = climbs.map((s) => s.climbId);
  // Fetched fresh for every sheet (a climb tagged a minute ago must read tagged), then once only: a refetch mid-step would reorder it.
  const tags = useQuery({ queryKey: ['tags', userId, asked], queryFn: () => loadTags(asked, userId), enabled: asked.length > 0, retry: false, gcTime: 0, staleTime: 0, refetchOnMount: 'always', refetchOnWindowFocus: false, refetchOnReconnect: false });
  const server = tags.data?.server ?? null;
  const pending = tags.data?.pending ?? {};
  /** This player's own row for a climb: the device's unsent one wins, being newer than the server's. All three cleared reads untagged. */
  const own = (climbId: string): ClimbTag | null => {
    const row = pending[climbId] ?? server?.climbs[climbId]?.own ?? null;
    return row && (row.terrain !== null || row.hold !== null || row.movement !== null) ? row : null;
  };
  // A climb tagged before is left out, unless it is the scout target: its vote is asked here.
  const tagged = new Set(climbs.filter((s) => s.clientId !== target?.clientId && own(s.climbId)).map((s) => s.clientId));
  const order = tags.isSuccess ? tagOrder(climbs, gradeOf, tagged, target?.clientId ?? null) : [];
  return { order, target, server, own };
}

/** `accepted` null: the send is queued offline. Needs a signed-in player, whose tags these are. */
export function TagStep({ run, accepted, userId, onDone }: { run: TickRun; accepted: LogAccepted[] | null; userId: string; onDone: () => void }) {
  const { order, target, server, own } = useClimbsToTag(run, accepted, userId);
  const [at, setAt] = useState(0);
  const [paid, setPaid] = useState<number | null>(null);
  const climb = order[at];
  const next = () => {
    setAt((i) => i + 1);
    if (at + 1 >= order.length) onDone();
  };
  const left = order.length - at - 1;
  return (
    <>
      {paid !== null && (
        <p data-scout-result role="status" className="text-center text-[16px] font-semibold text-yours">
          {paid > 15 ? `+${paid} XP: scout, accurate` : `+${paid} XP scout`}
        </p>
      )}
      {climb && (
        <ClimbTags
          key={climb.clientId}
          climb={climb}
          userId={userId}
          scout={climb.clientId === target?.clientId}
          start={own(climb.climbId) ?? EMPTY}
          common={server?.climbs[climb.climbId]?.common ?? NONE}
          usual={server?.usual ?? NONE}
          onPaid={setPaid}
          onNext={next}
        />
      )}
      {climb && left > 0 && (
        <p data-tag-more className="-mt-2 text-center text-[14px] text-fg-muted">
          {left} more to tag
        </p>
      )}
    </>
  );
}

type ClimbTagsProps = {
  climb: Scoutable;
  userId: string;
  scout: boolean;
  start: ClimbTag;
  common: SkillsByStrand;
  usual: SkillsByStrand;
  onPaid: (xp: number) => void;
  onNext: () => void;
};

/** One climb: the scout question when it is the scout target, then a row of chips per strand, Send scout and Skip. */
function ClimbTags({ climb, userId, scout, start, common, usual, onPaid, onNext }: ClimbTagsProps) {
  const qc = useQueryClient();
  const [tag, setTag] = useState<ClimbTag>(start);
  // No wall knows its terrain yet, so that row waits behind a tap unless this climb already has one.
  const [terrain, setTerrain] = useState(start.terrain !== null);
  const [offset, setOffset] = useState<-1 | 0 | 1 | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = (key: TagKey, id: StyleId) => {
    const row = { ...tag, [key]: tag[key] === id ? null : id };
    setTag(row);
    // Saved at once; the queue sends it when it can. Nothing here waits for it.
    void tagQueue
      .put(userId, climb.climbId, row)
      .then(() => tagQueue.flush(userId))
      .catch(() => undefined);
  };

  async function sendScout() {
    setBusy(true);
    const styles = [tag.hold, tag.movement].filter((s): s is StyleId => s !== null);
    try {
      const res = await fetch(`/api/climbs/${encodeURIComponent(climb.climbId)}/scout`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ gradeOffset: offset, styles }),
      });
      if (res.ok) {
        const body = (await res.json()) as ScoutResponse;
        qc.invalidateQueries({ queryKey: PROFILE_KEY });
        qc.invalidateQueries({ queryKey: ['gym'] }); // the wall sheet's "Scout: n of 5"
        onPaid(body.xp);
      } // 403 / 409: the window moved on; move on quietly
    } catch {
      // offline: the vote is not sent; move on
    }
    onNext();
  }

  return (
    <section
      data-tag-step
      data-scout-step={scout ? '' : undefined}
      aria-label="What did it use?"
      className="flex w-full flex-col gap-2 rounded-2xl border-2 border-hair p-3"
    >
      {scout && (
        <>
          <p className="text-[16px] font-semibold">
            Be one of the first {SCOUT_CAP} to scout {climb.grade} {climb.holdName}.
          </p>
          <div role="group" aria-label="Grade against the setter" className="flex gap-2">
            {GRADE_CHOICES.map((g) => (
              <button
                key={g.offset}
                type="button"
                aria-pressed={offset === g.offset}
                onClick={() => setOffset(offset === g.offset ? null : g.offset)}
                className={`${CHOICE} flex-1 ${chosen(offset === g.offset)}`}
              >
                {g.text}
              </button>
            ))}
          </div>
        </>
      )}
      {/* -my-1.5: the 44 px "+ Terrain" target may overhang the gaps rather than add height. */}
      <div className="-my-1.5 flex items-center justify-between gap-2">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-[16px] font-semibold">What did it use?</span>
          {/* The scout line above already names the climb. */}
          {!scout && (
            <span className="text-[14px] text-fg-muted">
              {climb.grade} {climb.holdName}
            </span>
          )}
        </p>
        {!terrain && (
          <button type="button" onClick={() => setTerrain(true)} className={`${LINK} shrink-0`}>
            + Terrain
          </button>
        )}
      </div>
      {ROWS.filter((row) => row.key !== 'terrain' || terrain).map(({ key, strand, label }) => (
        <ChipRow
          key={key}
          tagKey={key}
          label={label}
          suggested={suggestions(strand, common[key], usual[key])}
          all={DNA_SKILLS[strand]}
          picked={tag[key]}
          onPick={(id) => pick(key, id)}
        />
      ))}
      <div className="flex items-center gap-2">
        {scout && (
          <button
            type="button"
            disabled={busy || (offset === null && tag.hold === null && tag.movement === null)}
            onClick={() => void sendScout()}
            className="vekt-press min-h-11 flex-1 rounded-xl bg-indigo px-3 text-[15px] font-bold text-white disabled:opacity-50"
          >
            Send scout
          </button>
        )}
        <button type="button" disabled={busy} onClick={onNext} className={`${LINK} ${scout ? '' : 'ml-auto'}`}>
          Skip
        </button>
      </div>
    </section>
  );
}

type ChipRowProps = { tagKey: TagKey; label: string; suggested: StyleId[]; all: readonly StyleId[]; picked: StyleId | null; onPick: (id: StyleId) => void };

/**
 * One strand: its label, then three suggestions and More on one line. When three names don't fit the line whole
 * (long ones on a phone), it shows two. More shows all six, which may wrap.
 */
function ChipRow({ tagKey, label, suggested, all, picked, onPick }: ChipRowProps) {
  const [open, setOpen] = useState(false);
  const [fit, setFit] = useState(suggested.length);
  const line = useRef<HTMLDivElement>(null);
  const shown = open ? [...all] : suggested.slice(0, fit);
  // A skill picked before (scout target already tagged) stays in view, in the last chip's place.
  const ids = picked && !shown.includes(picked) ? [...shown.slice(0, -1), picked] : shown;
  // Measured before paint: a cut-off name drops the last suggestion, so no name is ever cut.
  useLayoutEffect(() => {
    if (open || fit <= 1 || !line.current) return;
    const cut = [...line.current.querySelectorAll('[data-chip-name]')].some((el) => el.scrollWidth > el.clientWidth);
    if (cut) setFit((n) => n - 1);
  });
  return (
    <div role="group" aria-label={label} data-tag-row={tagKey} className="flex flex-col gap-0.5">
      <p className="text-[13px] leading-4 font-bold text-fg-muted">{label}</p>
      <div ref={line} className={`flex gap-1 ${open ? 'flex-wrap' : ''}`}>
        {ids.map((id) => (
          <button key={id} type="button" aria-pressed={picked === id} onClick={() => onPick(id)} className={`${CHIP} ${chosen(picked === id)}`}>
            <span data-chip-name className="truncate">
              {skillLabel(id)}
            </span>
          </button>
        ))}
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="vekt-press inline-flex min-h-11 shrink-0 items-center px-1 text-[15px] font-medium underline underline-offset-4">
            More
          </button>
        )}
      </div>
    </div>
  );
}
