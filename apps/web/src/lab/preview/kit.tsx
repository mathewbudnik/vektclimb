// Preview of the sheet kit (design/sheetKit.tsx) for stills: /lab/preview/kit. Every piece once, on a plain dark page,
// with the type scale and the glass buttons above the sheet. `?d=small|half|full` picks the sheet's height (half by
// default). More opens the glass menu (a choice and an action); the round Layers button opens the choice-only menu
// (kind="radio", as the map's layers pill does); "Open a page" pushes a page on SHEET_PAGE_SPRING. The bell is the
// Glass wrapper around a plain button. Not shown: design/Segmented.tsx, the old control (a filled track, not glass).
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { Glass, GlassButton } from '../../design/GlassButton';
import { boxOf, GlassMenu, type Box } from '../../design/GlassMenu';
import { RemixIcon } from '../../design/remixIcons';
import { AvatarChip, GlassSheet, GlassTile, GradeChip, RatingStars, SHEET_PAGE_SPRING, SheetHeadButton, SheetRow, SheetRows, type Detent } from '../../design/sheetKit';

const ACCENT = '#79C1B4'; // the mock-up's map accent (r6 medium turquoise)
const TEAL = '#2FB5A5'; // a teal hold
const PHOTO = '/halftone/hand-reach-dark.jpg';
// One hold of each kind: colours as Plastic sends them, a black, a white and a climb with no colour.
const HOLDS: [string, string | null][] = [
  ['V0', '#F5D300'],
  ['V2', '#E0393E'],
  ['V4', TEAL],
  ['V5', '#7F0F7E'],
  ['V7', '#151515'],
  ['V8', '#F4F4F4'],
  ['V3', null],
];
const SORTS = [
  { id: 'newest', label: 'Newest first' },
  { id: 'hardest', label: 'Hardest first' },
];

const startDetent = (): Detent => {
  const d = new URLSearchParams(window.location.search).get('d');
  return d === 'small' || d === 'full' ? d : 'half';
};

const Caption = ({ children }: { children: string }) => <p className="type-caption mx-5 mt-6 text-[#8E8D95]">{children}</p>;

export default function KitPreview() {
  const still = useReducedMotion() ?? false;
  const [open, setOpen] = useState(true);
  const [detent, setDetent] = useState<Detent>(startDetent);
  const [layer, setLayer] = useState<'thermal' | 'mine'>('thermal');
  const [tapped, setTapped] = useState<string | null>(null);
  const [menu, setMenu] = useState<Box | null>(null);
  const [layersMenu, setLayersMenu] = useState<Box | null>(null);
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState<{ pushed: boolean; dir: 1 | -1 }>({ pushed: false, dir: 1 });
  const push = (pushed: boolean) => setPage({ pushed, dir: pushed ? 1 : -1 });

  const header = page.pushed ? (
    <div className="flex items-center gap-3 px-5 pt-3 pb-1">
      <SheetHeadButton name="back" icon="arrowLeftS" label="Back" onTap={() => push(false)} />
      <h2 className="type-title min-w-0 flex-1 truncate">A pushed page</h2>
      <SheetHeadButton name="close" icon="close" label="Close" onTap={() => setOpen(false)} />
    </div>
  ) : (
    <div className="flex items-start gap-3 px-5 pt-3 pb-1">
      <div className="min-w-0 flex-1">
        <h2 className="type-title">
          <GradeChip grade="V4" colour={TEAL} size="lg" className="mr-2 -translate-y-[3px] align-middle" />
          Teal
        </h2>
        <p className="mt-1 text-[15px] text-[#9A99A2]">Pearl · set 12 days ago</p>
      </div>
      <div className="flex gap-2 pt-1">
        <SheetHeadButton name="more" icon="dotsThree" label="More" forced={menu ? 'down' : undefined} onTap={(el) => setMenu(boxOf(el))} />
        <SheetHeadButton name="close" icon="close" label="Close" onTap={() => setOpen(false)} />
      </div>
    </div>
  );

  const main = (
    <>
      <div className="mt-4 grid grid-cols-3 gap-2 px-5">
        <GlassTile name="log" fill onTap={() => setTapped('log')} className="type-label flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px]" style={{ background: ACCENT, color: '#101113' }}>
          <RemixIcon name="check" className="size-[22px]" />
          Log a send
        </GlassTile>
        <GlassTile name="project" onTap={() => setTapped('project')} className="type-label flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px]" style={{ color: ACCENT }}>
          <RemixIcon name="flag" className="size-[21px]" />
          Project
        </GlassTile>
        <GlassTile name="beta" onTap={() => setTapped('beta')} className="type-label flex h-[60px] flex-col items-center justify-center gap-1 rounded-[16px]" style={{ color: ACCENT }}>
          <RemixIcon name="playCircle" className="size-[21px]" />
          Beta
        </GlassTile>
      </div>
      <div className="mt-5 grid grid-cols-3 px-5">
        {[
          ['This week', '6 sends'],
          ['Rating (a)', <RatingStars key="a" kind="a" value={4.2} count={18} colour={ACCENT} />],
          ['Rating (b)', <RatingStars key="b" kind="b" value={4.2} count={18} colour={ACCENT} />],
        ].map(([k, v], i) => (
          <div key={k as string} className={`px-3 first:pl-0 ${i ? 'border-l border-white/[0.1]' : ''}`}>
            <div className="type-caption text-[#8E8D95]">{k}</div>
            <div className="mt-0.5 text-[17px] font-semibold tabular-nums">{v}</div>
          </div>
        ))}
      </div>
      <SheetRows>
        <SheetRow title="Your attempts" value="3" data="attempts" />
        <SheetRow title="Open a page" data="push" onTap={() => push(true)} />
      </SheetRows>
      <SheetRows>
        <SheetRow title="Traffic" sub="Where people climbed this week" checked={layer === 'thermal'} onTap={() => setLayer('thermal')} data="layer-thermal" />
        <SheetRow title="Mine" sub="12 sends here" checked={layer === 'mine'} onTap={() => setLayer('mine')} data="layer-mine" />
      </SheetRows>

      <Caption>Grade chips: lg, md, sm (named)</Caption>
      {(['lg', 'md', 'sm'] as const).map((size) => (
        <div key={size} data-kit-grades={size} className="mt-2 flex flex-wrap items-center gap-2 px-5">
          {HOLDS.map(([grade, colour]) => (
            <GradeChip key={grade} grade={grade} colour={colour} size={size} named={size === 'sm'} />
          ))}
        </div>
      ))}
      <SheetRows>
        <SheetRow title="Teal" value="Sent" leading={<GradeChip grade="V4" colour={TEAL} size="md" />} data="climb" attrs={{ 'data-kit-climb': 'teal' }} />
        <SheetRow
          title="Last session"
          sub={
            <span className="flex items-center gap-1.5">
              <GradeChip grade="V5" colour="#7F0F7E" size="sm" named /> 3 tries, sent on the last
            </span>
          }
          data="session"
        />
      </SheetRows>

      <Caption>Avatars: lg on the sheet, md and sm in rows</Caption>
      <div data-kit-avatars className="mt-2 flex items-center gap-3 px-5">
        <AvatarChip name="Mathew" size="lg" />
        <AvatarChip name="Ana Reyes" photoUrl={PHOTO} size="lg" />
        <AvatarChip name={null} size="lg" />
      </div>
      <SheetRows>
        <SheetRow title="Ana Reyes" sub="Sent V5 today" leading={<AvatarChip name="Ana Reyes" size="md" />} data="person" />
        <SheetRow title="Sam Kim" sub="Climbs at Memorial" leading={<AvatarChip name="Sam Kim" photoUrl={PHOTO} size="md" />} data="person-photo" />
        <div className="flex gap-3 py-3 pr-2 pl-4">
          <AvatarChip name="Jo Park" size="sm" />
          <p className="min-w-0 flex-1 text-[15px] leading-[1.4]">
            <span className="font-semibold">Jo Park</span> <span className="text-[13px] text-[#9A99A2]">2h</span>
            <br />
            The heel on the arete goes.
          </p>
        </div>
      </SheetRows>
    </>
  );

  const pushed = (
    <>
      <p className="type-body mx-5 mt-4 text-[#C9C8CE]">This page came in on SHEET_PAGE_SPRING: 28 px from the side it was pushed from, with a fade. Back sends it out the other way.</p>
      <SheetRows>
        <SheetRow title="Ana Reyes" leading={<AvatarChip name="Ana Reyes" size="md" />} data="pushed-person" />
        <SheetRow title="Teal" leading={<GradeChip grade="V4" colour={TEAL} size="md" />} data="pushed-climb" />
      </SheetRows>
    </>
  );

  return (
    <div data-kit-preview data-kit-closed={!open || undefined} data-kit-tapped={tapped ?? undefined} className="fixed inset-0 overflow-hidden bg-[#121214] text-[#F2F2F3]">
      <div className="px-5 pt-[max(20px,env(safe-area-inset-top))]">
        <div className="flex items-start justify-between gap-3">
          <p className="type-caption text-[#8E8D95]">Type scale</p>
          <div className="flex gap-2">
            {/* Glass around a control that is already a button (the setter shell's header buttons): the click stays the button's. */}
            <Glass data-kit-glass="wrapped" className="grid size-11 place-items-center rounded-full">
              <button type="button" aria-label="Notifications" className="grid size-11 place-items-center text-[#F2F2F3]" onClick={() => setTapped('wrapped')}>
                <RemixIcon name="bell" className="size-5" />
              </button>
            </Glass>
            <GlassButton aria-label="Layers" data-kit-button="round" className="size-11 text-[#F2F2F3]" onClick={(e) => setLayersMenu(boxOf(e.currentTarget))}>
              <RemixIcon name="sections" className="size-5" />
            </GlassButton>
            {/* An icon and a label. Not the dock's You pill: its avatar is the dock's own look, not AvatarChip. */}
            <GlassButton shape="capsule" data-kit-button="capsule" className="h-11 gap-2 pr-4 pl-3 text-[15px] font-semibold text-[#F2F2F3]" onClick={() => setTapped('pill')}>
              <RemixIcon name="filter" className="size-5" />
              Filter
            </GlassButton>
          </div>
        </div>
        <p className="type-title mt-1">Map layers</p>
        <div className="mt-2 flex items-end gap-6">
          <div>
            <div className="type-number">27</div>
            <div className="type-caption mt-1.5 text-[#9A99A2]">Sends this month</div>
          </div>
          <div>
            <div className="type-number">V6</div>
            <div className="type-caption mt-1.5 text-[#9A99A2]">Hardest</div>
          </div>
        </div>
        <p className="type-body mt-3">One layer at a time, over the walls.</p>
        <p className="type-label mt-1 text-[#C9C8CE]">Log a send</p>
      </div>
      <AnimatePresence>
        {open && (
          <GlassSheet key="kit" name="kit" detent={detent} setDetent={setDetent} onClose={() => setOpen(false)} header={header} accent={ACCENT}>
            <AnimatePresence initial={false} mode="wait" custom={page.dir}>
              <motion.div
                key={page.pushed ? 'pushed' : 'main'}
                data-kit-page={page.pushed ? 'pushed' : 'main'}
                initial={still ? { opacity: 0 } : { opacity: 0, x: 28 * page.dir }}
                animate={{ opacity: 1, x: 0 }}
                exit={still ? { opacity: 0 } : { opacity: 0, x: -28 * page.dir }}
                transition={still ? { duration: 0.12 } : SHEET_PAGE_SPRING}
              >
                {page.pushed ? pushed : main}
              </motion.div>
            </AnimatePresence>
          </GlassSheet>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {menu && (
          <GlassMenu
            key="more"
            from={menu}
            label="More"
            align="right"
            groups={[SORTS.map((s) => ({ ...s, on: s.id === sort })), [{ id: 'share', label: 'Share', icon: 'share' }]]}
            onPick={(id) => (SORTS.some((s) => s.id === id) ? setSort(id) : setTapped(id), setMenu(null))}
            onClose={() => setMenu(null)}
            dataAttr={{ 'data-kit-menu': 'more' }}
          />
        )}
      </AnimatePresence>
      {/* A choice only (kind="radio"), as the map's Map layers pill opens it: the same two layers as the sheet's rows. */}
      <AnimatePresence>
        {layersMenu && (
          <GlassMenu
            key="layers"
            from={layersMenu}
            label="Map layers"
            kind="radio"
            align="right"
            groups={[[
              { id: 'thermal', label: 'Traffic', on: layer === 'thermal' },
              { id: 'mine', label: 'Mine', on: layer === 'mine' },
            ]]}
            onPick={(id) => (setLayer(id === 'mine' ? 'mine' : 'thermal'), setLayersMenu(null))}
            onClose={() => setLayersMenu(null)}
            dataAttr={{ 'data-kit-menu': 'layers' }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
