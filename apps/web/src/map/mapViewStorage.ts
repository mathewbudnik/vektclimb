// The remembered map view. Storage can be blocked (private windows, cleared site data), so every access is wrapped.
import type { MapView } from './print';

const KEY = 'vekt:mapView';

export function readMapView(): MapView {
  try {
    return localStorage.getItem(KEY) === 'individual' ? 'individual' : 'crew';
  } catch {
    return 'crew';
  }
}

export function writeMapView(view: MapView): void {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    // Not remembered; the view still holds for this visit.
  }
}
