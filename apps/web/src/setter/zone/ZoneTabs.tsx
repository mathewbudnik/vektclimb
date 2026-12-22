// The zone page's tab strip and the open tab's panel. Controlled: the page keeps which tab is open (and remembers it),
// and hands in each panel ready to draw. The strip is a glass segmented control (the setter tab bar's look): the chosen
// tab's pink pill slides to it (Aceternity's Tabs pattern on motion's layoutId), and the strip scrolls sideways on a narrow
// phone rather than squeezing the names. The phone build leaves the Gym and Photo tabs to the ⋮ menu (`hide`): a hidden
// tab joins the strip while it is the open one, so the strip always shows which tab this is.
import type { ReactNode } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { HOUSE_CURVE } from '../../design/curves';
import { pressFeedback } from '../../design/haptics';
import { ZONE_TABS, type ZoneTab } from './tabData';

type Props = { tab: ZoneTab; onTab: (tab: ZoneTab) => void; panels: Record<ZoneTab, ReactNode>; hide?: readonly ZoneTab[]; /** Only the open panel, no strip: the phone's wall, whose other tabs open from ⋮. */ bare?: boolean };

export function ZoneTabs({ tab, onTab, panels, hide = [], bare = false }: Props) {
  const reduced = useReducedMotion();
  if (bare) return <>{panels[tab]}</>;
  return (
    <div>
      <div className="overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:px-0">
        <LayoutGroup id="zone-tabs">
          <div role="tablist" aria-label="Wall overview" className="vekt-glass inline-flex min-w-full rounded-full p-[3px]">
            {ZONE_TABS.filter((t) => t.id === tab || !hide.includes(t.id)).map((t) => (
              <button
                key={t.id}
                id={`zone-tab-${t.id}`}
                type="button"
                role="tab"
                aria-selected={t.id === tab}
                aria-controls="zone-tab-panel"
                className={`relative isolate flex h-11 flex-1 items-center justify-center rounded-full px-2.5 text-[14px] whitespace-nowrap ${t.id === tab ? 'font-semibold text-[var(--on-select)]' : 'font-medium text-fg-muted'}`}
                onClick={() => {
                  if (t.id !== tab) pressFeedback('tick');
                  onTab(t.id);
                }}
              >
                {t.label}
                {t.id === tab && <motion.span layoutId="zone-tab" aria-hidden="true" className="absolute inset-0 -z-10 rounded-full bg-[var(--select)]" transition={reduced ? { duration: 0 } : HOUSE_CURVE} />}
              </button>
            ))}
          </div>
        </LayoutGroup>
      </div>
      <div id="zone-tab-panel" role="tabpanel" aria-labelledby={`zone-tab-${tab}`} className="pt-3">
        {panels[tab]}
      </div>
    </div>
  );
}
