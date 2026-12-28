import { useEffect, useRef, useState } from 'react';
import { Modal, ModalBody, ModalFoot, exportAllWorlds, notify, useStore } from '@mytable/core';
import { supabase } from '../supabase.js';
import { deleteAccount, forgetDevice, getUsage, saveNow } from '../storage/index.js';

const CONFIRM_WORD = 'EXCLUIR';
const mb = (bytes) => `${(bytes / 1024 ** 2).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;

function Usage() {
  const [usage, setUsage] = useState(null);
  useEffect(() => {
    let cancelled = false;
    getUsage().then((u) => { if (!cancelled) setUsage(u); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  if (!usage) return <div className="account-usage">Arquivos: …</div>;
  return (
    <div className="account-usage">
      Arquivos: {mb(usage.used)} de {mb(usage.quota)}
      <progress value={usage.used} max={usage.quota} />
    </div>
  );
}

function DeleteAccountModal({ user, onClose }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const handleDelete = async () => {
    setBusy(true);
    try {
      await deleteAccount();
      await forgetDevice(user.id);
      await supabase.auth.signOut({ scope: 'local' });
    } catch (e) {
      notify(e.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Excluir conta" onClose={onClose} size="sm">
      <ModalBody>
        <p className="auth-text">
          Todos os seus mundos, imagens, anexos e links de jogadores serão apagados
          <strong> definitivamente</strong>. Se quiser guardar algo, exporte antes.
        </p>
        <label className="form-group">
          <span className="form-label">Digite {CONFIRM_WORD} para confirmar</span>
          <input className="form-input" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        </label>
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-danger" disabled={busy || text !== CONFIRM_WORD} onClick={handleDelete}>
          {busy ? 'Excluindo…' : 'Excluir minha conta'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

export function AccountMenu({ user }) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const hasWorlds = useStore((s) => s.worlds.length > 0);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const handleSignOut = async () => {
    setOpen(false);
    if (!(await saveNow()) && !confirm('Há alterações que ainda não foram salvas e serão perdidas. Sair mesmo assim?')) return;
    await forgetDevice(user.id);
    await supabase.auth.signOut({ scope: 'local' });
  };

  const handleExport = async () => {
    setOpen(false);
    try { await exportAllWorlds(); } catch (e) { notify(e.message); }
  };

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} title={user.email}>
        👤 <span className="hide-narrow">Conta</span>
      </button>
      {open && (
        <div className="world-dropdown account-dropdown" role="menu">
          <div className="account-email">{user.email}</div>
          <Usage />
          <div className="world-dropdown-sep" />
          {hasWorlds && <button className="world-dropdown-item" onClick={handleExport}><span>🗄</span> Exportar tudo</button>}
          <button className="world-dropdown-item" onClick={handleSignOut}><span>🚪</span> Sair</button>
          <div className="world-dropdown-sep" />
          <button className="world-dropdown-item world-dropdown-danger" onClick={() => { setOpen(false); setDeleting(true); }}>
            <span>🗑</span> Excluir conta
          </button>
        </div>
      )}
      {deleting && <DeleteAccountModal user={user} onClose={() => setDeleting(false)} />}
    </div>
  );
}
