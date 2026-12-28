import { Suspense, lazy, useState } from 'react';
import { AppShell } from '@mytable/core';
import { AccountMenu } from './account/AccountMenu.jsx';

const ShareModal = lazy(() => import('./share/ShareModal.jsx'));

export default function Workspace({ user }) {
  const [sharing, setSharing] = useState(false);
  return (
    <>
      <AppShell
        headerExtra={<AccountMenu user={user} />}
        worldMenuExtra={(closeMenu) => (
          <button className="world-dropdown-item" onClick={() => { closeMenu(); setSharing(true); }}>
            <span>🔗</span> Link para jogadores
          </button>
        )}
      />
      {sharing && <Suspense fallback={null}><ShareModal onClose={() => setSharing(false)} /></Suspense>}
    </>
  );
}
