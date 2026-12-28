import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import '@mytable/core/styles.css';
import './web.css';

// Player links are a separate, lighter page: no login, no editor code.
const share = /^\/s\/([0-9a-f-]{36})\/?$/.exec(window.location.pathname);
const Root = share
  ? lazy(() => import('./share/SharePage.jsx'))
  : lazy(() => import('./App.jsx'));

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={null}>
      <Root token={share?.[1]} />
    </Suspense>
  </StrictMode>
);
