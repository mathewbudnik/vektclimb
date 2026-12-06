import './styles/tokens.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { armSplashFallback, hideSplash } from './native/feel';
import { installNativeShim } from './native/shim';
import { router } from './router';

const queryClient = new QueryClient();

armSplashFallback();
await installNativeShim();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);

hideSplash();
