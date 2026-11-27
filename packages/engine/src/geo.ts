import type { GymConfig } from './types';

const R = 6_371_000;
const rad = (d: number) => (d * Math.PI) / 180;

export function haversineM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isGeoVerified(
  pos: { lat: number; lng: number; accuracy: number } | null,
  gym: { lat: number; lng: number },
  cfg: GymConfig,
): boolean {
  if (!pos) return false;
  const credit = Math.min(pos.accuracy, cfg.geo.maxAccuracyCreditM);
  return haversineM(pos, gym) - credit <= cfg.geo.radiusM;
}
