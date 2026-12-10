// Android's system back button. Listening for it turns off the plugin's default (which closes the app), so
// this goes back one page in the app's history and leaves only when there is none. The plugin is a dynamic
// import, so the web build never loads it. iOS has no back button.
import { Capacitor } from '@capacitor/core';

export const backAction = (canGoBack: boolean): 'back' | 'exit' => (canGoBack ? 'back' : 'exit');

export async function installAndroidBackButton(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  const { App } = await import('@capacitor/app');
  await App.addListener('backButton', ({ canGoBack }) => {
    if (backAction(canGoBack) === 'back') window.history.back();
    else void App.exitApp();
  });
}
