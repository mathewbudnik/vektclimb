import '@fontsource/chivo/latin-400.css';
import '@fontsource/chivo/latin-500.css';
import '@fontsource/chivo/latin-600.css';
import './styles/tokens.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { armSplashFallback, hideSplash } from './native/feel';
import { installNativePushTaps } from './native/push';
import { isNative } from './native/platform';
import { installNativeShim } from './native/shim';
import { router } from './router';

const queryClient = new QueryClient();

armSplashFallback();
await installNativeShim();
// A tapped notification opens its page (no-op on the web).
void installNativePushTaps((url) => router.history.push(url)).catch(() => {});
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
