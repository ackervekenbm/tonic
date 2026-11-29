// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { I18nProvider } from '@lingui/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { i18n } from './i18n';
import { createAppRouter } from './router';
import { applyTheme } from './lib/theme';
import { clearReloaded, reloadOnceOnPreloadError } from './lib/staleBuild';
import './styles/tokens.css';

applyTheme();
const router = createAppRouter();
// Every lazy route import goes through Vite's preload helper, which fires this when the chunk is gone.
window.addEventListener('vite:preloadError', (e) => reloadOnceOnPreloadError(e));
router.subscribe('onResolved', () => {
  if (!router.state.matches.some((m) => m.status === 'error')) clearReloaded();
});
const queryClient = new QueryClient();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nProvider>
  </StrictMode>,
);
