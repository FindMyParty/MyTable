import { Component, Suspense, lazy, useEffect } from 'react';
import { useStore } from './store';
import { getPersistence, useSaveStatus } from './services';
import { Layout } from './components/Layout';

// Each tab is its own chunk; once the first is on screen the others are
// fetched in the background, so switching tabs doesn't wait for the network.
const loaders = {
  map: () => import('./views/MapView').then((m) => ({ default: m.MapView })),
  players: () => import('./views/PlayersView').then((m) => ({ default: m.PlayersView })),
  npcs: () => import('./views/NPCsView').then((m) => ({ default: m.NPCsView })),
  locations: () => import('./views/LocationsView').then((m) => ({ default: m.LocationsView })),
  encounters: () => import('./views/EncountersView').then((m) => ({ default: m.EncountersView })),
  notes: () => import('./views/NotesView').then((m) => ({ default: m.NotesView })),
  lore: () => import('./views/LoreView').then((m) => ({ default: m.LoreView })),
};
const views = Object.fromEntries(Object.entries(loaders).map(([tab, load]) => [tab, lazy(load)]));

// A broken record (or, on the web, a tab whose code was replaced by a newer
// release) must not take the whole application down with it.
class ViewBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error) { console.error('[MyTable] A screen failed:', error); }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="panel-empty" style={{ gap: '16px' }}>
        <span className="empty-icon" style={{ fontSize: '2.5rem' }}>⚠</span>
        <span>Esta tela encontrou um problema. As outras abas continuam funcionando.</span>
        <button className="btn btn-primary btn-sm" onClick={() => window.location.reload()}>Recarregar</button>
      </div>
    );
  }
}

function ActiveView() {
  const activeTab = useStore((s) => s.activeTab);
  const activeWorldId = useStore((s) => s.activeWorldId);
  const View = views[activeTab] || views.map;
  useEffect(() => {
    const t = setTimeout(() => Object.values(loaders).forEach((load) => load().catch(() => {})), 1500);
    return () => clearTimeout(t);
  }, []);
  return (
    <ViewBoundary key={`${activeTab}:${activeWorldId}`}>
      <Suspense fallback={null}><View /></Suspense>
    </ViewBoundary>
  );
}

function NoWorldScreen() {
  return (
    <div className="panel-empty" style={{ gap: '16px' }}>
      <span className="empty-icon" style={{ fontSize: '3rem' }}>⚔</span>
      <span style={{ fontFamily: 'var(--font-head)', fontSize: '1.4rem', color: 'var(--gold)' }}>
        Bem-vindo ao MyTable
      </span>
      <p style={{ fontSize: '0.95rem', textAlign: 'center', maxWidth: '360px', color: 'var(--text-muted)', lineHeight: 1.7 }}>
        Sua mesa de RPG digital. Crie um mundo usando o botão <strong style={{ color: 'var(--text)' }}>+ Novo Mundo</strong> no topo para começar.
      </p>
    </div>
  );
}

function LoadingWorld({ failed }) {
  const { activeWorldId } = useStore.getState();
  return (
    <div className="panel-empty" style={{ gap: '16px' }}>
      <span className="empty-icon" style={{ fontSize: '2.5rem' }}>{failed ? '⚠' : '🗺️'}</span>
      <span>{failed ? 'Não foi possível abrir este mundo.' : 'Abrindo mundo…'}</span>
      {failed && (
        <button className="btn btn-primary btn-sm" onClick={() => getPersistence().ensureWorldLoaded(activeWorldId).catch(() => {})}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}

// The whole application once data is available. Each app adds its own bits:
//   headerExtra — node shown in the header (folder status, account menu, …)
//   worldMenuExtra — extra entries for the world options menu
//   pickFolder  — async () => folder driver; enables "importar de pasta"
export function AppShell({ headerExtra, worldMenuExtra, pickFolder }) {
  const activeWorldId = useStore((s) => s.activeWorldId);
  const loading = useSaveStatus((s) => s.loadingWorldId === activeWorldId && !!activeWorldId);
  const failed = useSaveStatus((s) => s.status === 'error');
  const ready = getPersistence().isWorldLoaded(activeWorldId);

  return (
    <Layout headerExtra={headerExtra} worldMenuExtra={worldMenuExtra} pickFolder={pickFolder}>
      {!activeWorldId ? <NoWorldScreen />
        : ready ? <ActiveView />
          : <LoadingWorld failed={failed && !loading} />}
    </Layout>
  );
}
