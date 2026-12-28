import { useState, useEffect } from 'react';
import { useStore } from '../store';
import { Modal, ModalBody, ModalFoot } from '../components/Modal';
import { PanelLayout } from '../components/PanelLayout';

const SUGGESTED_TAGS = ['Passado do mundo', 'Objeto/Item', 'Lenda Urbana Regional'];

const DIACRITICS_RE = new RegExp('[\\u0300-\\u036f]', 'g');
function normalizeSearch(str) {
  return (str || '').normalize('NFD').replace(DIACRITICS_RE, '').toLowerCase();
}

function getPath(sectionId, sections) {
  const path = [];
  let current = sections.find((s) => s.id === sectionId);
  while (current) {
    path.unshift(current);
    current = sections.find((s) => s.id === current.parentId);
  }
  return path;
}

function TagChips({ tags }) {
  if (!tags?.length) return null;
  return (
    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
      {tags.map((t) => (
        <span key={t} className="badge" style={{ borderColor: 'var(--gold-dim)', color: 'var(--gold-dim)' }}>{t}</span>
      ))}
    </div>
  );
}

function SectionCard({ section, onOpen, onEdit, onDelete }) {
  return (
    <div className="card clickable" onClick={onOpen} style={{ padding: '10px 12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-head)', fontSize: '0.9rem', color: 'var(--gold)' }}>
            📁 {section.name}
          </div>
          {section.description && (
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {section.description}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
          <button className="btn-icon" onClick={(e) => { e.stopPropagation(); onEdit(); }} title="Editar seção">✏️</button>
          <button className="btn-icon" onClick={(e) => { e.stopPropagation(); onDelete(); }} title="Remover seção">🗑️</button>
        </div>
      </div>
    </div>
  );
}

function EntryCard({ entry, onClick, selected, breadcrumb }) {
  return (
    <div className={`card clickable ${selected ? 'selected' : ''}`} onClick={onClick} style={{ padding: '10px 12px' }}>
      <div style={{ fontFamily: 'var(--font-head)', fontSize: '0.9rem', color: 'var(--text)', marginBottom: '4px' }}>
        📜 {entry.title}
      </div>
      {breadcrumb && (
        <div style={{ fontSize: '0.72rem', color: 'var(--text-faint)', marginBottom: '4px' }}>{breadcrumb}</div>
      )}
      <TagChips tags={entry.tags} />
    </div>
  );
}

function EntryDetail({ entry, locations, npcs, onEdit, onDelete, onGoToNPC }) {
  const linkedLocations = locations.filter((l) => entry.locationIds?.includes(l.id));
  const linkedNPCs = npcs.filter((n) => entry.npcIds?.includes(n.id));

  return (
    <div className="panel-detail">
      <div className="detail-header">
        <div>
          <div className="detail-title">📜 {entry.title}</div>
          <div style={{ marginTop: '6px' }}><TagChips tags={entry.tags} /></div>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button className="btn btn-ghost btn-sm" onClick={onEdit}>✏️</button>
          <button className="btn btn-danger btn-sm" onClick={onDelete}>🗑️</button>
        </div>
      </div>

      {entry.content && (
        <div className="detail-section">
          <div className="detail-section-title">Conteúdo</div>
          <p style={{ fontSize: '0.95rem', lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{entry.content}</p>
        </div>
      )}

      {linkedLocations.length > 0 && (
        <div className="detail-section">
          <div className="detail-section-title">Locais associados</div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {linkedLocations.map((l) => (
              <span key={l.id} className="badge">📍 {l.name}</span>
            ))}
          </div>
        </div>
      )}

      {linkedNPCs.length > 0 && (
        <div className="detail-section">
          <div className="detail-section-title">NPCs associados</div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {linkedNPCs.map((n) => (
              <span
                key={n.id}
                className="badge"
                style={{ cursor: 'pointer' }}
                onClick={() => onGoToNPC(n.id)}
              >
                👤 {n.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function EditSectionModal({ section, onSave, onClose }) {
  const isNew = !section?.id;
  const [form, setForm] = useState(section || { name: '', description: '' });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Modal title={isNew ? 'Nova Seção' : `Editar: ${section.name}`} onClose={onClose} size="sm">
      <ModalBody>
        <div className="form-group">
          <label className="form-label">Nome *</label>
          <input className="form-input" value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus />
        </div>
        <div className="form-group">
          <label className="form-label">Descrição</label>
          <textarea className="form-textarea" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} />
        </div>
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => onSave(form)} disabled={!form.name.trim()}>
          {isNew ? 'Criar' : 'Salvar'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

function EditEntryModal({ entry, locations, npcs, onSave, onClose }) {
  const isNew = !entry?.id;
  const [form, setForm] = useState(entry || {
    title: '', content: '', tags: [], locationIds: [], npcIds: [],
  });
  const [newTag, setNewTag] = useState('');
  const [locSearch, setLocSearch] = useState('');
  const [npcSearch, setNpcSearch] = useState('');
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const toggleTag = (tag) => {
    setForm((f) => ({
      ...f,
      tags: f.tags.includes(tag) ? f.tags.filter((t) => t !== tag) : [...f.tags, tag],
    }));
  };

  const addCustomTag = () => {
    const tag = newTag.trim();
    if (tag && !form.tags.includes(tag)) {
      setForm((f) => ({ ...f, tags: [...f.tags, tag] }));
    }
    setNewTag('');
  };

  const toggleId = (key, id) => {
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id],
    }));
  };

  const filteredLocations = locations.filter((l) => l.name.toLowerCase().includes(locSearch.toLowerCase()));
  const filteredNpcs = npcs.filter((n) => n.name.toLowerCase().includes(npcSearch.toLowerCase()));

  return (
    <Modal title={isNew ? 'Novo Lore' : `Editar: ${entry.title}`} onClose={onClose} size="md">
      <ModalBody>
        <div className="form-group">
          <label className="form-label">Título *</label>
          <input className="form-input" value={form.title} onChange={(e) => set('title', e.target.value)} autoFocus />
        </div>

        <div className="form-group">
          <label className="form-label">Tags</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}>
            {SUGGESTED_TAGS.map((t) => (
              <button
                key={t}
                type="button"
                className={`pill ${form.tags.includes(t) ? 'active' : ''}`}
                onClick={() => toggleTag(t)}
              >
                {t}
              </button>
            ))}
            {form.tags.filter((t) => !SUGGESTED_TAGS.includes(t)).map((t) => (
              <button
                key={t}
                type="button"
                className="pill active"
                onClick={() => toggleTag(t)}
              >
                {t} ✕
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <input
              className="form-input"
              style={{ flex: 1 }}
              placeholder="Tag personalizada..."
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomTag(); } }}
            />
            <button type="button" className="btn btn-ghost btn-sm" onClick={addCustomTag}>+ Adicionar</button>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Conteúdo</label>
          <textarea className="form-textarea" rows={7} value={form.content} onChange={(e) => set('content', e.target.value)} />
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Locais associados</label>
            <input
              className="search-input"
              style={{ marginBottom: '6px' }}
              placeholder="Buscar local..."
              value={locSearch}
              onChange={(e) => setLocSearch(e.target.value)}
            />
            <div style={{ maxHeight: '160px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '6px' }}>
              {filteredLocations.length === 0 && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-faint)', padding: '4px' }}>Nenhum local</div>
              )}
              {filteredLocations.map((l) => (
                <label key={l.id} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', padding: '3px 2px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.locationIds.includes(l.id)} onChange={() => toggleId('locationIds', l.id)} />
                  {l.name}
                </label>
              ))}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">NPCs associados</label>
            <input
              className="search-input"
              style={{ marginBottom: '6px' }}
              placeholder="Buscar NPC..."
              value={npcSearch}
              onChange={(e) => setNpcSearch(e.target.value)}
            />
            <div style={{ maxHeight: '160px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '6px' }}>
              {filteredNpcs.length === 0 && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-faint)', padding: '4px' }}>Nenhum NPC</div>
              )}
              {filteredNpcs.map((n) => (
                <label key={n.id} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', padding: '3px 2px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.npcIds.includes(n.id)} onChange={() => toggleId('npcIds', n.id)} />
                  {n.name}
                </label>
              ))}
            </div>
          </div>
        </div>
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => onSave(form)} disabled={!form.title.trim()}>
          {isNew ? 'Criar' : 'Salvar'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

export function LoreView() {
  const {
    activeWorldId, loreSections, loreEntries, locations, npcs,
    addLoreSection, updateLoreSection, deleteLoreSection,
    addLoreEntry, updateLoreEntry, deleteLoreEntry, goToNPC,
    pendingLoreEntryId, clearPendingLoreEntryId,
  } = useStore();

  const worldSections  = loreSections.filter((s) => s.worldId === activeWorldId);
  const worldEntries   = loreEntries.filter((e) => e.worldId === activeWorldId);
  const worldLocations = locations.filter((l) => l.worldId === activeWorldId);
  const worldNpcs      = npcs.filter((n) => n.worldId === activeWorldId);

  const [currentSectionId, setCurrentSectionId] = useState(null);
  const [selectedEntryId, setSelectedEntryId]   = useState(null);
  const [editingSection, setEditingSection]     = useState(null);
  const [editingEntry, setEditingEntry]         = useState(null);
  const [search, setSearch]                     = useState('');

  // Arriving from another view (e.g. "ver lore" on an entry linked to a NPC/local).
  useEffect(() => {
    if (!pendingLoreEntryId) return;
    const entry = worldEntries.find((e) => e.id === pendingLoreEntryId);
    if (entry) {
      setCurrentSectionId(entry.sectionId);
      setSelectedEntryId(entry.id);
      setSearch('');
    }
    clearPendingLoreEntryId();
    // Only on arrival: later changes to the entries must not move the user.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLoreEntryId, clearPendingLoreEntryId]);

  const breadcrumbPath = getPath(currentSectionId, worldSections);
  const childSections = worldSections.filter((s) => s.parentId === currentSectionId);
  const childEntries = worldEntries.filter((e) => e.sectionId === currentSectionId);

  const searching = search.trim().length > 0;
  const searchTerms = normalizeSearch(search).split(/\s+/).filter(Boolean);
  const searchResults = searching
    ? worldEntries.filter((e) => {
        const haystack = normalizeSearch([e.title, e.content, ...(e.tags || [])].join(' \u0000 '));
        return searchTerms.every((term) => haystack.includes(term));
      })
    : [];

  const selectedEntry = worldEntries.find((e) => e.id === selectedEntryId);

  const handleSaveSection = (form) => {
    if (form.id) updateLoreSection(form.id, form);
    else addLoreSection({ ...form, worldId: activeWorldId, parentId: currentSectionId });
    setEditingSection(null);
  };

  const handleDeleteSection = (section) => {
    if (!confirm(`Remover a seção "${section.name}"? Sub-seções e pedaços de lore dentro dela também serão removidos.`)) return;
    deleteLoreSection(section.id);
  };

  const handleSaveEntry = (form) => {
    if (form.id) updateLoreEntry(form.id, form);
    else addLoreEntry({ ...form, worldId: activeWorldId, sectionId: currentSectionId });
    setEditingEntry(null);
  };

  const handleDeleteEntry = (id) => {
    if (!confirm('Remover este pedaço de lore?')) return;
    deleteLoreEntry(id);
    setSelectedEntryId(null);
  };

  const openSection = (id) => {
    setCurrentSectionId(id);
    setSelectedEntryId(null);
    setSearch('');
  };

  return (
    <PanelLayout detailOpen={!!selectedEntry} onBack={() => setSelectedEntryId(null)}>
      <div className="panel-list" style={{ width: '320px' }}>
        <div className="section-header">
          <span className="section-title">Lore</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditingSection({})}>+ Seção</button>
            <button className="btn btn-primary btn-sm" onClick={() => setEditingEntry({})}>+ Lore</button>
          </div>
        </div>

        <div className="search-wrap">
          <input className="search-input" placeholder="Buscar em todo o lore..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        {!searching && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px', padding: '6px 12px', fontSize: '0.78rem', color: 'var(--text-muted)', borderBottom: '1px solid var(--border)' }}>
            <span
              style={{ cursor: 'pointer', color: currentSectionId === null ? 'var(--gold)' : 'var(--text-muted)' }}
              onClick={() => openSection(null)}
            >
              🏠 Raiz
            </span>
            {breadcrumbPath.map((s) => (
              <span key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span>/</span>
                <span
                  style={{ cursor: 'pointer', color: s.id === currentSectionId ? 'var(--gold)' : 'var(--text-muted)' }}
                  onClick={() => openSection(s.id)}
                >
                  {s.name}
                </span>
              </span>
            ))}
          </div>
        )}

        <div className="panel-list-body">
          {searching ? (
            searchResults.length === 0 ? (
              <div className="panel-empty" style={{ marginTop: '40px' }}>
                <span className="empty-icon">🔍</span>
                <span>Nada encontrado</span>
              </div>
            ) : (
              searchResults.map((entry) => {
                const path = getPath(entry.sectionId, worldSections).map((s) => s.name).join(' / ');
                return (
                  <EntryCard
                    key={entry.id}
                    entry={entry}
                    breadcrumb={path ? `🏠 / ${path}` : '🏠 Raiz'}
                    selected={entry.id === selectedEntryId}
                    onClick={() => { setCurrentSectionId(entry.sectionId); setSelectedEntryId(entry.id); setSearch(''); }}
                  />
                );
              })
            )
          ) : (
            <>
              {childSections.map((section) => (
                <SectionCard
                  key={section.id}
                  section={section}
                  onOpen={() => openSection(section.id)}
                  onEdit={() => setEditingSection(section)}
                  onDelete={() => handleDeleteSection(section)}
                />
              ))}
              {childEntries.map((entry) => (
                <EntryCard
                  key={entry.id}
                  entry={entry}
                  selected={entry.id === selectedEntryId}
                  onClick={() => setSelectedEntryId(entry.id === selectedEntryId ? null : entry.id)}
                />
              ))}
              {childSections.length === 0 && childEntries.length === 0 && (
                <div className="panel-empty" style={{ marginTop: '40px' }}>
                  <span className="empty-icon">✨</span>
                  <span>Nada por aqui ainda</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {selectedEntry ? (
        <EntryDetail
          entry={selectedEntry}
          locations={worldLocations}
          npcs={worldNpcs}
          onEdit={() => setEditingEntry(selectedEntry)}
          onDelete={() => handleDeleteEntry(selectedEntry.id)}
          onGoToNPC={goToNPC}
        />
      ) : (
        <div className="panel-empty">
          <span className="empty-icon">✨</span>
          <span>Selecione um pedaço de lore</span>
        </div>
      )}

      {editingSection !== null && (
        <EditSectionModal
          section={editingSection?.id ? editingSection : null}
          onSave={handleSaveSection}
          onClose={() => setEditingSection(null)}
        />
      )}

      {editingEntry !== null && (
        <EditEntryModal
          entry={editingEntry?.id ? editingEntry : null}
          locations={worldLocations}
          npcs={worldNpcs}
          onSave={handleSaveEntry}
          onClose={() => setEditingEntry(null)}
        />
      )}
    </PanelLayout>
  );
}
