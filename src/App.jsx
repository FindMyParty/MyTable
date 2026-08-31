import { useState, useEffect } from 'react';
import { useStore, getDataFolderStatus, connectDataFolder, reconnectDataFolder } from './store';
import { isElectron } from './electronStorage';
import { Layout } from './components/Layout';
import { MapView } from './views/MapView';
import { PlayersView } from './views/PlayersView';
import { NPCsView } from './views/NPCsView';
import { LocationsView } from './views/LocationsView';
import { EncountersView } from './views/EncountersView';
import { NotesView } from './views/NotesView';
import { LoreView } from './views/LoreView';

const FS_SKIP_KEY = 'mytable-fs-skip';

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

// Full-page gate shown before the app is usable — either onboarding the user
// onto a connected data folder, or asking them to re-grant access to one
// they connected before (the browser can forget the permission grant across
// restarts). Rendered outside <Layout> since header/sidebar assume a world
// may already be selected.
function DataFolderScreen({ title, description, actionLabel, onAction, secondary }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleClick = async () => {
    setBusy(true);
    setError('');
    try {
      await onAction();
    } catch (err) {
      setError(err.message || 'Não foi possível conectar a pasta.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-darkest)', padding: '24px',
    }}>
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px',
        maxWidth: '440px', textAlign: 'center',
      }}>
        <span style={{ fontSize: '3rem' }}>📁</span>
        <span style={{ fontFamily: 'var(--font-head)', fontSize: '1.3rem', color: 'var(--gold)' }}>
          {title}
        </span>
        <p style={{ fontSize: '0.95rem', color: 'var(--text-muted)', lineHeight: 1.7 }}>
          {description}
        </p>
        {error && <p style={{ color: 'var(--crimson-lt)', fontSize: '0.9rem' }}>{error}</p>}
        <button className="btn btn-primary" onClick={handleClick} disabled={busy}>
          {busy ? 'Conectando…' : actionLabel}
        </button>
        {secondary}
      </div>
    </div>
  );
}

export default function App() {
  const activeWorldId = useStore((s) => s.activeWorldId);
  // Inside the packaged Electron build, persistence is always available
  // (fixed folder, no picker) — skip the folder gate entirely.
  const [fsStatus, setFsStatus] = useState(isElectron() ? 'connected' : 'checking');

  useEffect(() => {
    if (isElectron()) return;
    let cancelled = false;
    getDataFolderStatus().then((status) => {
      if (cancelled) return;
      // A user who explicitly chose to skip folder setup shouldn't be
      // re-prompted every load — but only while no folder was ever connected.
      if (status === 'disconnected' && localStorage.getItem(FS_SKIP_KEY)) {
        setFsStatus('skipped');
      } else {
        setFsStatus(status);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const handleConnect = async () => {
    await connectDataFolder();
    localStorage.removeItem(FS_SKIP_KEY);
    setFsStatus('connected');
  };

  const handleReconnect = async () => {
    await reconnectDataFolder();
    setFsStatus('connected');
  };

  // Avoid flashing the "no world" screen before we know whether a data
  // folder is already connected and should be loaded first.
  if (fsStatus === 'checking') return null;

  if (fsStatus === 'disconnected') {
    return (
      <DataFolderScreen
        title="Conectar pasta de dados"
        description={
          <>Escolha (ou crie) a pasta <code>storage</code> dentro da pasta do
          MyTable — é lá que cada mundo será salvo como arquivos. Você faz
          isso uma única vez; nas próximas vezes o navegador já abre direto
          nela, sem pedir de novo.</>
        }
        actionLabel="Conectar pasta"
        onAction={handleConnect}
        secondary={
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => { localStorage.setItem(FS_SKIP_KEY, '1'); setFsStatus('skipped'); }}
          >
            Continuar sem pasta (salvar só neste navegador)
          </button>
        }
      />
    );
  }

  if (fsStatus === 'needs-permission') {
    return (
      <DataFolderScreen
        title="Reconectar pasta de dados"
        description="O navegador esqueceu a permissão de acesso à sua pasta de dados. Clique abaixo para reconectar — nenhum dado foi perdido."
        actionLabel="🔒 Reconectar pasta"
        onAction={handleReconnect}
      />
    );
  }

  return (
    <Layout fsStatus={fsStatus} onConnectFolder={handleConnect}>
      {activeWorldId ? <ActiveView /> : <NoWorldScreen />}
    </Layout>
  );
}
