import { useState, useEffect } from 'react';
import { useStore } from '../store';
import { Modal, ModalBody, ModalFoot } from '../components/Modal';

const CATEGORIES = [
  { id: 'world',    label: 'Mundo',   icon: '🌍' },
  { id: 'session',  label: 'Sessão',  icon: '📅' },
  { id: 'lore',     label: 'Lore',    icon: '✨' },
  { id: 'location', label: 'Local',   icon: '🏰' },
  { id: 'npc',      label: 'NPC',     icon: '👥' },
  { id: 'player',   label: 'PJ',      icon: '⚔️' },
  { id: 'general',  label: 'Geral',   icon: '📝' },
];

function formatDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function NoteCard({ note, selected, onClick }) {
  const cat = CATEGORIES.find((c) => c.id === note.category);
  return (
    <div
      className={`card clickable ${selected ? 'selected' : ''}`}
      onClick={onClick}
      style={{ padding: '10px 12px' }}
    >
      <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', marginBottom: '4px' }}>
        <span style={{ fontSize: '0.85rem', flexShrink: 0 }}>{cat?.icon || '📝'}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: 'var(--font-head)', fontSize: '0.88rem',
            color: note.pinned ? 'var(--gold)' : 'var(--text)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {note.pinned && '📌 '}{note.title}
          </div>
        </div>
        <span style={{ fontSize: '0.68rem', color: 'var(--text-faint)', flexShrink: 0 }}>{formatDate(note.updatedAt)}</span>
      </div>
      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingLeft: '22px' }}>
        {note.content?.slice(0, 80).replace(/\n/g, ' ')}...
      </div>
      {note.category === 'session' && note.sessionNumber && (
        <div style={{ marginTop: '4px', paddingLeft: '22px' }}>
          <span className="badge">Sessão {note.sessionNumber}</span>
        </div>
      )}
    </div>
  );
}

function LinkPicker({ label, icon, options, selectedIds, onToggle }) {
  if (!options.length) return null;
  return (
    <div style={{ marginBottom: '10px' }}>
      <div style={{ fontSize: '0.72rem', color: 'var(--text-faint)', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {icon} {label}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className={`pill ${selectedIds.includes(o.id) ? 'active' : ''}`}
            onClick={() => onToggle(o.id)}
          >
            {o.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function isImageAttachment(att) {
  return (att.mime || '').startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(att.name || '');
}

function AttachmentsEditor({ attachments, onAdd, onRemove }) {
  const handleFiles = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (ev) => onAdd({ name: file.name, mime: file.type, dataUrl: ev.target.result });
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  return (
    <div>
      <div style={{ fontSize: '0.72rem', color: 'var(--text-faint)', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        📎 Anexos
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
        {attachments.map((att) => (
          <div key={att.id} style={{
            position: 'relative', width: 64, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px',
          }}>
            <a href={att.dataUrl} target="_blank" rel="noopener noreferrer" title={att.name}>
              {isImageAttachment(att) ? (
                <img src={att.dataUrl} style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }} />
              ) : (
                <div style={{
                  width: 56, height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '1.5rem', borderRadius: 'var(--radius)', border: '1px solid var(--border)', background: 'var(--bg-dark)',
                }}>📄</div>
              )}
            </a>
            <span style={{ fontSize: '0.65rem', color: 'var(--text-faint)', maxWidth: 64, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {att.name}
            </span>
            <button
              className="btn-icon"
              style={{ position: 'absolute', top: -6, right: -6, fontSize: '0.6rem', background: 'var(--bg-panel)', border: '1px solid var(--border)', borderRadius: '50%', width: 18, height: 18, lineHeight: 1 }}
              onClick={() => onRemove(att.id)}
              title="Remover anexo"
            >✕</button>
          </div>
        ))}
      </div>
      <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer', display: 'inline-flex' }}>
        📁 Adicionar anexo
        <input type="file" multiple style={{ display: 'none' }} onChange={handleFiles} />
      </label>
    </div>
  );
}

function NoteEditor({ note, worldLocations, worldNpcs, worldPlayers, onSave, onDelete, onAddAttachment, onRemoveAttachment }) {
  const [title, setTitle]   = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [category, setCategory] = useState(note.category || 'general');
  const [sessionNum, setSessionNum] = useState(note.sessionNumber || '');
  const [pinned, setPinned] = useState(note.pinned || false);
  const [linkedLocationIds, setLinkedLocationIds] = useState(note.linkedLocationIds || []);
  const [linkedNpcIds, setLinkedNpcIds] = useState(note.linkedNpcIds || []);
  const [linkedPlayerIds, setLinkedPlayerIds] = useState(note.linkedPlayerIds || []);
  const [dirty, setDirty]   = useState(false);

  useEffect(() => {
    setTitle(note.title);
    setContent(note.content);
    setCategory(note.category || 'general');
    setSessionNum(note.sessionNumber || '');
    setPinned(note.pinned || false);
    setLinkedLocationIds(note.linkedLocationIds || []);
    setLinkedNpcIds(note.linkedNpcIds || []);
    setLinkedPlayerIds(note.linkedPlayerIds || []);
    setDirty(false);
  }, [note.id]);

  const handleSave = () => {
    onSave({
      ...note, title, content, category,
      sessionNumber: sessionNum ? Number(sessionNum) : null, pinned,
      linkedLocationIds, linkedNpcIds, linkedPlayerIds,
    });
    setDirty(false);
  };

  const toggleLinked = (setter) => (id) => {
    setter((ids) => ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]);
    setDirty(true);
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Editor header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: '10px',
        padding: '10px 16px', borderBottom: '1px solid var(--border)', background: 'var(--bg-panel)',
        flexShrink: 0,
      }}>
        <input
          value={title}
          onChange={(e) => { setTitle(e.target.value); setDirty(true); }}
          style={{
            flex: 1, background: 'transparent', border: 'none', outline: 'none',
            fontFamily: 'var(--font-head)', fontSize: '1.1rem', color: 'var(--text)',
          }}
          placeholder="Título da nota..."
        />
        <select
          className="form-select"
          style={{ width: 'auto', fontSize: '0.82rem', padding: '4px 8px' }}
          value={category}
          onChange={(e) => { setCategory(e.target.value); setDirty(true); }}
        >
          {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
        </select>
        {category === 'session' && (
          <input
            type="number"
            className="form-input"
            style={{ width: '80px', fontSize: '0.82rem', padding: '4px 8px' }}
            placeholder="Sessão #"
            value={sessionNum}
            onChange={(e) => { setSessionNum(e.target.value); setDirty(true); }}
          />
        )}
        <button
          className="btn-icon"
          style={{ color: pinned ? 'var(--gold)' : 'var(--text-muted)', fontSize: '1rem' }}
          onClick={() => { setPinned(!pinned); setDirty(true); }}
          title="Fixar nota"
        >
          📌
        </button>
        {dirty && (
          <button className="btn btn-primary btn-sm" onClick={handleSave}>Salvar</button>
        )}
        <button className="btn btn-danger btn-sm" onClick={() => { if (confirm('Remover esta nota?')) onDelete(note.id); }}>
          🗑️
        </button>
      </div>

      {/* Editor body */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>
        <textarea
          className="note-editor"
          value={content}
          onChange={(e) => { setContent(e.target.value); setDirty(true); }}
          style={{ flex: 1, height: '100%', borderRadius: 0, border: 'none', resize: 'none', borderRight: '1px solid var(--border)' }}
          placeholder="Escreva sua nota aqui...

Suporte básico a **negrito** e marcadores. Use esta área para anotações de sessão, informações de mundo, segredos de personagens, ou qualquer coisa que precise lembrar durante o jogo."
        />
        <div style={{ width: '220px', flexShrink: 0, overflowY: 'auto', padding: '12px' }}>
          <LinkPicker
            label="Locais" icon="🏰"
            options={worldLocations.map((l) => ({ id: l.id, name: l.name }))}
            selectedIds={linkedLocationIds}
            onToggle={toggleLinked(setLinkedLocationIds)}
          />
          <LinkPicker
            label="NPCs" icon="👥"
            options={worldNpcs.map((n) => ({ id: n.id, name: n.name }))}
            selectedIds={linkedNpcIds}
            onToggle={toggleLinked(setLinkedNpcIds)}
          />
          <LinkPicker
            label="PJs" icon="⚔️"
            options={worldPlayers.map((p) => ({ id: p.id, name: p.name }))}
            selectedIds={linkedPlayerIds}
            onToggle={toggleLinked(setLinkedPlayerIds)}
          />
          <AttachmentsEditor
            attachments={note.attachments || []}
            onAdd={(att) => onAddAttachment(note.id, att)}
            onRemove={(attId) => onRemoveAttachment(note.id, attId)}
          />
        </div>
      </div>
    </div>
  );
}

function LinkedChips({ icon, items, onGo }) {
  if (!items.length) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
      {items.map((item) => (
        <button
          key={item.id}
          className="badge"
          style={{ cursor: 'pointer', border: '1px solid var(--border)', background: 'var(--bg-dark)' }}
          onClick={() => onGo(item.id)}
        >
          {icon} {item.name}
        </button>
      ))}
    </div>
  );
}

function NotePreview({ note, worldLocations, worldNpcs, worldPlayers, onGoToLocation, onGoToNPC, onGoToPlayer }) {
  // Simple markdown-like rendering
  const renderContent = (text) => {
    if (!text) return null;
    return text.split('\n').map((line, i) => {
      if (line.startsWith('# ')) return <h2 key={i} style={{ fontFamily: 'var(--font-head)', color: 'var(--gold)', marginBottom: '8px', marginTop: '16px' }}>{line.slice(2)}</h2>;
      if (line.startsWith('## ')) return <h3 key={i} style={{ fontFamily: 'var(--font-head)', color: 'var(--gold-dim)', marginBottom: '6px', marginTop: '12px', fontSize: '1rem' }}>{line.slice(3)}</h3>;
      if (line.startsWith('- ') || line.startsWith('• ')) return <li key={i} style={{ marginLeft: '16px', marginBottom: '2px', color: 'var(--text)' }}>{line.slice(2)}</li>;
      if (line.startsWith('**') && line.endsWith('**')) return <p key={i} style={{ fontWeight: 600, color: 'var(--gold)', marginBottom: '4px' }}>{line.slice(2, -2)}</p>;
      if (!line.trim()) return <br key={i} />;
      // Inline bold
      const parts = line.split(/\*\*(.*?)\*\*/g);
      return (
        <p key={i} style={{ marginBottom: '4px', color: 'var(--text)', lineHeight: 1.7 }}>
          {parts.map((part, j) => j % 2 === 1 ? <strong key={j} style={{ color: 'var(--gold)' }}>{part}</strong> : part)}
        </p>
      );
    });
  };

  const cat = CATEGORIES.find((c) => c.id === note.category);

  const linkedLocations = worldLocations.filter((l) => note.linkedLocationIds?.includes(l.id));
  const linkedNpcs      = worldNpcs.filter((n) => note.linkedNpcIds?.includes(n.id));
  const linkedPlayers   = worldPlayers.filter((p) => note.linkedPlayerIds?.includes(p.id));
  const hasLinks        = linkedLocations.length || linkedNpcs.length || linkedPlayers.length;
  const attachments     = note.attachments || [];

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '24px 32px' }}>
      <div style={{ maxWidth: '760px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid var(--border)' }}>
          <span style={{ fontSize: '1.5rem' }}>{cat?.icon || '📝'}</span>
          <div>
            <h1 style={{ fontFamily: 'var(--font-head)', color: 'var(--gold)', fontSize: '1.5rem' }}>{note.title}</h1>
            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              <span className="badge">{cat?.label}</span>
              {note.sessionNumber && <span className="badge">Sessão {note.sessionNumber}</span>}
              {note.pinned && <span className="badge" style={{ borderColor: 'var(--gold-dim)', color: 'var(--gold)' }}>📌 Fixada</span>}
              <span style={{ color: 'var(--text-faint)', fontSize: '0.75rem' }}>Atualizada em {formatDate(note.updatedAt)}</span>
            </div>
          </div>
        </div>
        <div style={{ fontFamily: 'var(--font-body)', fontSize: '1rem', lineHeight: 1.8 }}>
          {renderContent(note.content)}
        </div>

        {hasLinks && (
          <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <LinkedChips icon="🏰" items={linkedLocations} onGo={onGoToLocation} />
            <LinkedChips icon="👥" items={linkedNpcs} onGo={onGoToNPC} />
            <LinkedChips icon="⚔️" items={linkedPlayers} onGo={onGoToPlayer} />
          </div>
        )}

        {attachments.length > 0 && (
          <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-faint)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              📎 Anexos ({attachments.length})
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              {attachments.map((att) => (
                <a
                  key={att.id}
                  href={att.dataUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={att.name}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', width: 84, textDecoration: 'none' }}
                >
                  {isImageAttachment(att) ? (
                    <img src={att.dataUrl} style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }} />
                  ) : (
                    <div style={{
                      width: 84, height: 84, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '2rem', borderRadius: 'var(--radius)', border: '1px solid var(--border)', background: 'var(--bg-dark)',
                    }}>📄</div>
                  )}
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', maxWidth: 84, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {att.name}
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function NotesView() {
  const {
    activeWorldId, notes, locations, npcs, players,
    addNote, updateNote, deleteNote, addNoteAttachment, removeNoteAttachment,
    goToLocation, goToNPC, goToPlayer,
    pendingNoteId, clearPendingNoteId,
  } = useStore();

  const worldNotes     = notes.filter((n) => n.worldId === activeWorldId);
  const worldLocations = locations.filter((l) => l.worldId === activeWorldId);
  const worldNpcs      = npcs.filter((n) => n.worldId === activeWorldId);
  const worldPlayers   = players.filter((p) => p.worldId === activeWorldId);

  const [selectedId, setSelectedId]     = useState(null);
  const [editMode, setEditMode]         = useState(false);
  const [search, setSearch]             = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [showNewNote, setShowNewNote]   = useState(false);
  const [newNoteForm, setNewNoteForm]   = useState({ title: '', category: 'general' });

  // Arriving from another view (e.g. "ver nota" on a note linked to a location).
  useEffect(() => {
    if (!pendingNoteId) return;
    setSelectedId(pendingNoteId);
    setEditMode(false);
    clearPendingNoteId();
  }, [pendingNoteId, clearPendingNoteId]);

  const filtered = worldNotes.filter((n) => {
    if (filterCategory && n.category !== filterCategory) return false;
    if (search && !n.title.toLowerCase().includes(search.toLowerCase()) && !n.content?.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.updatedAt) - new Date(a.updatedAt);
  });

  const selected = worldNotes.find((n) => n.id === selectedId);

  const handleCreate = () => {
    if (!newNoteForm.title.trim()) return;
    addNote({
      worldId: activeWorldId,
      title: newNoteForm.title,
      content: '',
      category: newNoteForm.category,
      sessionNumber: null,
      pinned: false,
    });
    setShowNewNote(false);
    setNewNoteForm({ title: '', category: 'general' });
  };

  const handleSave = (data) => {
    updateNote(data.id, data);
  };

  const handleDelete = (id) => {
    deleteNote(id);
    if (selectedId === id) setSelectedId(null);
  };

  return (
    <div className="panel-layout">
      {/* Left panel: notes list */}
      <div className="panel-list" style={{ width: '300px' }}>
        <div className="section-header">
          <span className="section-title">Notas</span>
          <button className="btn btn-primary btn-sm" onClick={() => setShowNewNote(true)}>+ Nova</button>
        </div>

        <div className="search-wrap">
          <input className="search-input" placeholder="Buscar notas..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        <div className="filter-pills">
          <button className={`pill ${!filterCategory ? 'active' : ''}`} onClick={() => setFilterCategory('')}>Todas</button>
          {CATEGORIES.map((c) => (
            <button key={c.id} className={`pill ${filterCategory === c.id ? 'active' : ''}`} onClick={() => setFilterCategory(filterCategory === c.id ? '' : c.id)}>
              {c.icon} {c.label}
            </button>
          ))}
        </div>

        <div className="panel-list-body">
          {filtered.length === 0 && (
            <div className="panel-empty" style={{ marginTop: '40px' }}>
              <span className="empty-icon">📜</span>
              <span>Nenhuma nota encontrada</span>
            </div>
          )}
          {filtered.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              selected={note.id === selectedId}
              onClick={() => { setSelectedId(note.id); setEditMode(false); }}
            />
          ))}
        </div>
      </div>

      {/* Right panel: note content */}
      {selected ? (
        <>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {/* Mode toggle */}
            <div style={{
              display: 'flex', gap: '6px', padding: '6px 10px',
              borderBottom: '1px solid var(--border)', background: 'var(--bg-panel)',
              alignItems: 'center',
            }}>
              <button
                className={`pill ${!editMode ? 'active' : ''}`}
                onClick={() => setEditMode(false)}
              >
                👁️ Visualizar
              </button>
              <button
                className={`pill ${editMode ? 'active' : ''}`}
                onClick={() => setEditMode(true)}
              >
                ✏️ Editar
              </button>
            </div>

            {editMode ? (
              <NoteEditor
                note={selected}
                worldLocations={worldLocations}
                worldNpcs={worldNpcs}
                worldPlayers={worldPlayers}
                onSave={handleSave}
                onDelete={handleDelete}
                onAddAttachment={addNoteAttachment}
                onRemoveAttachment={removeNoteAttachment}
              />
            ) : (
              <NotePreview
                note={selected}
                worldLocations={worldLocations}
                worldNpcs={worldNpcs}
                worldPlayers={worldPlayers}
                onGoToLocation={goToLocation}
                onGoToNPC={goToNPC}
                onGoToPlayer={goToPlayer}
              />
            )}
          </div>
        </>
      ) : (
        <div className="panel-empty">
          <span className="empty-icon">📜</span>
          <span>Selecione uma nota</span>
          <p style={{ fontSize: '0.85rem', textAlign: 'center', maxWidth: '280px', color: 'var(--text-faint)' }}>
            Use as notas para registrar eventos de sessão, lore do mundo, segredos e mais.
          </p>
        </div>
      )}

      {/* New Note Modal */}
      {showNewNote && (
        <Modal title="Nova Nota" onClose={() => setShowNewNote(false)} size="sm">
          <ModalBody>
            <div className="form-group">
              <label className="form-label">Título *</label>
              <input
                className="form-input"
                value={newNoteForm.title}
                onChange={(e) => setNewNoteForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Título da nota..."
                autoFocus
                onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Categoria</label>
              <select
                className="form-select"
                value={newNoteForm.category}
                onChange={(e) => setNewNoteForm((f) => ({ ...f, category: e.target.value }))}
              >
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
              </select>
            </div>
          </ModalBody>
          <ModalFoot>
            <button className="btn btn-ghost" onClick={() => setShowNewNote(false)}>Cancelar</button>
            <button className="btn btn-primary" onClick={handleCreate}>Criar</button>
          </ModalFoot>
        </Modal>
      )}
    </div>
  );
}
