// The stats block in a section's sheet: the two scores, how close the fight is, and one sentence on
// what it takes to win the section and what that costs elsewhere. Pure, so the copy is tested without a screen.
import { takeSection, type SectionRaw, type TakeResult } from '@vekt/engine';
import { withThe, type CrewMapDTO } from '@vekt/shared';
import { sectionBase } from './areaName';
import { sectionInk } from './crewMapView';
import { readableInk } from './print';
import { subject, type Part, type Who } from './territoryCopy';

type Section = CrewMapDTO['sections'][number];

/** Past this many sends the sentence says "More than 5 sends". */
const SEND_CAP = 5;
/** Sections named in the knock-on before it becomes "and N more". */
const NAMED = 2;

/** Every section's raw scores by side, with today's holder as the tie-break. */
export const sectionRaws = (map: CrewMapDTO): SectionRaw[] =>
  map.sections.map((s) => ({ id: s.regionId, raw: new Map(s.standings.map((r) => [r.side, r.raw])), ...(s.holder ? { prevHolder: s.holder } : {}) }));

type Entry = { side: string; score: number };
const entry = (s: Section['standings'][number]): Entry => ({ side: s.side, score: Math.round(s.adjusted) });
const rivalOf = (s: Section) => s.standings.find((r) => r.side !== s.holder);

/** The holder's adjusted score over holder plus runner-up. With no runner-up it is 1. */
export function sectionShare(s: Section): number {
  const holder = s.standings.find((r) => r.side === s.holder);
  const rival = rivalOf(s);
  if (!holder || !rival || holder.adjusted + rival.adjusted <= 0) return 1;
  return holder.adjusted / (holder.adjusted + rival.adjusted);
}

export type SectionStats = { holder: Entry | null; runnerUp: Entry | null; share: number; sentence: Part[] | null };

const sends = (n: number) => `${n} ${n === 1 ? 'send' : 'sends'}`;

export function sectionStats(map: CrewMapDTO, regionId: string, w: Who, perSend: number): SectionStats {
  const s = map.sections.find((x) => x.regionId === regionId);
  if (!s) return { holder: null, runnerUp: null, share: 1, sentence: null };
  const holderRow = s.standings.find((r) => r.side === s.holder);
  const rivalRow = rivalOf(s);
  const holder = s.holder && holderRow ? entry(holderRow) : null;
  const runnerUp = rivalRow ? entry(rivalRow) : null;
  const share = sectionShare(s);
  const sentence = w.mine === null ? null : sentenceFor(map, s, w, perSend, holder, runnerUp);
  return { holder, runnerUp, share, sentence };
}

const paint = (id: string, w: Who): Part =>
  id === w.mine ? { t: subject(id, w), ink: 'c' } : { t: subject(id, w), hex: readableInk(sectionInk(id, w.mine, w.sides) ?? '#8C8A84') };

function sentenceFor(map: CrewMapDTO, s: Section, w: Who, perSend: number, holder: Entry | null, runnerUp: Entry | null): Part[] {
  const mine = w.mine!;
  const base = sectionBase(s.name);
  const raws = sectionRaws(map);
  if (s.holder === mine) {
    // The runner-up pays a smaller divisor, so the holder's score can sit at or below it: no margin to claim then.
    const margin = holder && runnerUp ? holder.score - runnerUp.score : 0;
    const out: Part[] = [{ t: 'You', ink: 'c' }, { t: ` hold ${withThe(base)}${margin > 0 ? ` by ${margin}` : ''}.` }];
    const closing = s.contested && runnerUp ? takeSection(raws, s.regionId, runnerUp.side, perSend, SEND_CAP).sends : null;
    if (closing !== null) out.push({ t: ' ' }, paint(runnerUp!.side, w), { t: ` is ${sends(closing)} from taking it.` });
    return out;
  }
  const take = takeSection(raws, s.regionId, mine, perSend, SEND_CAP);
  const open = s.holder === null;
  if (take.sends === null) return [{ t: `${open ? 'Open. ' : ''}More than ${sends(SEND_CAP)}.` }];
  if (open) return [{ t: `Open. ${sends(take.sends)} takes it.` }];
  // On an exact tie the client's allocation can put the viewer ahead of the server's holder: still one send to be sure.
  return [{ t: `${sends(Math.max(1, take.sends))} takes ${withThe(base)}.` }, ...knockOn(take, map, w)];
}

/** "The Pearl would go to Redpoint, the Wave Wall would go open, and 1 more wall would change hands." */
function knockOn({ loses }: TakeResult, map: CrewMapDTO, w: Who): Part[] {
  if (loses.length === 0) return [];
  const named = loses.slice(0, NAMED).map((l, i): Part[] => {
    const name = withThe(sectionBase(map.sections.find((x) => x.regionId === l.section)?.name ?? l.section), i === 0);
    return l.to === null ? [{ t: `${name} would go open` }] : [{ t: `${name} would go to ` }, paint(l.to, w)];
  });
  const rest = loses.length - NAMED;
  const items: Part[][] = rest > 0 ? [...named, [{ t: `${rest} more ${rest === 1 ? 'wall' : 'walls'} would change hands` }]] : named;
  const out: Part[] = [{ t: ' ' }];
  items.forEach((item, i) => {
    if (i > 0) out.push({ t: items.length > 2 && i === items.length - 1 ? ', and ' : i === items.length - 1 ? ' and ' : ', ' });
    out.push(...item);
  });
  out.push({ t: '.' });
  return out;
}
