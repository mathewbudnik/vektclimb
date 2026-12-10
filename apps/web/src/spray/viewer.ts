// The photo viewer's maths: where the photo sits on screen. screen = photoPx * k + (x, y). Pure, no DOM.
import type { Pt } from '@vekt/shared';

export type View = { k: number; x: number; y: number };
export type Size = { w: number; h: number };
export const VIEW_MAX_SCALE = 3;

export function fitView(photo: Size, screen: Size): View {
  const k = Math.min(screen.w / photo.w, screen.h / photo.h);
  return { k, x: (screen.w - photo.w * k) / 2, y: (screen.h - photo.h * k) / 2 };
}

/** Where the photo's left (or top) edge goes on one axis: centred when the photo is smaller than the screen, else its centre stays on screen. */
function place1(pos: number, photoLen: number, screenLen: number, k: number): number {
  if (photoLen * k <= screenLen) return (screenLen - photoLen * k) / 2;
  const half = (photoLen * k) / 2;
  return Math.min(screenLen - half, Math.max(-half, pos));
}

/** Scale between fit and VIEW_MAX_SCALE; the photo can't leave the screen (its centre stays on it). */
export function clampView(v: View, photo: Size, screen: Size): View {
  const fit = fitView(photo, screen);
  const k = Math.min(Math.max(VIEW_MAX_SCALE, fit.k), Math.max(fit.k, Number.isFinite(v.k) ? v.k : fit.k));
  return { k, x: place1(v.x, photo.w, screen.w, k), y: place1(v.y, photo.h, screen.h, k) };
}

export const toPhotoPx = (v: View, s: Pt): Pt => [(s[0] - v.x) / v.k, (s[1] - v.y) / v.k];
export const toScreen = (v: View, p: Pt): Pt => [p[0] * v.k + v.x, p[1] * v.k + v.y];
export const toNorm = (px: Pt, photo: Size): Pt => [px[0] / photo.w, px[1] / photo.h];
export const fromNorm = (n: Pt, photo: Size): Pt => [n[0] * photo.w, n[1] * photo.h];

/** Zoom by `factor` about the screen point `at`: the photo point under it stays put. */
export function zoomAt(v: View, factor: number, at: Pt, photo: Size, screen: Size): View {
  const k = clampView({ ...v, k: v.k * factor }, photo, screen).k;
  const p = toPhotoPx(v, at);
  return clampView({ k, x: at[0] - p[0] * k, y: at[1] - p[1] * k }, photo, screen);
}

/** Two fingers moved from a0, b0 to a1, b1: scale by their distance ratio, and keep the photo point under their midpoint under it. */
export function pinchView(start: View, a0: Pt, b0: Pt, a1: Pt, b1: Pt, photo: Size, screen: Size): View {
  const d0 = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]);
  const d1 = Math.hypot(b1[0] - a1[0], b1[1] - a1[1]);
  const ratio = d0 > 1e-6 && d1 > 1e-6 ? d1 / d0 : 1;
  const k = clampView({ ...start, k: start.k * ratio }, photo, screen).k;
  const m0: Pt = [(a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2];
  const m1: Pt = [(a1[0] + b1[0]) / 2, (a1[1] + b1[1]) / 2];
  const p = toPhotoPx(start, m0);
  return clampView({ k, x: m1[0] - p[0] * k, y: m1[1] - p[1] * k }, photo, screen);
}

export const panBy = (v: View, dx: number, dy: number, photo: Size, screen: Size): View => clampView({ k: v.k, x: v.x + dx, y: v.y + dy }, photo, screen);
