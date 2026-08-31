import { useStore } from '../store';
import { useState, useRef, useEffect } from 'react';
import { Modal, ModalBody, ModalFoot } from './Modal';
import { isFsSupported } from '../fsStorage';
import { isElectron } from '../electronStorage';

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

export function Layout({ children, fsStatus, onConnectFolder }) {
  const {
    worlds, activeWorldId, activeTab,
    setActiveWorldId, setActiveTab,
    addWorld, deleteWorld, exportWorld, importWorld, importWorldFromFolder,
  } = useStore();

  // Import dropdown (arquivo .zip vs pasta)
  const [showImportMenu, setShowImportMenu] = useState(false);
  const importMenuRef = useRef(null);
  const [isConnectingFolder, setIsConnectingFolder] = useState(false);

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
  const [importError, setImportError] = useState('');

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

  const handleExport = async () => {
    setShowWorldMenu(false);
    setIsExporting(true);
    try {
      await exportWorld(activeWorldId);
    } catch (err) {
      setImportError(err.message || 'Erro ao exportar mundo.');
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
    setImportError('');
    try {
      await importWorld(file);
    } catch (err) {
      setImportError(err.message || 'Erro ao importar mundo.');
    } finally {
      setIsImporting(false);
      e.target.value = '';
    }
  };

  const handleImportFromFolder = async () => {
    setShowImportMenu(false);
    setIsImporting(true);
    setImportError('');
    try {
      const folderHandle = await window.showDirectoryPicker();
      await importWorldFromFolder(folderHandle);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setImportError(err.message || 'Erro ao importar mundo da pasta.');
      }
    } finally {
      setIsImporting(false);
    }
  };

  const handleConnectFolder = async () => {
    setIsConnectingFolder(true);
    setImportError('');
    try {
      await onConnectFolder();
    } catch (err) {
      setImportError(err.message || 'Não foi possível conectar a pasta.');
    } finally {
      setIsConnectingFolder(false);
    }
  };

  return (
    <div className="app-shell">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <header className="app-header">
        <span className="app-logo">⚔ MyTable</span>

        {worlds.length > 0 && (
          <div className="world-selector">
            <span style={{
              color: 'var(--text-muted)', fontSize: '0.8rem',
              fontFamily: 'var(--font-head)', letterSpacing: '0.1em', textTransform: 'uppercase',
            }}>
              Mundo:
            </span>
            <select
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
                    onClick={handleExport}
                    disabled={isExporting}
                  >
                    <span>📤</span> Exportar Mundo
                  </button>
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
          {!isElectron() && fsStatus === 'connected' && (
            <span
              className="badge"
              title="Os dados dos mundos estão sendo salvos numa pasta local do seu computador."
            >
              📁 Pasta conectada
            </span>
          )}
          {!isElectron() && fsStatus === 'skipped' && (
            <button
              className="btn btn-ghost btn-sm"
              onClick={handleConnectFolder}
              disabled={isConnectingFolder}
              title="Conectar uma pasta local para salvar os mundos como arquivos"
            >
              {isConnectingFolder ? '⏳ Conectando…' : '📁 Conectar pasta'}
            </button>
          )}
          {!isElectron() && fsStatus === 'unsupported' && (
            <span
              className="badge"
              title="Seu navegador não suporta pastas locais (File System Access API). Os dados ficam salvos apenas neste navegador."
            >
              💾 Só neste navegador
            </span>
          )}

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
              disabled={isImporting}
            >
              {isImporting ? '⏳ Importando…' : '↑ Importar'}
            </button>
            {showImportMenu && (
              <div className="world-dropdown">
                <button
                  className="world-dropdown-item"
                  onClick={() => { setShowImportMenu(false); importInputRef.current?.click(); }}
                >
                  <span>🗜</span> De arquivo .zip
                </button>
                {isFsSupported() && (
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
          <button className="btn btn-ghost btn-sm" onClick={() => setShowNewWorld(true)}>
            + Novo Mundo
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

      {/* ── Modal: Erro de Import/Export ─────────────────────────────── */}
      {importError && (
        <Modal title="Erro" onClose={() => setImportError('')} size="sm">
          <ModalBody>
            <p style={{ color: 'var(--crimson-lt)', lineHeight: 1.7 }}>{importError}</p>
          </ModalBody>
          <ModalFoot>
            <button className="btn btn-ghost" onClick={() => setImportError('')}>Fechar</button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}
