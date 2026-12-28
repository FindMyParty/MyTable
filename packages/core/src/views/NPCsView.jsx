import { useState, useEffect } from 'react';
import { useStore } from '../store';
import { Modal, ModalBody, ModalFoot } from '../components/Modal';
import { PanelLayout } from '../components/PanelLayout';
import { AssetImage, fileInputHandler } from '../assets';

const ALL_TAGS = ['aliado', 'vilão', 'neutro', 'inimigo', 'cultista', 'autoridade', 'comerciante', 'lore'];

const TAG_ICONS = {
  aliado: '💚', vilão: '💀', neutro: '🔘', inimigo: '🔴',
  cultista: '🕯️', autoridade: '⚜️', comerciante: '💰', lore: '📖',
};

function NPCCard({ npc, location, onClick, selected }) {
  return (
    <div className={`card clickable ${selected ? 'selected' : ''}`} onClick={onClick}>
      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
        <div className="portrait" style={{ width: 44, height: 44, fontSize: '1.3rem', flexShrink: 0 }}>
          {npc.portrait ? <AssetImage assetRef={npc.portrait} style={{ width: '100%', height: '100%', borderRadius: 'var(--radius)' }} />
            : npc.isVillain ? '💀' : '👤'}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-head)', fontSize: '0.9rem', color: npc.isVillain ? 'var(--crimson-lt)' : 'var(--text)', marginBottom: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {npc.name}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '4px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {npc.role}
          </div>
          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
            {npc.tags?.slice(0, 3).map((t) => (
              <span key={t} className={`tag tag-${t.replace('ã', 'a').replace('é', 'e')}`}>
                {TAG_ICONS[t] || ''} {t}
              </span>
            ))}
          </div>
        </div>
      </div>
      {location && (
        <div style={{ marginTop: '6px', fontSize: '0.75rem', color: 'var(--text-faint)', display: 'flex', alignItems: 'center', gap: '4px' }}>
          📍 {location.name}
        </div>
      )}
    </div>
  );
}

function LoreLinksSection({ entries, onGoToLoreEntry }) {
  if (!entries.length) return null;
  return (
    <div className="detail-section">
      <div className="detail-section-title">Lore ({entries.length})</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {entries.map((entry) => (
          <div key={entry.id} style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '7px 10px', borderRadius: 'var(--radius)',
            background: 'var(--bg-dark)', border: '1px solid var(--border)',
          }}>
            <span style={{ fontSize: '0.9rem', flexShrink: 0 }}>📜</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: 'var(--font-head)', fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {entry.title}
              </div>
              {entry.tags?.length > 0 && (
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{entry.tags.join(', ')}</div>
              )}
            </div>
            <button
              className="btn-icon"
              style={{ fontSize: '0.8rem', padding: '2px 5px', flexShrink: 0 }}
              title="Ver pedaço de lore"
              onClick={() => onGoToLoreEntry(entry.id)}
            >➜</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function NotesLinksSection({ notes, onGoToNote }) {
  if (!notes.length) return null;
  return (
    <div className="detail-section">
      <div className="detail-section-title">Notas ({notes.length})</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        {notes.map((note) => (
          <div key={note.id} style={{
            display: 'flex', alignItems: 'center', gap: '8px',
            padding: '7px 10px', borderRadius: 'var(--radius)',
            background: 'var(--bg-dark)', border: '1px solid var(--border)',
          }}>
            <span style={{ fontSize: '0.9rem', flexShrink: 0 }}>📝</span>
            <div style={{ flex: 1, minWidth: 0, fontFamily: 'var(--font-head)', fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {note.title}
            </div>
            <button
              className="btn-icon"
              style={{ fontSize: '0.8rem', padding: '2px 5px', flexShrink: 0 }}
              title="Ver nota"
              onClick={() => onGoToNote(note.id)}
            >➜</button>
          </div>
        ))}
      </div>
    </div>
  );
}

function NPCDetail({ npc, location, loreEntries, notes, onEdit, onDelete, onGoToLoreEntry, onGoToNote }) {
  return (
    <div className="panel-detail">
      <div className="detail-header">
        <div>
          <div className="detail-title" style={{ color: npc.isVillain ? 'var(--crimson-lt)' : 'var(--gold)' }}>
            {npc.isVillain && '💀 '}{npc.name}
          </div>
          <div className="detail-subtitle">{npc.role}</div>
          <div style={{ marginTop: '8px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {npc.tags?.map((t) => (
              <span key={t} className={`tag tag-${t.replace('ã', 'a').replace('é', 'e')}`}>
                {TAG_ICONS[t] || ''} {t}
              </span>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button className="btn btn-ghost btn-sm" onClick={onEdit}>✏️ Editar</button>
          <button className="btn btn-danger btn-sm" onClick={onDelete}>🗑️</button>
        </div>
      </div>

      <div className="detail-section">
        <div className="detail-section-title">Perfil</div>
        {[
          ['Espécie', npc.species],
          ['Idade', npc.age],
          ['Alinhamento', npc.alignment],
          ['Localização', location?.name],
        ].filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="info-row">
            <span className="info-key">{k}</span>
            <span className="info-val">{v}</span>
          </div>
        ))}
      </div>

      {npc.personality && (
        <div className="detail-section">
          <div className="detail-section-title">Personalidade</div>
          <p style={{ fontSize: '0.92rem', lineHeight: 1.7 }}>{npc.personality}</p>
        </div>
      )}

      {npc.appearance && (
        <div className="detail-section">
          <div className="detail-section-title">Descrição Física</div>
          <p style={{ fontSize: '0.92rem', lineHeight: 1.7, fontStyle: 'italic', color: 'var(--text-muted)' }}>{npc.appearance}</p>
        </div>
      )}

      {npc.notes && (
        <div className="detail-section">
          <div className="detail-section-title">Notas do Mestre</div>
          <div style={{
            background: npc.isVillain ? 'rgba(154,42,42,0.1)' : 'rgba(201,168,76,0.06)',
            border: `1px solid ${npc.isVillain ? 'var(--crimson)' : 'var(--gold-dim)'}`,
            borderRadius: 'var(--radius)',
            padding: '12px',
            fontSize: '0.9rem',
            lineHeight: 1.7,
            whiteSpace: 'pre-wrap',
            color: npc.isVillain ? 'var(--crimson-lt)' : 'var(--gold)',
          }}>
            {npc.notes}
          </div>
        </div>
      )}

      <LoreLinksSection entries={loreEntries} onGoToLoreEntry={onGoToLoreEntry} />
      <NotesLinksSection notes={notes} onGoToNote={onGoToNote} />
    </div>
  );
}

const isCityType = (l) => l.type === 'cidade' || l.type === 'vila';
const locIcon = (l) => l.type === 'vila' ? '🏘️' : l.type === 'cidade' ? '🏙️' : '📍';

function EditNPCModal({ npc, locations, regions, onSave, onClose }) {
  const isNew = !npc?.id;
  const [form, setForm] = useState(npc || {
    name: '', species: '', age: '', role: '', locationId: '',
    alignment: '', personality: '', appearance: '', notes: '',
    tags: [], portrait: '', isVillain: false,
  });

  const currentLocation = locations.find((l) => l.id === form.locationId);
  const [selRegionId, setSelRegionId] = useState(
    currentLocation ? (currentLocation.regionId || '') : ''
  );
  const [selCityId, setSelCityId] = useState(
    currentLocation
      ? (isCityType(currentLocation) ? currentLocation.id : (currentLocation.cityId || ''))
      : ''
  );

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const toggleTag = (tag) => {
    setForm((f) => ({
      ...f,
      tags: f.tags.includes(tag) ? f.tags.filter((t) => t !== tag) : [...f.tags, tag],
    }));
  };

  const handlePortraitUpload = fileInputHandler('portrait', (ref) => set('portrait', ref));

  const citiesInRegion = locations.filter((l) => l.regionId === selRegionId && isCityType(l));
  const standaloneInRegion = locations.filter((l) =>
    l.regionId === selRegionId && !isCityType(l) &&
    !citiesInRegion.find((c) => c.id === l.cityId)
  );
  const subLocsInCity = locations.filter((l) => l.cityId === selCityId && !isCityType(l));

  const handleRegionChange = (regionId) => {
    setSelRegionId(regionId);
    setSelCityId('');
    set('locationId', '');
  };

  const handleLevel2Change = (value) => {
    if (!value) {
      setSelCityId('');
      set('locationId', '');
      return;
    }
    const loc = locations.find((l) => l.id === value);
    if (loc && isCityType(loc)) {
      setSelCityId(loc.id);
      set('locationId', loc.id);
    } else {
      setSelCityId('');
      set('locationId', value);
    }
  };

  const handleLevel3Change = (value) => {
    set('locationId', value || selCityId);
  };

  return (
    <Modal title={isNew ? 'Novo NPC' : `Editar: ${npc.name}`} onClose={onClose} size="md">
      <ModalBody>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Nome *</label>
            <input className="form-input" value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus />
          </div>
          <div className="form-group">
            <label className="form-label">Espécie</label>
            <input className="form-input" value={form.species} onChange={(e) => set('species', e.target.value)} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Idade / Faixa</label>
            <input className="form-input" value={form.age} onChange={(e) => set('age', e.target.value)} placeholder="jovem, adulto, idoso..." />
          </div>
          <div className="form-group">
            <label className="form-label">Alinhamento</label>
            <input className="form-input" value={form.alignment} onChange={(e) => set('alignment', e.target.value)} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Papel / Função</label>
          <input className="form-input" value={form.role} onChange={(e) => set('role', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Localização</label>
          <div className="form-row-3">
            <select className="form-select" value={selRegionId} onChange={(e) => handleRegionChange(e.target.value)}>
              <option value="">— Região —</option>
              {regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <select
              className="form-select"
              value={selCityId || form.locationId}
              onChange={(e) => handleLevel2Change(e.target.value)}
              disabled={!selRegionId}
            >
              <option value="">— Sem local fixo —</option>
              {citiesInRegion.map((c) => <option key={c.id} value={c.id}>{locIcon(c)} {c.name}</option>)}
              {standaloneInRegion.map((l) => <option key={l.id} value={l.id}>{locIcon(l)} {l.name}</option>)}
            </select>
            <select
              className="form-select"
              value={selCityId && form.locationId !== selCityId ? form.locationId : ''}
              onChange={(e) => handleLevel3Change(e.target.value)}
              disabled={!selCityId}
            >
              <option value="">— A cidade/vila em si —</option>
              {subLocsInCity.map((l) => <option key={l.id} value={l.id}>{locIcon(l)} {l.name}</option>)}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Token / Retrato</label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {form.portrait ? (
              <>
                <AssetImage assetRef={form.portrait} style={{ width: 44, height: 44, borderRadius: 'var(--radius)', objectFit: 'cover' }} />
                <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                  🔄 Trocar
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handlePortraitUpload} />
                </label>
                <button className="btn btn-danger btn-sm" onClick={() => set('portrait', '')}>✕</button>
              </>
            ) : (
              <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                📁 Carregar token/retrato
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handlePortraitUpload} />
              </label>
            )}
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Tags</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
            {ALL_TAGS.map((t) => (
              <button
                key={t}
                type="button"
                className={`pill ${form.tags.includes(t) ? 'active' : ''}`}
                onClick={() => toggleTag(t)}
              >
                {TAG_ICONS[t]} {t}
              </button>
            ))}
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">
            <input type="checkbox" checked={form.isVillain} onChange={(e) => set('isVillain', e.target.checked)} style={{ marginRight: '6px' }} />
            Marcar como Vilão
          </label>
        </div>
        <div className="form-group">
          <label className="form-label">Personalidade</label>
          <input className="form-input" value={form.personality} onChange={(e) => set('personality', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Descrição Física</label>
          <textarea className="form-textarea" rows={3} value={form.appearance} onChange={(e) => set('appearance', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Notas do Mestre</label>
          <textarea className="form-textarea" rows={4} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </div>
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => onSave(form)}>
          {isNew ? 'Criar NPC' : 'Salvar'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

export function NPCsView() {
  const {
    activeWorldId, npcs, locations, regions, loreEntries, notes, addNPC, updateNPC, deleteNPC,
    pendingNpcId, clearPendingNpcId, goToLoreEntry, goToNote,
  } = useStore();

  const worldNPCs      = npcs.filter((n) => n.worldId === activeWorldId);
  const worldLocations = locations.filter((l) => l.worldId === activeWorldId);
  const worldRegions   = regions.filter((r) => r.worldId === activeWorldId);
  const worldLoreEntries = loreEntries.filter((e) => e.worldId === activeWorldId);
  const worldNotes     = notes.filter((n) => n.worldId === activeWorldId);

  const [selectedId, setSelectedId]       = useState(null);

  // Arriving from another view (e.g. "ver detalhes" on a NPC linked to a location).
  useEffect(() => {
    if (!pendingNpcId) return;
    setSelectedId(pendingNpcId);
    clearPendingNpcId();
  }, [pendingNpcId, clearPendingNpcId]);
  const [editingNPC, setEditingNPC]       = useState(null);
  const [search, setSearch]               = useState('');
  const [filterTag, setFilterTag]         = useState('');
  const [filterRegionId, setFilterRegionId] = useState('');
  const [filterCityId, setFilterCityId]     = useState('');
  const [filterLocation, setFilterLocation] = useState('');

  const citiesInFilterRegion = worldLocations.filter((l) => l.regionId === filterRegionId && isCityType(l));
  const standaloneInFilterRegion = worldLocations.filter((l) =>
    l.regionId === filterRegionId && !isCityType(l) &&
    !citiesInFilterRegion.find((c) => c.id === l.cityId)
  );
  const subLocsInFilterCity = worldLocations.filter((l) => l.cityId === filterCityId && !isCityType(l));

  const handleFilterRegionChange = (regionId) => {
    setFilterRegionId(regionId);
    setFilterCityId('');
    setFilterLocation('');
  };

  const handleFilterLevel2Change = (value) => {
    if (!value) {
      setFilterCityId('');
      setFilterLocation('');
      return;
    }
    const loc = worldLocations.find((l) => l.id === value);
    if (loc && isCityType(loc)) {
      setFilterCityId(loc.id);
      setFilterLocation('');
    } else {
      setFilterCityId('');
      setFilterLocation(value);
    }
  };

  const handleFilterLevel3Change = (value) => {
    setFilterLocation(value);
  };

  const filtered = worldNPCs.filter((n) => {
    if (search && !n.name.toLowerCase().includes(search.toLowerCase()) && !n.role.toLowerCase().includes(search.toLowerCase())) return false;
    if (filterTag && !n.tags?.includes(filterTag)) return false;
    if (filterLocation) {
      if (n.locationId !== filterLocation) return false;
    } else if (filterCityId) {
      const loc = worldLocations.find((l) => l.id === n.locationId);
      if (n.locationId !== filterCityId && loc?.cityId !== filterCityId) return false;
    } else if (filterRegionId) {
      const loc = worldLocations.find((l) => l.id === n.locationId);
      if (loc?.regionId !== filterRegionId) return false;
    }
    return true;
  });

  const selected = worldNPCs.find((n) => n.id === selectedId);
  const selectedLocation = worldLocations.find((l) => l.id === selected?.locationId);

  const handleSave = (form) => {
    if (form.id) { updateNPC(form.id, form); }
    else { addNPC({ ...form, worldId: activeWorldId }); }
    setEditingNPC(null);
  };

  const handleDelete = (id) => {
    if (!confirm('Remover este NPC?')) return;
    deleteNPC(id);
    setSelectedId(null);
  };

  return (
    <PanelLayout detailOpen={!!selected} onBack={() => setSelectedId(null)}>
      <div className="panel-list" style={{ width: '340px' }}>
        <div className="section-header">
          <span className="section-title">NPCs <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>({filtered.length})</span></span>
          <button className="btn btn-primary btn-sm" onClick={() => setEditingNPC({})}>+ Novo</button>
        </div>

        <div className="search-wrap">
          <input className="search-input" placeholder="Buscar NPC..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        <div className="filter-pills">
          <button className={`pill ${!filterTag ? 'active' : ''}`} onClick={() => setFilterTag('')}>Todos</button>
          {ALL_TAGS.map((t) => (
            <button key={t} className={`pill ${filterTag === t ? 'active' : ''}`} onClick={() => setFilterTag(filterTag === t ? '' : t)}>
              {TAG_ICONS[t]} {t}
            </button>
          ))}
        </div>

        <div style={{ padding: '0 8px 4px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <select
            className="form-select"
            style={{ fontSize: '0.8rem' }}
            value={filterRegionId}
            onChange={(e) => handleFilterRegionChange(e.target.value)}
          >
            <option value="">Qualquer região</option>
            {worldRegions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <select
            className="form-select"
            style={{ fontSize: '0.8rem' }}
            value={filterCityId || filterLocation}
            onChange={(e) => handleFilterLevel2Change(e.target.value)}
            disabled={!filterRegionId}
          >
            <option value="">Qualquer local dessa região</option>
            {citiesInFilterRegion.map((c) => <option key={c.id} value={c.id}>{locIcon(c)} {c.name}</option>)}
            {standaloneInFilterRegion.map((l) => <option key={l.id} value={l.id}>{locIcon(l)} {l.name}</option>)}
          </select>
          <select
            className="form-select"
            style={{ fontSize: '0.8rem' }}
            value={filterCityId && filterLocation !== filterCityId ? filterLocation : ''}
            onChange={(e) => handleFilterLevel3Change(e.target.value)}
            disabled={!filterCityId}
          >
            <option value="">Toda a cidade/vila</option>
            {subLocsInFilterCity.map((l) => <option key={l.id} value={l.id}>{locIcon(l)} {l.name}</option>)}
          </select>
        </div>

        <div className="panel-list-body">
          {filtered.length === 0 && (
            <div className="panel-empty" style={{ marginTop: '40px' }}>
              <span className="empty-icon">👥</span>
              <span>Nenhum NPC encontrado</span>
            </div>
          )}
          {filtered.map((n) => {
            const loc = worldLocations.find((l) => l.id === n.locationId);
            return (
              <NPCCard
                key={n.id}
                npc={n}
                location={loc}
                selected={n.id === selectedId}
                onClick={() => setSelectedId(n.id === selectedId ? null : n.id)}
              />
            );
          })}
        </div>
      </div>

      {selected ? (
        <NPCDetail
          npc={selected}
          location={selectedLocation}
          loreEntries={worldLoreEntries.filter((e) => e.npcIds?.includes(selected.id))}
          notes={worldNotes.filter((n) => n.linkedNpcIds?.includes(selected.id))}
          onEdit={() => setEditingNPC(selected)}
          onDelete={() => handleDelete(selected.id)}
          onGoToLoreEntry={goToLoreEntry}
          onGoToNote={goToNote}
        />
      ) : (
        <div className="panel-empty">
          <span className="empty-icon">👥</span>
          <span>Selecione um NPC</span>
        </div>
      )}

      {editingNPC !== null && (
        <EditNPCModal
          npc={editingNPC?.id ? editingNPC : null}
          locations={worldLocations}
          regions={worldRegions}
          onSave={handleSave}
          onClose={() => setEditingNPC(null)}
        />
      )}
    </PanelLayout>
  );
}
