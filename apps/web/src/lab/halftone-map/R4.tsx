// Round 4 (owner 2026-12-14, on round 3): the live map's next step. Same squircle marks, same glass, same type, same
// indigo as the app; the new things are only the flat floor, the infrared heat you switch on, the layers list and
// glass sheets over the map. `?v=r4&s=` opens a state; `&dock=a|b` picks the bottom controls, `&you=a|b` the You
// numbers, `&pal=rich|jewel|lit` the hold palette.
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { RemixIcon } from '../../design/remixIcons';
import { graded } from '../../map/model';
import { BY_WALL, CLIMB, CREW, HELD, MINE, ME, NEW_WALLS, PROJECTS, WALL, WEEK, gradeOf, type Mine } from './data';
import { holdLook, type PaletteId } from './palette4';
import type { Layer, Panel } from './R3';

export type R4State = { s: string; dock: 'a' | 'b'; you: 'a' | 'b'; pal: PaletteId; layer: Layer; panel: Panel; wall: boolean; select: boolean; sheet: boolean; details: boolean };

export function readR4(q: URLSearchParams): R4State {
  const s = q.get('s') ?? 'rest';
  const pal = (['rich', 'jewel', 'lit'].includes(q.get('pal') ?? '') ? q.get('pal') : 'rich') as PaletteId;
  return {
    s,
    dock: q.get('dock') === 'b' ? 'b' : 'a',
    you: q.get('you') === 'b' ? 'b' : 'a',
    pal,
    layer: s === 'heat' ? 'heat' : s === 'mine' ? 'mine' : s === 'crew' ? 'crew' : 'none',
    panel: s === 'layers' ? 'layers' : s === 'you' ? 'you' : s === 'gym' ? 'gym' : 'none',
    wall: s === 'wall' || s === 'details' || s === 'palette',
    select: s === 'wall' || s === 'palette',
    sheet: s !== 'palette',
    details: s === 'details',
  };
}

const SPRING = { type: 'spring', bounce: 0.22, visualDuration: 0.32 } as const;
const IR_BAR = 'linear-gradient(90deg, rgb(58 36 150), rgb(128 44 160), rgb(214 70 110), rgb(236 132 62), rgb(250 232 178))';
const INDIGO = '#8D6BFF';

const sendsOf = (id: string, extra: Record<string, number>) => Math.round(((WEEK.get(id) ?? 0) + (extra[id] ?? 0)) * 0.35);
const statusText = (m: Mine | undefined) => (m === 'flashed' ? 'You flashed it' : m === 'sent' ? 'You sent it' : m === 'tried' ? 'You tried it' : 'Not tried yet');
const wallName = (id: string) => WALL.get([...BY_WALL].find(([, l]) => l.some((x) => x.id === id))?.[0] ?? '')?.name ?? '';

const sentCount = [...MINE.values()].filter((m) => m !== 'tried').length;
const triedCount = [...MINE.values()].filter((m) => m === 'tried').length;
const newClimbs = [...NEW_WALLS].reduce((n, w) => n + (BY_WALL.get(w) ?? []).filter(graded).length, 0);
const yourWalls = [...HELD.values()].filter((h) => h?.holder.you).length;

const LAYERS: { id: Exclude<Layer, 'none'>; name: string; summary: string }[] = [
  { id: 'heat', name: 'Heat', summary: 'Where people climbed this week' },
  { id: 'crew', name: 'Crew tonight', summary: `${CREW.length} sends by friends since 6 pm` },
  { id: 'mine', name: 'Mine', summary: `${sentCount} sends and ${triedCount} tries here` },
  { id: 'projects', name: 'Projects', summary: `${PROJECTS.length} climbs you are working on` },
  { id: 'new', name: 'New this week', summary: `${newClimbs} climbs on ${NEW_WALLS.size} walls` },
  { id: 'territory', name: 'Territory', summary: `Your crew holds ${yourWalls} walls` },
];

/** A layer's key, small enough to sit inside the layers control. */
function Swatch({ layer }: { layer: Layer }) {
  if (layer === 'heat') return <span className="h-[6px] w-7 rounded-full" style={{ background: IR_BAR }} />;
  if (layer === 'territory')
    return (
      <span className="flex gap-0.5">
        {(['you', 'dani', 'moss'] as const).map((h) => (
          <span key={h} className={`htm-key htm-key-${h} size-3 rounded-[3px]`} style={{ ['--ink' as string]: h === 'you' ? INDIGO : '#ECEBF0' }} />
        ))}
      </span>
    );
  return <span className="size-2.5 rounded-full" style={{ background: layer === 'crew' || layer === 'new' ? '#ECEBF0' : INDIGO }} />;
}

/** The viewer: initial in a disc, ringed by this month's progress toward last month's sends (41 of 60). */
function Avatar({ size = 30 }: { size?: number }) {
  const share = Math.min(1, ME.sendsThisMonth / 60);
  return (
    <span className="grid shrink-0 place-items-center rounded-full p-[2.5px]" style={{ width: size, height: size, background: `conic-gradient(${INDIGO} 0 ${share * 100}%, rgb(255 255 255 / 0.16) ${share * 100}% 100%)` }} data-avatar>
      <span className="grid size-full place-items-center rounded-full bg-[#2A2A31] text-[12px] font-semibold text-[#F2F2F3]">{ME.initial}</span>
    </span>
  );
}

// ----- sheets and rows -----

const Grabber = () => <span className="mx-auto mt-2 mb-1 block h-[5px] w-9 rounded-full bg-white/30" aria-hidden />;

function Sheet({ children, name, className = '' }: { children: ReactNode; name: string; className?: string }) {
  return (
    <motion.section
      data-r4-sheet={name}
      className={`htm-sheet pointer-events-auto absolute inset-x-2 bottom-2 z-40 mx-auto max-w-[460px] overflow-hidden rounded-[30px] text-fg lg:bottom-5 ${className}`}
      initial={{ y: '110%' }}
      animate={{ y: 0 }}
      exit={{ y: '110%', transition: { duration: 0.2 } }}
      transition={SPRING}
    >
      <Grabber />
      {children}
    </motion.section>
  );
}

function Row({ title, sub, right, onClick, data }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; data?: string }) {
  return (
    <button type="button" data-row={data} onClick={onClick} className="flex min-h-[52px] w-full cursor-pointer items-center gap-3 border-t border-white/[0.08] px-5 py-2.5 text-left first:border-t-0 active:bg-white/[0.04]">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug font-medium">{title}</span>
        {sub && <span className="block text-[13px] leading-snug text-[#9A99A2]">{sub}</span>}
      </span>
      {right ?? <RemixIcon name="arrowRightS" className="size-5 text-[#77767E]" />}
    </button>
  );
}

const Initials = ({ who }: { who: string }) => <span className="grid size-[30px] shrink-0 place-items-center rounded-full bg-white/[0.1] text-[11px] font-semibold text-[#ECEBF0]">{who}</span>;

/** A climb's squircle in a sheet, the same shape and palette as on the map. */
function Chip({ id, pal, h = 30 }: { id: string; pal: PaletteId; h?: number }) {
  const c = CLIMB.get(id)!;
  const look = holdLook(pal, c.holdColor, true);
  return (
    <span className="grid shrink-0 place-items-center font-semibold tabular-nums" style={{ height: h, minWidth: h * 1.45, borderRadius: h * 0.34, background: look.background, color: look.color, fontSize: h * 0.45, boxShadow: `inset 0 0 0 1px ${look.edge}` }}>
      {gradeOf(c)}
    </span>
  );
}

// ----- the HUD -----

export type R4HudProps = {
  st: R4State;
  calm: boolean;
  away: boolean;
  layer: Layer;
  setLayer: (l: Layer) => void;
  panel: Panel;
  setPanel: (p: Panel) => void;
  onHome: () => void;
  selected: string | null;
  details: string | null;
  setDetails: (id: string | null) => void;
  logs: Record<string, Mine>;
  extra: Record<string, number>;
};

export function R4Hud(p: R4HudProps) {
  const { st, calm: still, away, layer, setLayer, panel, setPanel, onHome, selected, details, logs, extra } = p;
  const sheetUp = panel === 'you' || details !== null;
  const show = still && !sheetUp;
  const layerName = layer === 'none' ? null : LAYERS.find((l) => l.id === layer)!.name;
  const pick = (l: Layer) => {
    setLayer(l === layer ? 'none' : l);
    setTimeout(() => setPanel('none'), 240);
  };
  const toggleLayers = () => setPanel(panel === 'layers' ? 'none' : 'layers');

  const layersInner = (
    <>
      {layerName ? <Swatch layer={layer} /> : <RemixIcon name="sections" className="size-[20px]" />}
      <span className="whitespace-nowrap">{layerName ?? (st.dock === "a" ? "Map layers" : "Layers")}</span>
    </>
  );
  const youInner = (
    <>
      <Avatar />
      <span>You</span>
    </>
  );

  return (
    <div data-hud data-dock={st.dock} className="pointer-events-none absolute inset-0 z-30">
      <AnimatePresence>
        {show && (
          <motion.button
            key="name"
            type="button"
            data-control="gym"
            onClick={() => setPanel(panel === 'gym' ? 'none' : 'gym')}
            className="htm-glass htm-press pointer-events-auto absolute top-[max(14px,env(safe-area-inset-top))] left-4 flex h-11 cursor-pointer items-center gap-1 rounded-full pr-3.5 pl-4 text-[15px] font-semibold text-[#F2F2F3]"
            initial={{ opacity: 0, y: -12, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.94, transition: { duration: 0.12 } }}
            transition={SPRING}
          >
            Silver Street
            <RemixIcon name="caretDown" className="size-4 text-[#A9A8B0]" />
          </motion.button>
        )}
        {show && away && (
          <motion.button
            key="fit"
            type="button"
            data-control="back"
            aria-label="Whole gym"
            onClick={onHome}
            className="htm-glass htm-press pointer-events-auto absolute top-[max(14px,env(safe-area-inset-top))] right-4 grid size-11 cursor-pointer place-items-center rounded-full text-[#F2F2F3]"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.12 } }}
            transition={SPRING}
          >
            <RemixIcon name="fit" className="size-5" />
          </motion.button>
        )}
        {show &&
          (st.dock === 'a' ? (
            <motion.div
              key="dock"
              data-dock-bar
              className="htm-glass pointer-events-auto absolute bottom-[max(18px,env(safe-area-inset-bottom))] left-1/2 flex h-[58px] -translate-x-1/2 items-center gap-1 rounded-full p-1.5 text-[14px] font-semibold text-[#F2F2F3]"
              initial={{ opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.94, transition: { duration: 0.12 } }}
              transition={SPRING}
            >
              <button type="button" data-control="layers" onClick={toggleLayers} className={`htm-press flex h-full cursor-pointer items-center gap-2 rounded-full pr-4 pl-3.5 ${panel === 'layers' || layerName ? 'bg-white/[0.12]' : ''}`}>
                {layersInner}
              </button>
              <span className="h-6 w-px bg-white/15" />
              <button type="button" data-control="you" onClick={() => setPanel('you')} className="htm-press flex h-full cursor-pointer items-center gap-2 rounded-full pr-4 pl-2">
                {youInner}
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="caps"
              className="absolute inset-x-4 bottom-[max(18px,env(safe-area-inset-bottom))] flex items-end justify-between text-[14px] font-semibold text-[#F2F2F3]"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24, transition: { duration: 0.12 } }}
              transition={SPRING}
            >
              <button type="button" data-control="layers" onClick={toggleLayers} className="htm-glass htm-press pointer-events-auto relative flex h-12 cursor-pointer items-center gap-2 rounded-full pr-4 pl-3.5">
                {layersInner}
              </button>
              <button type="button" data-control="you" onClick={() => setPanel('you')} className="htm-glass htm-press pointer-events-auto relative flex h-12 cursor-pointer items-center gap-2 rounded-full pr-4 pl-2">
                {youInner}
              </button>
            </motion.div>
          ))}
      </AnimatePresence>

      <AnimatePresence>
        {panel === 'layers' && show && <LayersList key="layers" layer={layer} pick={pick} centred={st.dock === 'a'} />}
        {panel === 'gym' && show && <GymList key="gym" onClose={() => setPanel('none')} />}
      </AnimatePresence>

      <AnimatePresence>
        {selected && !details && still && st.sheet && <ClimbSheet key={`c${selected}`} id={selected} log={logs[selected]} extra={extra} pal={st.pal} />}
        {layer === 'crew' && !selected && !sheetUp && panel === 'none' && still && <CrewSheet key="crew" onTerritory={() => setLayer('territory')} />}
        {details && <DetailsSheet key={`d${details}`} id={details} log={logs[details]} pal={st.pal} onClose={() => p.setDetails(null)} />}
        {panel === 'you' && <YouSheet4 key="you" option={st.you} pal={st.pal} onClose={() => setPanel('none')} />}
      </AnimatePresence>
    </div>
  );
}

// ----- layers -----

function LayersList({ layer, pick, centred }: { layer: Layer; pick: (l: Layer) => void; centred: boolean }) {
  return (
    <motion.div
      data-layers-list
      className={`htm-sheet pointer-events-auto absolute bottom-[max(88px,calc(env(safe-area-inset-bottom)+66px))] z-40 w-[310px] overflow-hidden rounded-[26px] ${centred ? 'left-1/2 -ml-[155px] origin-bottom' : 'left-4 origin-bottom-left'}`}
      initial={{ opacity: 0, scale: 0.86, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.92, y: 10, transition: { duration: 0.14 } }}
      transition={SPRING}
    >
      <div className="px-5 pt-4 pb-1.5 text-[13px] font-medium text-[#9A99A2]">Show on the map</div>
      {LAYERS.map((l) => (
        <Row
          key={l.id}
          data={`layer-${l.id}`}
          title={
            <span className="flex items-center gap-2">
              {l.name}
              {l.id === 'heat' && <span className="h-[5px] w-6 rounded-full" style={{ background: IR_BAR }} />}
            </span>
          }
          sub={l.summary}
          onClick={() => pick(l.id)}
          right={
            <span className={`grid size-6 place-items-center rounded-full transition-colors ${l.id === layer ? 'bg-[#F2F2F3] text-[#121214]' : 'border border-white/25'}`}>
              {l.id === layer && <RemixIcon name="check" className="size-4" />}
            </span>
          }
        />
      ))}
      <div className="h-1.5" />
    </motion.div>
  );
}

const GYMS = [
  { name: 'Silver Street', sub: 'Houston Heights · bouldering', here: true },
  { name: 'Memorial', sub: 'Memorial City · bouldering' },
  { name: 'Katy', sub: 'Katy · ropes and bouldering' },
];
function GymList({ onClose }: { onClose: () => void }) {
  return (
    <motion.div
      data-gym-list
      className="htm-sheet pointer-events-auto absolute top-[max(66px,calc(env(safe-area-inset-top)+52px))] left-4 z-40 w-[300px] origin-top-left overflow-hidden rounded-[26px] py-1"
      initial={{ opacity: 0, scale: 0.88, y: -10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.14 } }}
      transition={SPRING}
    >
      {GYMS.map((g) => (
        <Row key={g.name} title={g.name} sub={g.sub} onClick={onClose} right={g.here ? <RemixIcon name="check" className="size-5" /> : <span />} />
      ))}
    </motion.div>
  );
}

// ----- a climb -----

function ClimbSheet({ id, log, extra, pal }: { id: string; log: Mine | undefined; extra: Record<string, number>; pal: PaletteId }) {
  return (
    <Sheet name="climb">
      <div className="flex items-center gap-3.5 px-5 pt-2 pb-5">
        <Chip id={id} pal={pal} h={40} />
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold">{wallName(id)}</span>
          <span className="block text-[13px] text-[#9A99A2]">
            {sendsOf(id, extra)} sends this week · {statusText(log)}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-center gap-1 text-[11px] font-medium text-[#9A99A2]">
          <RemixIcon name="log" className="size-5 text-[#E4E3E8]" />
          Hold to log
        </span>
      </div>
    </Sheet>
  );
}

function DetailsSheet({ id, log, pal, onClose }: { id: string; log: Mine | undefined; pal: PaletteId; onClose: () => void }) {
  const [stars, setStars] = useState(0);
  const [vote, setVote] = useState(1);
  const verb = log === 'flashed' ? 'Flashed' : log === 'tried' ? 'Tried' : 'Sent';
  return (
    <Sheet name="details">
      <div className="flex items-center gap-3 px-5 pt-2">
        <Chip id={id} pal={pal} h={32} />
        <span className="flex-1 text-[17px] font-semibold">
          {verb} <span className="font-normal text-[#9A99A2]">on {wallName(id)}</span>
        </span>
        <button type="button" data-details-done onClick={onClose} className="htm-glass htm-press relative cursor-pointer rounded-full px-4 py-2 text-[15px] font-semibold text-[#F2F2F3]">
          Done
        </button>
      </div>
      <div className="px-5 pt-2 pb-3 text-[13px] text-[#9A99A2]">Optional. Add what you like.</div>
      <div className="flex items-center justify-between border-t border-white/[0.08] px-5 py-3.5">
        <span className="text-[15px] font-medium">Rating</span>
        <span className="flex gap-2" data-rating>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} of 5`} onClick={() => setStars(n)} className={`htm-press size-6 cursor-pointer rounded-[8px] ${n <= stars ? 'bg-[#F2F2F3]' : 'border border-white/25 bg-white/[0.04]'}`} />
          ))}
        </span>
      </div>
      <div className="flex items-center justify-between border-t border-white/[0.08] px-5 py-3">
        <span className="text-[15px] font-medium">Grade</span>
        <span className="flex rounded-full bg-black/25 p-1 text-[13px] font-medium" data-grade-vote>
          {['Softer', 'As set', 'Harder'].map((t, i) => (
            <button key={t} type="button" onClick={() => setVote(i)} className={`cursor-pointer rounded-full px-3 py-1.5 transition-colors ${vote === i ? 'htm-glass relative text-[#F2F2F3]' : 'text-[#A9A8B0]'}`}>
              {t}
            </button>
          ))}
        </span>
      </div>
      <label className="flex items-center gap-3 border-t border-white/[0.08] px-5 py-3.5">
        <RemixIcon name="chat" className="size-5 text-[#9A99A2]" />
        <input placeholder="Add a comment" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#77767E]" />
      </label>
      <div className="pb-2">
        <Row title="Add beta video" sub="Your crew sees it" right={<RemixIcon name="videoAdd" className="size-5 text-[#9A99A2]" />} />
      </div>
    </Sheet>
  );
}

function CrewSheet({ onTerritory }: { onTerritory: () => void }) {
  return (
    <Sheet name="crew">
      <div className="px-5 pt-2 pb-1 text-[17px] font-semibold">Tonight at Silver Street</div>
      {CREW.slice(0, 4).map((s) => (
        <Row
          key={s.climbId}
          data="crew-send"
          title={
            <span className="flex items-center gap-3">
              <Initials who={s.initials} />
              <span>
                {s.name} sent {gradeOf(CLIMB.get(s.climbId)!)} <span className="text-[#9A99A2]">on {wallName(s.climbId)}</span>
              </span>
            </span>
          }
          right={<span className="text-[13px] text-[#9A99A2] tabular-nums">{s.minutesAgo} min</span>}
        />
      ))}
      <Row data="territory" title="Territory" sub={`Your crew holds ${yourWalls} walls this week`} onClick={onTerritory} />
      <div className="h-1.5" />
    </Sheet>
  );
}

// ----- You -----

/** The climber's hardest send this month: a V6 on a green climb. */
const HARDEST_HOLD = '#389867';

function YouSheet4({ option, pal, onClose }: { option: 'a' | 'b'; pal: PaletteId; onClose: () => void }) {
  const top = Math.max(...ME.weeks);
  const weeks = (
    <div data-week-dots className="flex h-[64px] items-end gap-1.5">
      {ME.weeks.map((n, i) => (
        <div key={i} className="htm-dotcol flex-1" style={{ height: `${Math.max(10, (n / top) * 100)}%`, color: i === ME.weeks.length - 1 ? '#B38BFF' : '#ECEBF0', opacity: i === ME.weeks.length - 1 ? 1 : 0.38 }} />
      ))}
    </div>
  );
  const hold = holdLook(pal, HARDEST_HOLD, true);
  return (
    <>
      <motion.div data-you-dim className="pointer-events-auto absolute inset-0 z-30 bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.section
        data-r4-sheet="you"
        data-you-option={option}
        className="htm-sheet pointer-events-auto absolute inset-x-2 bottom-2 z-40 mx-auto flex h-[76%] max-w-[460px] flex-col overflow-hidden rounded-[32px] text-fg lg:bottom-5"
        initial={{ y: '105%' }}
        animate={{ y: 0 }}
        exit={{ y: '105%', transition: { duration: 0.2 } }}
        transition={SPRING}
      >
        <div className="vekt-photo vekt-photo-poster relative h-[92px] shrink-0 text-white" data-photo="gym-reach">
          <i style={{ backgroundPosition: '50% 58%' }} />
          <span className="absolute top-2 left-1/2 z-10 h-[5px] w-9 -translate-x-1/2 rounded-full bg-white/50" aria-hidden />
          <button type="button" aria-label="Close" data-you-close onClick={onClose} className="htm-glass htm-press absolute top-3 right-3 z-10 grid size-10 cursor-pointer place-items-center rounded-full">
            <RemixIcon name="close" className="size-5" />
          </button>
          <div className="absolute inset-x-5 bottom-3 z-10 flex items-center gap-3">
            <Avatar size={38} />
            <span>
              <span className="block text-[19px] leading-tight font-semibold">{ME.name}</span>
              <span className="block text-[13px] text-white/80">Silver Street</span>
            </span>
          </div>
        </div>
        {option === 'a' ? (
          <div className="px-5 pt-4" data-you-stats="hero">
            <div className="flex items-end justify-between gap-4">
              <div className="relative">
                <span className="htm-numscreen" aria-hidden />
                <span className="relative block text-[76px] leading-[0.86] font-semibold tracking-[-0.045em] tabular-nums">{ME.sendsThisMonth}</span>
                <span className="relative mt-1.5 block text-[13px] font-medium text-[#B9B8C0]">sends this month</span>
              </div>
              <div className="w-[136px] pb-1">{weeks}</div>
            </div>
            <div className="mt-4 grid grid-cols-3 border-t border-white/[0.08] pt-3">
              {(
                [
                  [ME.hardest, 'hardest'],
                  [String(ME.walls), 'walls'],
                  [String(ME.weeks.length), 'weeks running'],
                ] as const
              ).map(([n, l]) => (
                <div key={l}>
                  <span className="block text-[22px] leading-tight font-semibold tabular-nums">{n}</span>
                  <span className="block text-[12px] text-[#9A99A2]">{l}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="px-5 pt-4" data-you-stats="grade">
            <div className="flex items-center gap-4">
              <span className="grid h-[76px] w-[112px] shrink-0 place-items-center rounded-[26px] text-[38px] font-semibold tracking-[-0.03em]" style={{ background: hold.background, color: hold.color, boxShadow: `inset 0 0 0 1px ${hold.edge}, inset 0 1px 0 rgb(255 255 255 / 0.35)` }}>
                {ME.hardest}
              </span>
              <div className="flex-1">
                <span className="block text-[13px] font-medium text-[#B9B8C0]">Hardest this month</span>
                <span className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-[40px] leading-none font-semibold tracking-[-0.04em] tabular-nums">{ME.sendsThisMonth}</span>
                  <span className="text-[13px] text-[#9A99A2]">sends</span>
                  <span className="ml-2 text-[22px] leading-none font-semibold tabular-nums">{ME.walls}</span>
                  <span className="text-[13px] text-[#9A99A2]">walls</span>
                </span>
              </div>
            </div>
            <div className="mt-4">{weeks}</div>
            <div className="mt-1.5 flex justify-between text-[12px] text-[#9A99A2]">
              <span>8 weeks ago</span>
              <span className="text-[#E4E3E8]">This week, {ME.weeks[ME.weeks.length - 1]}</span>
            </div>
          </div>
        )}
        <div data-helix-frame className="mx-5 mt-4 grid h-[96px] shrink-0 place-items-center rounded-[20px] border border-dashed border-white/15 px-6 text-center text-[12px] leading-snug text-[#9A99A2]">
          Climber DNA. The 3D cable helix from profile/dna sits in this frame.
        </div>
        <div className="mt-2 min-h-0 flex-1 overflow-hidden">
          <Row data="projects" title="Projects" sub={`${PROJECTS.length} climbs`} />
          <Row data="lists" title="Lists" sub="Warm-ups, Comp prep" />
          <Row data="inbox" title="Inbox" sub="2 new" right={<span className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: INDIGO }} /><RemixIcon name="arrowRightS" className="size-5 text-[#77767E]" /></span>} />
          <Row data="settings" title="Settings" />
        </div>
      </motion.section>
    </>
  );
}
