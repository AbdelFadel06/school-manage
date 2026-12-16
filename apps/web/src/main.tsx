import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { queryClient } from '@/app/query-client';
import { router } from '@/app/router';
import '@/i18n';
import '@/styles/index.css';

// Notifications : chargées après le premier affichage.
const Toaster = lazy(() =>
  import('@ecole/ui/components/sonner').then((m) => ({ default: m.Toaster })),
);

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Suspense fallback={null}>
        <Toaster />
      </Suspense>
    </QueryClientProvider>
  </StrictMode>,
);
