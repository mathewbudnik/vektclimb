// The map-first switch (build step 4 to 13 of docs/plan/map-first-build-order.md): on with `?mapfirst=1` or
// localStorage `vekt.mapfirst` = `1`. Off, the app is as it was. Step 13 deletes this file.
export function mapFirstOn(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get('mapfirst') === '1') return true;
    return window.localStorage.getItem('vekt.mapfirst') === '1';
  } catch {
    return false;
  }
}
