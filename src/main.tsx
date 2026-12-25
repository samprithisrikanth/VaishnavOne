import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { CollegeLanding } from './modules/college/CollegeLanding';
import './index.css';

const Workspace = lazy(() => import('./App.tsx'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {window.location.pathname.startsWith('/workspace')
      ? <Suspense fallback={<p role="status">Loading workspace…</p>}><Workspace /></Suspense>
      : <CollegeLanding />}
  </StrictMode>
);
