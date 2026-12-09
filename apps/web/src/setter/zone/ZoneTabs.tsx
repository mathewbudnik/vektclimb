// The zone page's tab strip and the open tab's panel. Controlled: the page keeps which tab is open (and remembers it),
// and hands in each panel ready to draw.
import type { ReactNode } from 'react';
import { tabClass } from '../assignment';
import { ZONE_TABS, type ZoneTab } from './tabData';

type Props = { tab: ZoneTab; onTab: (tab: ZoneTab) => void; panels: Record<ZoneTab, ReactNode> };

export function ZoneTabs({ tab, onTab, panels }: Props) {
  return (
    <div>
      <div role="tablist" aria-label="Wall overview" className="flex overflow-x-auto border-b border-hair px-2 lg:px-0">
        {ZONE_TABS.map((t) => (
          <button key={t.id} id={`zone-tab-${t.id}`} type="button" role="tab" aria-selected={t.id === tab} aria-controls="zone-tab-panel" className={tabClass(t.id === tab)} onClick={() => onTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div id="zone-tab-panel" role="tabpanel" aria-labelledby={`zone-tab-${tab}`} className="pt-3">
        {panels[tab]}
      </div>
    </div>
  );
}
