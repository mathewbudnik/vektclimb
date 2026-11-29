import { Segmented } from '../design/Segmented';
import type { MapView } from './print';

const OPTIONS: readonly { value: MapView; label: string }[] = [
  { value: 'crew', label: 'Crew' },
  { value: 'individual', label: 'Individual' },
];

/** Crew (walls by side) or Individual (each climber's own ink). */
export function ViewSwitch({ view, onChange }: { view: MapView; onChange: (v: MapView) => void }) {
  return <Segmented label="Map view" value={view} options={OPTIONS} onChange={onChange} dataAttr={{ 'data-map-view': view }} />;
}
