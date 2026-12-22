import './styles/tokens.css';
import './native/fonts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { clearOldAccent } from './design/accent';
import { installTouchFeedback } from './design/haptics';
import { installErrorReports } from './errorReport';
import { installGlassTilt } from './design/tilt';
import { installAndroidBackButton } from './native/backButton';
import { armSplashFallback, hideSplash } from './native/feel';
import { installNativePushTaps } from './native/push';
import { isNative } from './native/platform';
import { installNativeShim } from './native/shim';
import { router } from './router';

const queryClient = new QueryClient();

armSplashFallback();
// The beta accent choice is gone: a device that saved Momentum or Soft forgets it (design/accent.ts).
clearOldAccent();
// Crashes post a scrubbed line to the worker's log (errorReport.ts); the route is the pattern, never the address.
installErrorReports(() => router.state.matches.at(-1)?.routeId ?? '');
// Toggles, tabs and main actions give a haptic on touch (docs/motion-audit-2026-12-12.md, step 1).
installTouchFeedback();
// Glass controls, pills and menu rows tip toward the finger (design/tilt.ts, owner 2026-12-15).
installGlassTilt();
await installNativeShim();
// A tapped notification opens its page (no-op on the web).
void installNativePushTaps((url) => router.history.push(url)).catch(() => {});
// Android's back button goes back one page, and leaves the app only from the first page (no-op elsewhere).
void installAndroidBackButton().catch(() => {});
// Apple Health: writes finished sessions when the climber turned it on in Settings. The web never loads it.
if (isNative()) void import('./health/sync').then((m) => m.installHealthSync()).catch(() => {});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

hideSplash();
