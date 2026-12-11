import type { CapacitorConfig } from '@capacitor/cli';

// Launch-screen indigo: the middle of the icon's background gradient (#8A2BFF -> #5200C2).
const INDIGO = '#6E16E0';

// Only `npm run android:local` sets CAP_ANDROID_LOCAL: it lets the emulator reach the host machine over plain http.
// An env var like VITE_API_BASE never turns cleartext on by itself.
const localApi = process.env.CAP_ANDROID_LOCAL === '1';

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
