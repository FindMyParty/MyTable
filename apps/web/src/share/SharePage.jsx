import { useEffect, useState } from 'react';
import { NoticeDialog, configureAssets } from '@mytable/core/viewer';
import { cacheNameFor, createCloudAssets } from '../storage/assets.js';
import { post } from '../http.js';
import { ShareView } from './ShareView.jsx';

const REFRESH_MS = 30000;

// Page opened by players: no login, read-only. The token in the address only
// reaches the published copy and the files that copy uses.
export default function SharePage({ token }) {
  const [state, setState] = useState({ phase: 'loading' });

  useEffect(() => {
    const scope = `share-${token}`;
    configureAssets(createCloudAssets({
      scope,
      api: ({ names }) => post('/functions/v1/assets', { op: 'urls', share: token, names }),
    }));

    let last = 0;
    const load = async () => {
      last = Date.now();
      try {
        const share = await post('/rest/v1/rpc/get_share', { p_token: token });
        if (!share) {
          await globalThis.caches?.delete(cacheNameFor(scope)).catch(() => {});
          setState({ phase: 'gone' });
          return;
        }
        document.title = `${share.payload.name} — MyTable`;
        setState((s) => (s.updatedAt === share.updatedAt ? s : { phase: 'ready', ...share }));
      } catch (e) {
        console.error('[MyTable] Could not open the link:', e);
        // Keep showing what is already open when a refresh fails.
        setState((s) => (s.phase === 'ready' ? s : { phase: 'failed' }));
      }
    };
    const onVisible = () => { if (document.visibilityState === 'visible' && Date.now() - last > REFRESH_MS) load(); };
    load();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [token]);

  if (state.phase === 'ready') return <><ShareView data={state.payload} /><NoticeDialog /></>;
  return (
    <div className="web-splash">
      {state.phase === 'loading' && <span className="web-splash-mark">⚔</span>}
      {state.phase === 'gone' && <p>Este link não está mais disponível. Peça um novo ao mestre.</p>}
      {state.phase === 'failed' && (
        <>
          <p>Não foi possível abrir o link. Verifique sua internet.</p>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>Tentar de novo</button>
        </>
      )}
    </div>
  );
}
