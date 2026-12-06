// The remembered map view. Storage can be blocked (private windows, cleared site data), so every access is wrapped.
import type { MapView } from './print';

const KEY = 'vekt:mapView';

export function readMapView(): MapView {
  try {
    // Individual leads (owner, 2026-12-03): your own walls in your colour. Crew holds only once you pick it.
    return localStorage.getItem(KEY) === 'crew' ? 'crew' : 'individual';
  } catch {
    return 'individual';
  }
}

export function writeMapView(view: MapView): void {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    // Not remembered; the view still holds for this visit.
  }
}
