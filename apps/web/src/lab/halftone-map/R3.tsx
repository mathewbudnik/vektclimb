// Round 3 (owner 2026-12-14): the whole climber app on the map. One dark map with calm marks and the heat off; every
// other screen (layers, a climb, the log details, You, crew tonight, gyms, inbox and settings) is a small sheet or a
// list over it. `?v=r3&s=` opens a state, `&nav=a|b|c` picks how You / Crew / Layers are reached.
import { AnimatePresence, motion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { RemixIcon } from '../../design/remixIcons';
import { graded } from '../../map/model';
import { BY_WALL, CLIMB, CREW, HELD, MINE, ME, NEW_WALLS, PROJECTS, WALL, WEEK, gradeOf, type Mine } from './data';
import { calm } from './round2';

export type Layer = 'none' | 'heat' | 'territory' | 'mine' | 'projects' | 'new' | 'crew';
export type Panel = 'none' | 'layers' | 'you' | 'inbox' | 'gym' | 'radial' | 'menu';
export type Nav = 'a' | 'b' | 'c';
export type R3State = { s: string; nav: Nav; layer: Layer; panel: Panel; wall: boolean; select: boolean; details: boolean };

/** The wall the close-up states open on (the same one as round 1's 3a) and the climb they pick on it. */
export const R3_WALL = 'sst-w4509';
export const SELECT_ID: string = (() => {
  const list = (BY_WALL.get(R3_WALL) ?? []).filter(graded);
  return (list.find((c) => !MINE.has(c.id) && (c.gradeNumeric ?? 0) >= 3 && (c.gradeNumeric ?? 0) <= 5) ?? list[0]!).id;
})();

export function readR3(q: URLSearchParams): R3State {
  const s = q.get('s') ?? 'rest';
  const nav = (['a', 'b', 'c'].includes(q.get('nav') ?? '') ? q.get('nav') : s === 'radial' ? 'b' : s === 'menu' ? 'c' : 'a') as Nav;
  const layer: Layer = s === 'heat' ? 'heat' : s === 'mine' ? 'mine' : s === 'crew' ? 'crew' : s === 'territory' ? 'territory' : 'none';
  const panel: Panel = s === 'layers' ? 'layers' : s === 'you' ? 'you' : s === 'inbox' ? 'inbox' : s === 'gym' ? 'gym' : s === 'radial' ? 'radial' : s === 'menu' ? 'menu' : 'none';
  return { s, nav, layer, panel, wall: s === 'wall' || s === 'details', select: s === 'wall', details: s === 'details' };
}

const UNFOLD = { type: 'spring', bounce: 0.12, visualDuration: 0.26 } as const;
const IR_BAR = 'linear-gradient(90deg, rgb(58 36 150), rgb(128 44 160), rgb(214 70 110), rgb(236 132 62), rgb(250 232 178))';
const INDIGO = '#8D6BFF';

const sendsOf = (id: string, extra: Record<string, number>) => Math.round(((WEEK.get(id) ?? 0) + (extra[id] ?? 0)) * 0.35);
const statusText = (m: Mine | undefined) => (m === 'flashed' ? 'You flashed it' : m === 'sent' ? 'You sent it' : m === 'tried' ? 'You tried it' : 'You haven’t tried it');

// ----- what each layer says about itself, in the list -----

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

/** The line under the gym name while a layer is on: what the map is showing, with its key. Tap to turn it off. */
function LayerCaption({ layer, onOff }: { layer: Layer; onOff: () => void }) {
  if (layer === 'none') return null;
  const name = LAYERS.find((l) => l.id === layer)!.name;
  const key: ReactNode =
    layer === 'heat' ? (
      <span className="h-[5px] w-12 rounded-full" style={{ background: IR_BAR }} />
    ) : layer === 'territory' ? (
      <span className="flex gap-1">
        {(['you', 'dani', 'moss'] as const).map((h) => (
          <span key={h} className={`htm-key htm-key-${h} size-3.5 rounded-[4px]`} style={{ ['--ink' as string]: h === 'you' ? INDIGO : '#ECEBF0' }} />
        ))}
      </span>
    ) : (
      <span className="size-2 rounded-full" style={{ background: layer === 'mine' || layer === 'projects' ? INDIGO : '#ECEBF0' }} />
    );
  return (
    <button type="button" data-layer-caption={layer} onClick={onOff} className="pointer-events-auto mt-2 flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[#C9C8CF]">
      {key}
      {name}
      {layer === 'heat' && <span className="text-[#8A8993]">this week</span>}
      <RemixIcon name="closeSmall" className="size-4 text-[#8A8993]" />
    </button>
  );
}

// ----- the pieces of glass -----

const glassBtn = 'vekt-glass pointer-events-auto grid size-12 cursor-pointer place-items-center rounded-full text-fg';

function Sheet({ children, name, band, className = '' }: { children: ReactNode; name: string; band?: string; className?: string }) {
  return (
    <motion.section
      data-r3-sheet={name}
      className={`pointer-events-auto absolute inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[460px] overflow-hidden rounded-t-[24px] bg-[#18181C]/95 text-fg shadow-[0_-10px_36px_rgb(0_0_0/0.45)] backdrop-blur-xl lg:bottom-5 lg:rounded-[24px] ${className}`}
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%', transition: { duration: 0.18 } }}
      transition={UNFOLD}
    >
      <span className="htm-dotband pointer-events-none absolute inset-x-0 top-0 h-10" style={band ? ({ '--dot': band } as React.CSSProperties) : undefined} aria-hidden />
      <div className="relative">{children}</div>
    </motion.section>
  );
}

function Row({ title, sub, right, onClick, data }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; data?: string }) {
  return (
    <button type="button" data-row={data} onClick={onClick} className="flex min-h-[54px] w-full cursor-pointer items-center gap-3 border-t border-white/[0.07] px-5 py-2.5 text-left first:border-t-0">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug font-medium">{title}</span>
        {sub && <span className="block text-[13px] leading-snug text-[#8A8993]">{sub}</span>}
      </span>
      {right ?? <RemixIcon name="arrowRightS" className="size-5 text-[#6A6971]" />}
    </button>
  );
}

const Initials = ({ who, size = 30 }: { who: string; size?: number }) => (
  <span className="grid shrink-0 place-items-center rounded-full bg-[#2C2C32] text-[11px] font-semibold text-[#ECEBF0]" style={{ width: size, height: size }}>
    {who}
  </span>
);

// ----- the HUD -----

export type R3HudProps = {
  st: R3State;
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

export function R3Hud(p: R3HudProps) {
  const { st, calm: still, away, layer, setLayer, panel, setPanel, onHome, selected, details, logs, extra } = p;
  const nav = st.nav;
  const sheetUp = panel === 'you' || panel === 'inbox' || details !== null;
  const show = still && !sheetUp;
  const halo = '0 0 3px #121214, 0 0 6px #121214';
  const pick = (l: Layer) => {
    setLayer(l === layer ? 'none' : l);
    setTimeout(() => setPanel('none'), 220);
  };
  return (
    <div data-hud data-nav={nav} className="pointer-events-none absolute inset-0 z-30">
      <AnimatePresence>
        {show && (
          <motion.div
            key="name"
            className="absolute top-[max(18px,env(safe-area-inset-top))] left-5 leading-none"
            style={{ textShadow: halo }}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10, transition: { duration: 0.12 } }}
            transition={UNFOLD}
          >
            <button
              type="button"
              data-control="gym"
              onClick={() => setPanel(nav === 'c' ? (panel === 'menu' ? 'none' : 'menu') : panel === 'gym' ? 'none' : 'gym')}
              className="pointer-events-auto flex cursor-pointer items-center gap-1 text-[21px] font-medium tracking-[-0.01em] text-[#F2F2F3]"
            >
              Silver Street
              <RemixIcon name="caretDown" className="size-4 text-[#8A8993]" />
            </button>
            <LayerCaption layer={layer} onOff={() => setLayer('none')} />
          </motion.div>
        )}
        {show && (
          <motion.div
            key="bottom"
            className="absolute inset-x-0 bottom-[max(22px,env(safe-area-inset-bottom))] flex items-end justify-between px-5"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18, transition: { duration: 0.12 } }}
            transition={UNFOLD}
          >
            {nav === 'a' ? (
              <button type="button" data-control="layers" aria-label="Layers" onClick={() => setPanel(panel === 'layers' ? 'none' : 'layers')} className={glassBtn}>
                <RemixIcon name="sections" className="size-[22px]" />
              </button>
            ) : (
              <span className="size-12" />
            )}
            {away ? (
              <button type="button" data-control="back" aria-label="Whole gym" onClick={onHome} className={glassBtn}>
                <RemixIcon name="fit" className="size-[22px]" />
              </button>
            ) : nav === 'b' ? (
              <span data-edge-hint className="flex flex-col items-center gap-2 pb-1 text-[12px] font-medium text-[#8A8993]">
                Hold the floor for You, Crew and Layers
                <span className="h-1 w-10 rounded-full bg-white/25" />
              </span>
            ) : (
              <span />
            )}
            {nav === 'a' ? (
              <button type="button" data-control="you" aria-label="You" onClick={() => setPanel('you')} className={`${glassBtn} text-[17px] font-semibold`}>
                {ME.initial}
              </button>
            ) : (
              <span className="size-12" />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {panel === 'layers' && show && <LayersList key="layers" layer={layer} pick={pick} />}
        {panel === 'gym' && show && <GymList key="gym" onClose={() => setPanel('none')} />}
        {panel === 'menu' && show && <NameMenu key="menu" layer={layer} setPanel={setPanel} />}
        {panel === 'radial' && <Radial key="radial" />}
      </AnimatePresence>

      <AnimatePresence>
        {selected && !details && still && <ClimbSheet key={`c${selected}`} id={selected} log={logs[selected]} extra={extra} />}
        {layer === 'crew' && !selected && !sheetUp && panel === 'none' && still && <CrewSheet key="crew" onTerritory={() => setLayer('territory')} />}
        {details && <DetailsSheet key={`d${details}`} id={details} log={logs[details]} onClose={() => p.setDetails(null)} />}
        {(panel === 'you' || panel === 'inbox') && <YouR3 key="you" panel={panel} setPanel={setPanel} />}
      </AnimatePresence>
    </div>
  );
}

// ----- layers: a short check list rising from the layers button -----

function LayersList({ layer, pick }: { layer: Layer; pick: (l: Layer) => void }) {
  return (
    <motion.div
      data-layers-list
      className="pointer-events-auto absolute bottom-[max(84px,calc(env(safe-area-inset-bottom)+62px))] left-4 z-40 w-[296px] origin-bottom-left overflow-hidden rounded-[22px] bg-[#1C1C21]/90 shadow-[0_10px_36px_rgb(0_0_0/0.5)] backdrop-blur-xl"
      initial={{ opacity: 0, scale: 0.9, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: 8, transition: { duration: 0.14 } }}
      transition={UNFOLD}
    >
      <span className="htm-dotband pointer-events-none absolute inset-x-0 top-0 h-9" aria-hidden />
      <div className="relative px-5 pt-4 pb-1 text-[13px] font-medium text-[#8A8993]">Show on the map</div>
      <div className="relative pb-1">
        {LAYERS.map((l) => (
          <Row
            key={l.id}
            data={`layer-${l.id}`}
            title={<span className={l.id === layer ? 'text-[#F2F2F3]' : 'text-[#D9D8DE]'}>{l.name}</span>}
            sub={l.summary}
            onClick={() => pick(l.id)}
            right={
              <span className={`grid size-6 place-items-center rounded-full ${l.id === layer ? 'bg-[#F2F2F3] text-[#121214]' : 'border border-white/20'}`}>
                {l.id === layer && <RemixIcon name="check" className="size-4" />}
              </span>
            }
          />
        ))}
      </div>
    </motion.div>
  );
}

// ----- gyms: tap the name -----

const GYMS = [
  { name: 'Silver Street', sub: 'Houston Heights · bouldering', here: true },
  { name: 'Memorial', sub: 'Memorial City · bouldering' },
  { name: 'Katy', sub: 'Katy · ropes and bouldering' },
];
function GymList({ onClose }: { onClose: () => void }) {
  const [ropes, setRopes] = useState(false);
  return (
    <motion.div
      data-gym-list
      className="pointer-events-auto absolute top-[max(58px,calc(env(safe-area-inset-top)+40px))] left-4 z-40 w-[300px] origin-top-left overflow-hidden rounded-[22px] bg-[#1C1C21]/90 shadow-[0_10px_36px_rgb(0_0_0/0.5)] backdrop-blur-xl"
      initial={{ opacity: 0, scale: 0.92, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: -6, transition: { duration: 0.14 } }}
      transition={UNFOLD}
    >
      <span className="htm-dotband pointer-events-none absolute inset-x-0 top-0 h-9" aria-hidden />
      <div className="relative pt-2">
        {GYMS.map((g) => (
          <Row key={g.name} data={`gym-${g.name}`} title={g.name} sub={g.sub} onClick={onClose} right={g.here ? <RemixIcon name="check" className="size-5 text-[#F2F2F3]" /> : <span />} />
        ))}
      </div>
      <div className="relative flex items-center justify-between border-t border-white/[0.07] px-5 py-3 text-[13px]">
        <span className="text-[#8A8993]">At Katy</span>
        <span className="flex gap-4 font-medium" data-discipline>
          {(['Boulders', 'Ropes'] as const).map((d, i) => (
            <button key={d} type="button" onClick={() => setRopes(i === 1)} className={`cursor-pointer ${ropes === (i === 1) ? 'text-[#F2F2F3] underline decoration-white/40 underline-offset-4' : 'text-[#8A8993]'}`}>
              {d}
            </button>
          ))}
        </span>
      </div>
    </motion.div>
  );
}

// ----- navigation c: the gym name is the menu -----

function NameMenu({ layer, setPanel }: { layer: Layer; setPanel: (p: Panel) => void }) {
  return (
    <motion.div
      data-name-menu
      className="pointer-events-auto absolute top-[max(58px,calc(env(safe-area-inset-top)+40px))] left-4 z-40 w-[300px] origin-top-left overflow-hidden rounded-[22px] bg-[#1C1C21]/90 shadow-[0_10px_36px_rgb(0_0_0/0.5)] backdrop-blur-xl"
      initial={{ opacity: 0, scale: 0.92, y: -8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.14 } }}
      transition={UNFOLD}
    >
      <span className="htm-dotband pointer-events-none absolute inset-x-0 top-0 h-9" aria-hidden />
      <div className="relative pt-2">
        <Row title="Layers" sub={layer === 'none' ? 'Nothing on the map' : LAYERS.find((l) => l.id === layer)!.name} onClick={() => setPanel('layers')} />
        <Row title="Crew tonight" sub={`${CREW.length} sends by friends`} onClick={() => setPanel('none')} />
        <Row title={ME.name} sub={`${ME.sendsThisMonth} sends this month`} onClick={() => setPanel('you')} />
        <Row title="Switch gym" sub="Memorial, Katy" onClick={() => setPanel('gym')} />
      </div>
    </motion.div>
  );
}

// ----- navigation b: hold the empty floor -----

const RADIAL: { name: string; icon: 'you' | 'crew' | 'sections' | 'mapPin' }[] = [
  { name: 'Layers', icon: 'sections' },
  { name: 'Crew', icon: 'crew' },
  { name: 'You', icon: 'you' },
  { name: 'Search', icon: 'mapPin' },
];
function Radial() {
  const [cx, cy] = [195, 520];
  const r = 92;
  return (
    <motion.div data-radial className="absolute inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-black/45" />
      <span className="absolute size-14 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/40 bg-white/10" style={{ left: cx, top: cy }} />
      {RADIAL.map((it, i) => {
        const a = (-160 + i * 46.6) * (Math.PI / 180);
        const [x, y] = [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
        return (
          <motion.div
            key={it.name}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5"
            style={{ left: x, top: y }}
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ ...UNFOLD, delay: i * 0.03 }}
          >
            <span className={`vekt-glass grid size-14 place-items-center rounded-full ${i === 2 ? 'ring-2 ring-white/70' : ''}`}>
              <RemixIcon name={it.icon} className="size-6" />
            </span>
            <span className="text-[13px] font-medium text-[#F2F2F3]">{it.name}</span>
          </motion.div>
        );
      })}
    </motion.div>
  );
}

// ----- a climb, picked on the wall -----

function ClimbSheet({ id, log, extra }: { id: string; log: Mine | undefined; extra: Record<string, number> }) {
  const c = CLIMB.get(id)!;
  const col = calm(c.holdColor);
  const wall = WALL.get([...BY_WALL].find(([, l]) => l.some((x) => x.id === id))?.[0] ?? '')?.name ?? '';
  return (
    <Sheet name="climb" band={col.fill}>
      <div className="flex items-center gap-4 px-5 pt-5 pb-[max(20px,env(safe-area-inset-bottom))]">
        <span className="grid size-12 shrink-0 place-items-center rounded-full text-[15px] font-semibold" style={{ background: col.fill, color: col.text }}>
          {gradeOf(c)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold">
            {gradeOf(c)} on {wall}
          </span>
          <span className="block text-[13px] text-[#8A8993]">
            {sendsOf(id, extra)} sends this week · {statusText(log)}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-center gap-1 text-[11px] font-medium text-[#8A8993]">
          <RemixIcon name="log" className="size-5 text-[#D9D8DE]" />
          Hold to log
        </span>
      </div>
    </Sheet>
  );
}

// ----- the optional layer after a log -----

function DetailsSheet({ id, log, onClose }: { id: string; log: Mine | undefined; onClose: () => void }) {
  const c = CLIMB.get(id)!;
  const col = calm(c.holdColor);
  const [stars, setStars] = useState(0);
  const [vote, setVote] = useState(1);
  const verb = log === 'flashed' ? 'Flashed' : log === 'tried' ? 'Tried' : 'Sent';
  return (
    <>
      <motion.div className="pointer-events-auto absolute inset-0 z-30 bg-black/35" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <Sheet name="details" band={col.fill}>
        <div className="flex items-center gap-3 px-5 pt-5">
          <span className="grid size-9 place-items-center rounded-full text-[12px] font-semibold" style={{ background: col.fill, color: col.text }}>
            {gradeOf(c)}
          </span>
          <span className="flex-1 text-[17px] font-semibold">
            {verb} {gradeOf(c)}
            <span className="ml-2 text-[13px] font-normal text-[#8A8993]">logged</span>
          </span>
          <button type="button" data-details-done onClick={onClose} className="cursor-pointer px-2 py-2 text-[15px] font-semibold text-[#F2F2F3]">
            Done
          </button>
        </div>
        <div className="px-5 pt-1 pb-3 text-[13px] text-[#8A8993]">All optional. Add what you like, or tap Done.</div>
        <div className="flex items-center justify-between border-t border-white/[0.07] px-5 py-3.5">
          <span className="text-[15px] font-medium">Rating</span>
          <span className="flex gap-2" data-rating>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={`${n} of 5`}
                onClick={() => setStars(n)}
                className={`size-6 cursor-pointer rounded-full ${n <= stars ? 'bg-[#F2F2F3]' : 'htm-dotfill border border-white/20'}`}
              />
            ))}
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-white/[0.07] px-5 py-3">
          <span className="text-[15px] font-medium">Grade</span>
          <span className="flex rounded-full bg-white/[0.06] p-1 text-[13px] font-medium" data-grade-vote>
            {['Softer', 'As set', 'Harder'].map((t, i) => (
              <button key={t} type="button" onClick={() => setVote(i)} className={`cursor-pointer rounded-full px-3 py-1.5 ${vote === i ? 'bg-[#F2F2F3] text-[#121214]' : 'text-[#B9B8C0]'}`}>
                {t}
              </button>
            ))}
          </span>
        </div>
        <label className="flex items-center gap-3 border-t border-white/[0.07] px-5 py-3.5">
          <RemixIcon name="chat" className="size-5 text-[#8A8993]" />
          <input placeholder="Add a comment" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#6A6971]" />
        </label>
        <div className="pb-[max(14px,env(safe-area-inset-bottom))]">
          <Row title="Add beta video" sub="Only your crew sees it" right={<RemixIcon name="videoAdd" className="size-5 text-[#8A8993]" />} />
        </div>
      </Sheet>
    </>
  );
}

// ----- crew tonight -----

function CrewSheet({ onTerritory }: { onTerritory: () => void }) {
  return (
    <Sheet name="crew">
      <div className="px-5 pt-5 pb-1 text-[17px] font-semibold">Tonight at Silver Street</div>
      <div className="max-h-[204px] overflow-hidden">
        {CREW.slice(0, 4).map((s) => {
          const c = CLIMB.get(s.climbId)!;
          const wall = WALL.get([...BY_WALL].find(([, l]) => l.some((x) => x.id === s.climbId))?.[0] ?? '')?.name ?? '';
          return (
            <Row
              key={s.climbId}
              data="crew-send"
              title={
                <span className="flex items-center gap-3">
                  <Initials who={s.initials} />
                  <span>
                    {s.name} sent {gradeOf(c)} <span className="text-[#8A8993]">on {wall}</span>
                  </span>
                </span>
              }
              right={<span className="text-[13px] text-[#8A8993] tabular-nums">{s.minutesAgo} min</span>}
            />
          );
        })}
      </div>
      <div className="border-t border-white/[0.07] pb-[max(10px,env(safe-area-inset-bottom))]">
        <Row data="territory" title="Territory" sub={`Your crew holds ${yourWalls} walls this week`} onClick={onTerritory} />
      </div>
    </Sheet>
  );
}

// ----- You, over the map -----

const INBOX = [
  { who: 'DK', text: 'Dani commented on your V5 on Geo 21', when: '12 min' },
  { who: 'JL', text: 'Jules sent your project on Hummingbird', when: '1 h' },
  { who: 'SS', text: 'Silver Street: Wave Wall resets Thursday', when: '3 h' },
];
const SETTINGS = [
  ['Home gym', 'Silver Street'],
  ['Accent colour', 'Indigo'],
  ['Heat when the map opens', 'Off'],
  ['Haptics', 'On'],
] as const;

function YouR3({ panel, setPanel }: { panel: Panel; setPanel: (p: Panel) => void }) {
  const close = () => setPanel('none');
  const hardestProject = CLIMB.get(PROJECTS[0] ?? '');
  return (
    <>
      <motion.div data-you-dim className="pointer-events-auto absolute inset-0 z-30 bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} />
      <motion.section
        data-r3-sheet="you"
        className="pointer-events-auto absolute inset-x-0 bottom-0 z-40 mx-auto flex h-[74%] w-full max-w-[460px] flex-col overflow-hidden rounded-t-[24px] bg-[#16161A] text-fg shadow-[0_-10px_36px_rgb(0_0_0/0.5)] lg:bottom-5 lg:rounded-[24px]"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%', transition: { duration: 0.2 } }}
        transition={UNFOLD}
      >
        {panel === 'you' ? (
          <>
            <div className="vekt-photo vekt-photo-poster relative h-[104px] shrink-0 text-white" data-photo="gym-reach">
              <i style={{ backgroundPosition: '50% 58%' }} />
              <button type="button" aria-label="Close" data-you-close onClick={close} className="vekt-glass-photo absolute top-3 right-3 z-10 grid size-10 cursor-pointer place-items-center rounded-full">
                <RemixIcon name="close" className="size-5" />
              </button>
              <div className="absolute inset-x-5 bottom-3 z-10">
                <div className="text-[22px] leading-tight font-semibold">{ME.name}</div>
                <div className="text-[13px] text-white/80">Silver Street · climbing since March</div>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">
              <div className="grid grid-cols-4 px-3 pt-4 pb-3" data-you-facts>
                {(
                  [
                    [String(ME.sendsThisMonth), 'sends this month'],
                    [ME.hardest, 'hardest'],
                    [String(ME.walls), 'walls'],
                    [String(ME.weeks.length), 'weeks running'],
                  ] as const
                ).map(([n, l]) => (
                  <div key={l} className="flex flex-col items-center px-1 text-center">
                    <span className="text-[20px] leading-tight font-semibold tabular-nums">{n}</span>
                    <span className="text-[12px] leading-tight text-[#8A8993]">{l}</span>
                  </div>
                ))}
              </div>
              <div data-helix-frame className="mx-5 grid h-[118px] place-items-center rounded-[18px] border border-dashed border-white/15 px-6 text-center text-[12px] leading-snug text-[#8A8993]">
                Climber DNA. The 3D cable helix from profile/dna sits in this frame.
              </div>
              <div className="pt-3">
                <Row data="projects" title="Projects" sub={`${PROJECTS.length} climbs · hardest ${hardestProject ? gradeOf(hardestProject) : ''}`} />
                <Row data="lists" title="Lists" sub="Warm-ups, Comp prep" />
                <Row data="inbox" title="Inbox" sub="2 new" onClick={() => setPanel('inbox')} right={<span className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: INDIGO }} /><RemixIcon name="arrowRightS" className="size-5 text-[#6A6971]" /></span>} />
                <Row data="settings" title="Settings" onClick={() => setPanel('inbox')} />
              </div>
            </div>
          </>
        ) : (
          <div className="min-h-0 flex-1 overflow-hidden" data-inbox>
            <span className="htm-dotband pointer-events-none absolute inset-x-0 top-0 h-10" aria-hidden />
            <div className="relative flex items-center gap-2 px-3 pt-4 pb-2">
              <button type="button" aria-label="Back" data-inbox-back onClick={() => setPanel('you')} className="grid size-10 cursor-pointer place-items-center rounded-full">
                <RemixIcon name="arrowLeft" className="size-5" />
              </button>
              <span className="text-[17px] font-semibold">Inbox</span>
            </div>
            {INBOX.map((m) => (
              <Row key={m.text} title={<span className="flex items-center gap-3"><Initials who={m.who} /><span>{m.text}</span></span>} right={<span className="text-[13px] text-[#8A8993]">{m.when}</span>} />
            ))}
            <div className="px-5 pt-6 pb-1 text-[13px] font-medium text-[#8A8993]">Settings</div>
            {SETTINGS.map(([k, v]) => (
              <Row key={k} title={k} right={<span className="text-[15px] text-[#8A8993]">{v}</span>} />
            ))}
            <Row title={<span className="text-[#E07A6A]">Sign out</span>} right={<span />} />
          </div>
        )}
      </motion.section>
    </>
  );
}

/** Which marks a layer brings forward (true), sends back (false), or leaves alone (null). */
export function layerPicks(layer: Layer, id: string, wallId: string, logs: Record<string, Mine>): boolean | null {
  if (layer === 'mine') return logs[id] !== undefined;
  if (layer === 'projects') return PROJECTS.includes(id);
  if (layer === 'new') return NEW_WALLS.has(wallId);
  if (layer === 'crew') return CREW.some((s) => s.climbId === id);
  return null;
}
