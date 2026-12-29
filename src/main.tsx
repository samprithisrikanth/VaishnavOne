import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { CollegeLanding } from './modules/college/CollegeLanding';
import './index.css';

const Workspace = lazy(() => import('./App.tsx'));
// Read the fragment before loading the workspace. Also accept previously issued query links.
const url = new URL(window.location.href);
const resetToken = new URLSearchParams(url.hash.slice(1)).get('resetToken') || url.searchParams.get('resetToken') || '';
if (resetToken) {
  window.history.replaceState(null, '', '/workspace');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {window.location.pathname.startsWith('/workspace')
      ? <Suspense fallback={<p role="status">Loading workspace…</p>}><Workspace initialResetToken={resetToken} /></Suspense>
      : <CollegeLanding />}
  </StrictMode>
);
