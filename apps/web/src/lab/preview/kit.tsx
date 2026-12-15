// Preview of the sheet kit (design/sheetKit.tsx) for stills: /lab/preview/kit. Every piece once, on a plain dark page,
// with the type scale above the sheet. `?d=small|half|full` picks the sheet's height (half by default).
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { RemixIcon } from '../../design/remixIcons';
import { GlassSheet, GlassTile, RatingStars, SheetHeadButton, SheetRow, SheetRows, type Detent } from '../../design/sheetKit';

const ACCENT = '#79C1B4'; // the mock-up's map accent (r6 medium turquoise)

const startDetent = (): Detent => {
  const d = new URLSearchParams(window.location.search).get('d');
  return d === 'small' || d === 'full' ? d : 'half';
};

export default function KitPreview() {
  const [open, setOpen] = useState(true);
  const [detent, setDetent] = useState<Detent>(startDetent);
  const [layer, setLayer] = useState<'thermal' | 'mine'>('thermal');
  const [tapped, setTapped] = useState<string | null>(null);
  const header = (
    <div className="flex items-start gap-3 px-5 pt-3 pb-1">
      <div className="min-w-0 flex-1">
        <h2 className="type-title">
          <span className="mr-2 inline-grid h-[26px] min-w-[38px] -translate-y-[3px] place-items-center rounded-[9px] bg-[#79C1B4] px-1.5 align-middle text-[14px] font-semibold text-[#101113] tabular-nums">V4</span>
          Teal
        </h2>
        <p className="mt-1 text-[15px] text-[#9A99A2]">Pearl · set 12 days ago</p>
      </div>
      <div className="flex gap-2 pt-1">
        <SheetHeadButton name="more" icon="dotsThree" label="More" onTap={() => setTapped('more')} />
        <SheetHeadButton name="close" icon="close" label="Close" onTap={() => setOpen(false)} />
      </div>
    </div>
  );
  return (
    <div data-kit-preview data-kit-closed={!open || undefined} data-kit-tapped={tapped ?? undefined} className="fixed inset-0 overflow-hidden bg-[#121214] text-[#F2F2F3]">
      <div className="px-5 pt-[max(20px,env(safe-area-inset-top))]">
        <p className="type-caption text-[#8E8D95]">Type scale</p>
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
              <SheetRow title="Comments" value="4" data="comments" />
            </SheetRows>
            <SheetRows>
              <SheetRow title="Thermal" sub="Where people climbed this week" checked={layer === 'thermal'} onTap={() => setLayer('thermal')} data="layer-thermal" />
              <SheetRow title="Mine" sub="12 sends here" checked={layer === 'mine'} onTap={() => setLayer('mine')} data="layer-mine" />
            </SheetRows>
          </GlassSheet>
        )}
      </AnimatePresence>
    </div>
  );
}
