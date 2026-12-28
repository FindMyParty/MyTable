import { useState, useEffect } from 'react';
import { AppShell } from '@mytable/core';
import {
  connectFolder, getFolderStatus, isElectron, isFsSupported, pickFolderDriver,
  reconnectFolder, startElectron, startFromSavedFolder, startWithoutFolder,
} from './storage';

const FS_SKIP_KEY = 'mytable-fs-skip';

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

function FolderStatus({ status, onConnect }) {
  if (status === 'connected') {
    return (
      <span className="badge" title="Os dados dos mundos estão sendo salvos numa pasta local do seu computador.">
        📁 Pasta conectada
      </span>
    );
  }
  if (status === 'skipped') {
    return (
      <button
        className="btn btn-ghost btn-sm"
        onClick={onConnect}
        title="Conectar uma pasta local para salvar os mundos como arquivos"
      >
        📁 Conectar pasta
      </button>
    );
  }
  return (
    <span
      className="badge"
      title="Seu navegador não suporta pastas locais (File System Access API). Os dados ficam salvos apenas neste navegador."
    >
      💾 Só neste navegador
    </span>
  );
}

export function App() {
  // 'checking' | 'failed' | 'ready' (desktop) | folder status | 'skipped'
  const [status, setStatus] = useState('checking');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next = 'ready';
      if (isElectron()) {
        await startElectron();
      } else {
        next = await getFolderStatus();
        // Don't re-prompt someone who chose to go without a folder.
        if (next === 'disconnected' && localStorage.getItem(FS_SKIP_KEY)) next = 'skipped';
        if (next === 'connected') await startFromSavedFolder();
        if (next === 'skipped' || next === 'unsupported') await startWithoutFolder();
      }
      if (!cancelled) setStatus(next);
    })().catch((e) => {
      console.error('[MyTable] Startup failed:', e);
      if (!cancelled) { setError(e.message); setStatus('failed'); }
    });
    return () => { cancelled = true; };
  }, []);

  const handleConnect = async () => {
    await connectFolder();
    localStorage.removeItem(FS_SKIP_KEY);
    setStatus('connected');
  };

  if (status === 'checking') return null;

  if (status === 'failed') {
    return (
      <DataFolderScreen
        title="Não foi possível abrir seus dados"
        description={<>Nada foi alterado. Verifique se a pasta de dados está acessível e tente de novo.<br />{error}</>}
        actionLabel="Tentar de novo"
        onAction={async () => window.location.reload()}
      />
    );
  }

  if (status === 'disconnected') {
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
            onClick={async () => {
              localStorage.setItem(FS_SKIP_KEY, '1');
              await startWithoutFolder();
              setStatus('skipped');
            }}
          >
            Continuar sem pasta (salvar só neste navegador)
          </button>
        }
      />
    );
  }

  if (status === 'needs-permission') {
    return (
      <DataFolderScreen
        title="Reconectar pasta de dados"
        description="O navegador esqueceu a permissão de acesso à sua pasta de dados. Clique abaixo para reconectar — nenhum dado foi perdido."
        actionLabel="🔒 Reconectar pasta"
        onAction={async () => { await reconnectFolder(); setStatus('connected'); }}
      />
    );
  }

  return (
    <AppShell
      headerExtra={status !== 'ready' && (
        <FolderStatus
          status={status}
          onConnect={() => handleConnect().catch((e) => e.name !== 'AbortError' && alert(e.message))}
        />
      )}
      pickFolder={isFsSupported() ? pickFolderDriver : null}
    />
  );
}
