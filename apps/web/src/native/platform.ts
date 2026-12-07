import { Capacitor } from '@capacitor/core';

export const isNative = (): boolean => Capacitor.isNativePlatform();

export const API_BASE: string = (import.meta.env.VITE_API_BASE || 'https://vektclimb.com').replace(/\/+$/, '');
