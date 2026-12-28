import { useStore } from '../store';
import { useState, useRef, useEffect } from 'react';
import { Modal, ModalBody, ModalFoot } from './Modal';
import { exportAllWorlds, exportWorld, importFromDriver, importFromZip } from '../transfer';
import { getPersistence, notify, useNotice, useSaveStatus } from '../services';

const NAV_ITEMS = [
  { id: 'map',        icon: '🗺️',  label: 'Mapas' },
  { id: 'locations',  icon: '🏰',  label: 'Locais' },
  { id: 'npcs',       icon: '👥',  label: 'NPCs' },
  { id: 'encounters', icon: '🎲',  label: 'Combates' },
  { sep: true },
  { id: 'players',    icon: '⚔️',  label: 'PJs' },
  { sep: true },
  { id: 'notes',      icon: '📜',  label: 'Notas' },
  { id: 'lore',       icon: '✨',  label: 'Lore' },
];

function SaveStatus() {
  const { status, error } = useSaveStatus();
  // Local saves take milliseconds — don't flicker the header on every edit.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (status !== 'saving') { setSlow(false); return; }
    const t = setTimeout(() => setSlow(true), 400);
    return () => clearTimeout(t);
  }, [status]);

  if (status === 'error') {
    return (
      <button
        className="badge save-status save-status-error"
        onClick={() => getPersistence().flush()}
        title={`${error?.message || 'Falha ao salvar.'} Clique para tentar agora.`}
      >
        ⚠ Não salvo
      </button>
    );
  }
  if (slow) return <span className="badge save-status">Salvando…</span>;
  return null;
}

export function Layout({ children, headerExtra, worldMenuExtra, pickFolder }) {
  const {
    worlds, activeWorldId, activeTab,
    setActiveWorldId, setActiveTab,
    addWorld, deleteWorld,
  } = useStore();

  // Import dropdown (arquivo .zip vs pasta)
  const [showImportMenu, setShowImportMenu] = useState(false);
  const importMenuRef = useRef(null);

  // New world
  const [showNewWorld, setShowNewWorld] = useState(false);
  const [newWorldName, setNewWorldName] = useState('');
  const [newWorldDesc, setNewWorldDesc] = useState('');

  // World options dropdown
  const [showWorldMenu, setShowWorldMenu] = useState(false);
  const menuRef = useRef(null);

  // Delete confirmation
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Import
  const importInputRef = useRef(null);
  const [isImporting, setIsImporting] = useState(false);
  const notice = useNotice((s) => s.message);

  // Export
  const [isExporting, setIsExporting] = useState(false);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!showWorldMenu) return;
    const handler = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowWorldMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showWorldMenu]);

  useEffect(() => {
    if (!showImportMenu) return;
    const handler = (e) => {
      if (importMenuRef.current && !importMenuRef.current.contains(e.target)) {
        setShowImportMenu(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showImportMenu]);

  const activeWorld = worlds.find(w => w.id === activeWorldId);

  const handleAddWorld = () => {
    if (!newWorldName.trim()) return;
    addWorld({ name: newWorldName.trim(), description: newWorldDesc.trim(), mapImage: '', system: 'agnostic' });
    setNewWorldName('');
    setNewWorldDesc('');
    setShowNewWorld(false);
  };

  const runExport = async (job) => {
    setShowWorldMenu(false);
    setIsExporting(true);
    try {
      await job();
    } catch (err) {
      notify(err.message || 'Erro ao exportar mundo.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteConfirm = () => {
    deleteWorld(activeWorldId);
    setShowDeleteConfirm(false);
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    try {
      await importFromZip(file);
    } catch (err) {
      notify(err.message || 'Erro ao importar mundo.');
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  const handleImportFromFolder = async () => {
    setShowImportMenu(false);
    setIsImporting(true);
    try {
      await importFromDriver(await pickFolder());
    } catch (err) {
      if (err?.name !== 'AbortError') {
        notify(err.message || 'Erro ao importar mundo da pasta.');
      }
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="app-shell">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <header className="app-header">
        <span className="app-logo">⚔<span className="hide-narrow"> MyTable</span></span>

        {worlds.length > 0 && (
          <div className="world-selector">
            <span className="hide-narrow" style={{
              color: 'var(--text-muted)', fontSize: '0.8rem',
              fontFamily: 'var(--font-head)', letterSpacing: '0.1em', textTransform: 'uppercase',
            }}>
              Mundo:
            </span>
            <select
              aria-label="Mundo"
              value={activeWorldId || ''}
              onChange={(e) => setActiveWorldId(e.target.value)}
            >
              {worlds.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>

            {/* World options dropdown */}
            <div ref={menuRef} style={{ position: 'relative' }}>
              <button
                className="btn btn-ghost btn-icon btn-sm"
                onClick={() => setShowWorldMenu(v => !v)}
                title="Opções do mundo"
                disabled={!activeWorldId || isExporting}
                style={{ fontSize: '0.95rem' }}
              >
                {isExporting ? '⏳' : '⚙'}
              </button>

              {showWorldMenu && (
                <div className="world-dropdown">
                  <button
                    className="world-dropdown-item"
                    onClick={() => runExport(() => exportWorld(activeWorldId))}
                    disabled={isExporting}
                  >
                    <span>📤</span> Exportar Mundo
                  </button>
                  <button
                    className="world-dropdown-item"
                    onClick={() => runExport(exportAllWorlds)}
                    disabled={isExporting}
                  >
                    <span>🗄</span> Exportar tudo (backup)
                  </button>
                  {worldMenuExtra?.(() => setShowWorldMenu(false))}
                  <div className="world-dropdown-sep" />
                  <button
                    className="world-dropdown-item world-dropdown-danger"
                    onClick={() => { setShowWorldMenu(false); setShowDeleteConfirm(true); }}
                  >
                    <span>🗑</span> Excluir Mundo
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="header-spacer" />

        <div className="header-actions">
          <SaveStatus />
          {headerExtra}

          {/* Hidden file input for import */}
          <input
            ref={importInputRef}
            type="file"
            accept=".zip"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
          <div ref={importMenuRef} style={{ position: 'relative' }}>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setShowImportMenu(v => !v)}
              aria-label="Importar"
              title="Importar mundo"
              disabled={isImporting}
            >
              {isImporting ? '⏳' : '↑'} <span className="hide-narrow">{isImporting ? 'Importando…' : 'Importar'}</span>
            </button>
            {showImportMenu && (
              <div className="world-dropdown">
                <button
                  className="world-dropdown-item"
                  onClick={() => { setShowImportMenu(false); importInputRef.current?.click(); }}
                >
                  <span>🗜</span> De arquivo .zip
                </button>
                {pickFolder && (
                  <button
                    className="world-dropdown-item"
                    onClick={handleImportFromFolder}
                  >
                    <span>📁</span> De pasta
                  </button>
                )}
              </div>
            )}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => setShowNewWorld(true)} aria-label="+ Novo Mundo" title="Novo mundo">
            + <span className="hide-narrow">Novo Mundo</span>
          </button>
        </div>
      </header>

      {/* ── Sidebar ─────────────────────────────────────────────────── */}
      <nav className="app-sidebar">
        {NAV_ITEMS.map((item, i) =>
          item.sep ? (
            <div key={`sep-${i}`} className="nav-sep" />
          ) : (
            <button
              key={item.id}
              className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
              title={item.label}
            >
              <span>{item.icon}</span>
              <span className="nav-label">{item.label}</span>
            </button>
          )
        )}
      </nav>

      {/* ── Main ────────────────────────────────────────────────────── */}
      <main className="app-main">
        {children}
      </main>

      {/* ── Modal: Novo Mundo ────────────────────────────────────────── */}
      {showNewWorld && (
        <Modal title="Novo Mundo" onClose={() => setShowNewWorld(false)} size="sm">
          <ModalBody>
            <div className="form-group">
              <label className="form-label">Nome do Mundo *</label>
              <input
                className="form-input"
                value={newWorldName}
                onChange={(e) => setNewWorldName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddWorld()}
                placeholder="Ex: Terra do Meio, Golarion…"
                autoFocus
              />
            </div>
            <div className="form-group">
              <label className="form-label">Descrição</label>
              <textarea
                className="form-textarea"
                value={newWorldDesc}
                onChange={(e) => setNewWorldDesc(e.target.value)}
                placeholder="Breve descrição do mundo…"
                rows={3}
              />
            </div>
          </ModalBody>
          <ModalFoot>
            <button className="btn btn-ghost" onClick={() => setShowNewWorld(false)}>Cancelar</button>
            <button className="btn btn-primary" onClick={handleAddWorld} disabled={!newWorldName.trim()}>
              Criar Mundo
            </button>
          </ModalFoot>
        </Modal>
      )}

      {/* ── Modal: Confirmar Exclusão ────────────────────────────────── */}
      {showDeleteConfirm && (
        <Modal title="Excluir Mundo" onClose={() => setShowDeleteConfirm(false)} size="sm">
          <ModalBody>
            <p style={{ color: 'var(--text-muted)', lineHeight: 1.7 }}>
              Tem certeza que deseja excluir{' '}
              <strong style={{ color: 'var(--text)' }}>{activeWorld?.name}</strong>?
            </p>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: 1.7, marginTop: 8 }}>
              Esta ação é irreversível e todos os dados do mundo — locais, NPCs, notas, encontros, lore — serão permanentemente removidos.
              Considere exportar o mundo antes de excluí-lo.
            </p>
          </ModalBody>
          <ModalFoot>
            <button className="btn btn-ghost" onClick={() => setShowDeleteConfirm(false)}>Cancelar</button>
            <button className="btn btn-danger" onClick={handleDeleteConfirm}>Excluir Mundo</button>
          </ModalFoot>
        </Modal>
      )}

      {/* ── Modal: Aviso ─────────────────────────────────────────────── */}
      {notice && (
        <Modal title="Aviso" onClose={() => notify('')} size="sm">
          <ModalBody>
            <p style={{ color: 'var(--crimson-lt)', lineHeight: 1.7 }}>{notice}</p>
          </ModalBody>
          <ModalFoot>
            <button className="btn btn-ghost" onClick={() => notify('')}>Fechar</button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}
