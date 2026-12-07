// The app's own HealthKit plugin (ios/App/App/VektHealthPlugin.swift). Only call these behind isNative().
import { registerPlugin } from '@capacitor/core';
import { isNative } from '../native/platform';
import type { Due, Window } from './rules';

export type HealthStatus = 'unavailable' | 'notDetermined' | 'authorized' | 'denied';
export type HeartRate = { avg?: number; max?: number };

type VektHealthPlugin = {
  status(): Promise<{ status: HealthStatus }>;
  requestAuthorization(): Promise<{ status: HealthStatus }>;
  saveWorkout(w: { syncId: string; version: number; start: number; end: number; brand: string }): Promise<void>;
  heartRate(w: Window): Promise<HeartRate>;
};

const VektHealth = registerPlugin<VektHealthPlugin>('VektHealth');

export const healthStatus = async (): Promise<HealthStatus> => {
  if (!isNative()) return 'unavailable';
  try {
    return (await VektHealth.status()).status;
  } catch {
    return 'unavailable';
  }
};

export const requestHealth = async (): Promise<HealthStatus> => (await VektHealth.requestAuthorization()).status;

export const saveWorkout = (w: Due & { brand: string }): Promise<void> =>
  VektHealth.saveWorkout({ syncId: w.syncId, version: w.version, start: w.start, end: w.end, brand: w.brand });

export const heartRate = (w: Window): Promise<HeartRate> => VektHealth.heartRate({ start: w.start, end: w.end });
