import type { CapacitorConfig } from '@capacitor/cli';

// Launch-screen indigo: the middle of the icon's background gradient (#8A2BFF -> #5200C2).
const INDIGO = '#6E16E0';

// `npm run android:local` points the app at the emulator's host machine over plain http; a release build never does.
const localApi = (process.env.VITE_API_BASE ?? '').startsWith('http://');

const config: CapacitorConfig = {
  appId: 'com.vektclimb.app',
  appName: 'VEKT',
  // The app ships the built web bundle. Never set server.url: App Review needs a bundled app.
  webDir: 'dist',
  ios: {
    contentInset: 'never',
  },
  android: {
    allowMixedContent: localApi,
  },
  ...(localApi ? { server: { cleartext: true } } : {}),
  plugins: {
    Keyboard: {
      resize: 'body',
    },
    SplashScreen: {
      backgroundColor: INDIGO,
      // main.tsx hides it once the app has rendered (native/feel.ts hideSplash), so a cold start never shows white.
      launchAutoHide: false,
      launchShowDuration: 500,
      showSpinner: false,
    },
    // A push that arrives while the app is open still shows and sounds (the plugin shows nothing without this).
    PushNotifications: {
      presentationOptions: ['banner', 'list', 'sound'],
    },
    SocialLogin: {
      providers: {
        apple: true,
        google: true,
        facebook: false,
        twitter: false,
      },
      // The owner supplies the iOS OAuth client ID (Google Cloud, for com.vektclimb.app) as
      // GOOGLE_IOS_CLIENT_ID when building. Empty until then; the JS reads it at SocialLogin.initialize().
      google: {
        iOSClientId: process.env.GOOGLE_IOS_CLIENT_ID ?? '',
      },
    },
  },
};

export default config;
