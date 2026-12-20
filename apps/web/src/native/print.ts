// Prints the page's print styles. A phone's web view has no window.print(), so the app hands the page to the phone's own
// print sheet (ios/App/App/VektPrintPlugin.swift, android VektPrintPlugin.java).
import { registerPlugin } from '@capacitor/core';
import { isNative } from './platform';

const VektPrint = registerPlugin<{ print(o: { name: string }): Promise<void> }>('VektPrint');

export const printPage = (name: string): void => {
  if (isNative()) void VektPrint.print({ name });
  else window.print();
};
