import { useStore } from './store';
import { getPersistence, useSaveStatus } from './services';
import { Layout } from './components/Layout';
import { MapView } from './views/MapView';
import { PlayersView } from './views/PlayersView';
import { NPCsView } from './views/NPCsView';
import { LocationsView } from './views/LocationsView';
import { EncountersView } from './views/EncountersView';
import { NotesView } from './views/NotesView';
import { LoreView } from './views/LoreView';

function ActiveView() {
  const activeTab = useStore((s) => s.activeTab);

  switch (activeTab) {
    case 'map':       return <MapView />;
    case 'players':   return <PlayersView />;
    case 'npcs':      return <NPCsView />;
    case 'locations': return <LocationsView />;
    case 'encounters':return <EncountersView />;
    case 'notes':     return <NotesView />;
    case 'lore':      return <LoreView />;
    default:          return <MapView />;
  }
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
