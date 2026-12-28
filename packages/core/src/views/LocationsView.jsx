import { useState, useEffect } from 'react';
import { useStore } from '../store';
import { MapCanvas } from '../components/MapCanvas';
import { MapPicker } from '../components/MapPicker';
import { Modal, ModalBody, ModalFoot } from '../components/Modal';
import { PanelLayout } from '../components/PanelLayout';
import { AssetImage, fileInputHandler } from '../assets';

const TYPE_ICONS = {
  cidade: '🏙️', vila: '🏘️', floresta: '🌲', montanha: '⛰️',
  dungeon: '☠️', fenomeno: '⚡', fortaleza: '🏰', ilha: '🏝️',
  rota: '⚓', instituicao: '🏛️', outro: '📍',
  taverna: '🍺', loja: '🛒', casa: '🏠', acampamento: '⛺',
  caverna: '🕳️', base: '🚩', dormitorio: '🛏️', banheiro: '🛁',
};

const TYPE_LABELS = {
  cidade: 'Cidade', vila: 'Vila', floresta: 'Floresta', montanha: 'Montanha',
  dungeon: 'Dungeon', fenomeno: 'Fenômeno', fortaleza: 'Fortaleza', ilha: 'Ilha',
  rota: 'Rota', instituicao: 'Instituição', outro: 'Outro',
  taverna: 'Taverna', loja: 'Loja', casa: 'Casa', acampamento: 'Acampamento',
  caverna: 'Caverna', base: 'Base', dormitorio: 'Dormitório', banheiro: 'Casa de banho',
};

const LOCATION_TYPES = Object.keys(TYPE_ICONS);

// ── Accordion leaf row (individual location) ─────────────────────────────────
function LocationRow({ loc, selectedId, onSelect }) {
  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        padding: '6px 10px', cursor: 'pointer', borderRadius: 'var(--radius)',
        background: selectedId === loc.id ? 'var(--bg-active)' : 'var(--bg-card)',
        border: `1px solid ${selectedId === loc.id ? 'var(--gold-dim)' : 'var(--border)'}`,
        fontSize: '0.88rem', color: selectedId === loc.id ? 'var(--text)' : 'var(--text-muted)',
        transition: 'all var(--trans)',
      }}
      onClick={() => onSelect(loc.id)}
    >
      <span style={{ fontSize: '0.9rem', flexShrink: 0 }}>{TYPE_ICONS[loc.type] || '📍'}</span>
      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {loc.name}
      </span>
      {loc.status && <span style={{ fontSize: '0.6rem', color: 'var(--gold)' }}>⚠</span>}
    </div>
  );
}

// ── Level-2: city/village sub-accordion ──────────────────────────────────────
function CityAccordion({ city, subLocs, selectedId, onSelect, onAddSubLocation, onViewCityMap }) {
  const [open, setOpen] = useState(false);

  return (
    <div style={{ marginBottom: '4px' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        padding: '6px 10px', cursor: 'pointer', borderRadius: 'var(--radius)',
        background: selectedId === city.id ? 'var(--bg-active)' : 'var(--bg-mid)',
        border: `1px solid ${selectedId === city.id ? 'var(--gold-dim)' : 'var(--border)'}`,
        transition: 'all var(--trans)',
      }}>
        <span
          style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}
          onClick={() => onSelect(city.id)}
        >
          <span style={{ flexShrink: 0 }}>{TYPE_ICONS[city.type]}</span>
          <span style={{ fontFamily: 'var(--font-head)', fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {city.name}
          </span>
          {city.status && <span style={{ color: 'var(--gold)', fontSize: '0.6rem', flexShrink: 0 }}>⚠</span>}
        </span>
        {city.mapImage && (
          <button
            className="btn-icon"
            style={{ fontSize: '0.7rem', padding: '2px 4px', opacity: 0.6 }}
            onClick={e => { e.stopPropagation(); onViewCityMap(city.id); }}
            title="Ver mapa da cidade"
          >🗺️</button>
        )}
        <span
          style={{ color: 'var(--text-faint)', fontSize: '0.7rem', padding: '2px 4px', flexShrink: 0 }}
          onClick={e => { e.stopPropagation(); setOpen(o => !o); }}
        >
          {subLocs.length > 0
            ? (open ? '▲' : `▼ ${subLocs.length}`)
            : ''}
        </span>
      </div>

      {open && (
        <div style={{ paddingLeft: '16px', marginTop: '3px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
          {subLocs.map(loc => (
            <LocationRow key={loc.id} loc={loc} selectedId={selectedId} onSelect={onSelect} />
          ))}
          <button
            className="btn btn-ghost btn-sm"
            style={{ marginTop: '2px', fontSize: '0.76rem', justifyContent: 'flex-start' }}
            onClick={onAddSubLocation}
          >
            + Sub-local
          </button>
        </div>
      )}
    </div>
  );
}

// ── Level-1: region accordion ─────────────────────────────────────────────────
function RegionAccordion({ region, cities, orphanLocs, subLocsForCity, selectedId, onSelect, onAddLocation, onEditRegion, onViewCityMap }) {
  const [open, setOpen] = useState(true);
  const totalCount = cities.length + orphanLocs.length + cities.reduce((n, c) => n + subLocsForCity(c.id).length, 0);

  return (
    <div style={{ marginBottom: '8px' }}>
      <div
        style={{
          display: 'flex', alignItems: 'center', gap: '8px',
          padding: '8px 10px', cursor: 'pointer',
          background: 'var(--bg-mid)', borderRadius: 'var(--radius)',
          border: '1px solid var(--border)',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 }}
              onClick={() => setOpen(o => !o)}>
          <div style={{ width: 10, height: 10, borderRadius: '50%', background: region.color || 'var(--text-muted)', flexShrink: 0 }} />
          <span style={{ fontFamily: 'var(--font-head)', fontSize: '0.85rem', flex: 1, letterSpacing: '0.05em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {region.name}
          </span>
          {region.mapImage && <span style={{ fontSize: '0.7rem', color: 'var(--text-faint)' }} title="Possui mapa regional">🗺️</span>}
        </span>
        <span style={{ color: 'var(--text-faint)', fontSize: '0.75rem', flexShrink: 0 }}>{totalCount}</span>
        {onEditRegion && (
          <button
            className="btn-icon"
            style={{ fontSize: '0.7rem', padding: '2px 4px', opacity: 0.6 }}
            onClick={e => { e.stopPropagation(); onEditRegion(); }}
            title="Editar região"
          >✏️</button>
        )}
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', flexShrink: 0 }}
              onClick={() => setOpen(o => !o)}>{open ? '▲' : '▼'}</span>
      </div>

      {open && (
        <div style={{ paddingLeft: '12px', marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
          {cities.map(city => (
            <CityAccordion
              key={city.id}
              city={city}
              subLocs={subLocsForCity(city.id)}
              selectedId={selectedId}
              onSelect={onSelect}
              onAddSubLocation={() => onAddLocation(region.id, city.id)}
              onViewCityMap={onViewCityMap}
            />
          ))}

          {orphanLocs.map(loc => (
            <LocationRow key={loc.id} loc={loc} selectedId={selectedId} onSelect={onSelect} />
          ))}

          <button
            className="btn btn-ghost btn-sm"
            style={{ marginTop: '2px', fontSize: '0.78rem', justifyContent: 'flex-start' }}
            onClick={() => onAddLocation(region.id, null)}
          >
            + Local
          </button>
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

// ── Floating detail overlay (map-side-panel) ──────────────────────────────────
function LocationDetail({ location, region, npcs, loreEntries, notes, onEdit, onDelete, onAddPOI, onDeletePOI, onGoToNPC, onGoToLoreEntry, onGoToNote, onClose }) {
  return (
    <div className="map-side-panel open" style={{ width: '360px' }}>
      <div className="section-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span style={{ fontSize: '1.1rem' }}>{TYPE_ICONS[location.type] || '📍'}</span>
          <span className="section-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {location.name}
          </span>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
          <button className="btn btn-ghost btn-sm" onClick={onEdit}>✏️</button>
          <button className="btn btn-danger btn-sm" onClick={onDelete}>🗑️</button>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 16px' }}>
        <div style={{ marginBottom: '10px', display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="badge">{TYPE_ICONS[location.type]} {TYPE_LABELS[location.type] || location.type}</span>
          {region && (
            <span className="badge" style={{ color: region.color }}>
              <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: region.color, marginRight: 4 }} />
              {region.name}
            </span>
          )}
          {location.mapX != null && (
            <span className="badge" title="Posicionado no mapa mundi">🌍</span>
          )}
          {location.regionMapX != null && (
            <span className="badge" title="Posicionado no mapa regional">🗺️</span>
          )}
          {location.cityMapX != null && (
            <span className="badge" title="Posicionado no mapa da cidade">🏙️</span>
          )}
          {(location.type === 'cidade' || location.type === 'vila') && location.mapImage && (
            <span className="badge" title="Possui mapa próprio">📌 mapa próprio</span>
          )}
        </div>

        {location.status && (
          <div style={{
            background: 'rgba(201,168,76,0.08)', border: '1px solid var(--gold-dim)',
            borderRadius: 'var(--radius)', padding: '10px 12px',
            fontSize: '0.88rem', color: 'var(--gold)', marginBottom: '12px',
            display: 'flex', gap: '8px', alignItems: 'flex-start',
          }}>
            <span>⚠️</span><span>{location.status}</span>
          </div>
        )}

        {location.description && (
          <div className="detail-section">
            <div className="detail-section-title">Descrição</div>
            <p style={{ fontSize: '0.92rem', lineHeight: 1.7 }}>{location.description}</p>
          </div>
        )}

        {npcs.length > 0 && (
          <div className="detail-section">
            <div className="detail-section-title">NPCs ({npcs.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {npcs.map(npc => (
                <div key={npc.id} style={{
                  display: 'flex', alignItems: 'center', gap: '8px',
                  padding: '7px 10px', borderRadius: 'var(--radius)',
                  background: 'var(--bg-dark)', border: '1px solid var(--border)',
                }}>
                  <div className="portrait" style={{ width: 30, height: 30, fontSize: '1rem', flexShrink: 0 }}>
                    {npc.portrait ? <AssetImage assetRef={npc.portrait} style={{ width: '100%', height: '100%', borderRadius: 'var(--radius)', objectFit: 'cover' }} />
                      : npc.isVillain ? '💀' : '👤'}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: 'var(--font-head)', fontSize: '0.88rem', color: npc.isVillain ? 'var(--crimson-lt)' : 'var(--text)' }}>
                      {npc.name}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{npc.role}</div>
                  </div>
                  <button
                    className="btn-icon"
                    style={{ fontSize: '0.8rem', padding: '2px 5px', flexShrink: 0 }}
                    title="Ver detalhes do NPC"
                    onClick={() => onGoToNPC(npc.id)}
                  >➜</button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="detail-section">
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: '8px' }}>
            <div className="detail-section-title" style={{ margin: 0, flex: 1 }}>Pontos de Interesse</div>
            <button className="btn btn-ghost btn-sm" style={{ fontSize: '0.75rem' }} onClick={onAddPOI}>
              + POI
            </button>
          </div>
          {(!location.pointsOfInterest || location.pointsOfInterest.length === 0) && (
            <p style={{ color: 'var(--text-faint)', fontSize: '0.85rem', fontStyle: 'italic' }}>
              Nenhum ponto de interesse.
            </p>
          )}
          {location.pointsOfInterest?.map(poi => (
            <div key={poi.id} style={{
              padding: '10px', marginBottom: '6px', borderRadius: 'var(--radius)',
              background: 'var(--bg-dark)', border: '1px solid var(--border)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span style={{ fontFamily: 'var(--font-head)', fontSize: '0.88rem', color: 'var(--text-gold)' }}>
                  {poi.name}
                </span>
                <button
                  className="btn-icon"
                  style={{ fontSize: '0.75rem', padding: '2px 5px' }}
                  onClick={() => onDeletePOI(poi.id)}
                >✕</button>
              </div>
              <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {poi.description}
              </p>
            </div>
          ))}
        </div>

        {location.notes && (
          <div className="detail-section">
            <div className="detail-section-title">Notas do Mestre</div>
            <p style={{ fontSize: '0.88rem', lineHeight: 1.6, color: 'var(--text-muted)', whiteSpace: 'pre-wrap' }}>
              {location.notes}
            </p>
          </div>
        )}

        <LoreLinksSection entries={loreEntries} onGoToLoreEntry={onGoToLoreEntry} />
        <NotesLinksSection notes={notes} onGoToNote={onGoToNote} />
      </div>
    </div>
  );
}

// ── Edit location modal ───────────────────────────────────────────────────────
function EditLocationModal({ location, regions, worldLocations, worldMapSrc, onSave, onClose }) {
  const isNew = !location?.id;

  // Spread defaults first so existing/pre-filled values override them
  const [form, setForm] = useState({
    name: '', type: 'cidade', regionId: '', cityId: '',
    description: '', status: '', notes: '',
    npcIds: [], pointsOfInterest: [],
    mapX: null, mapY: null,
    regionMapX: null, regionMapY: null,
    cityMapX: null, cityMapY: null,
    mapImage: '',
    ...(location || {}),
  });

  const isCityType = form.type === 'cidade' || form.type === 'vila';

  const set    = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const setMap = (patch) => setForm(f => ({ ...f, ...patch }));

  const handleCityMapUpload = fileInputHandler('map', (ref) => set('mapImage', ref));

  const cityOptions = worldLocations.filter(l =>
    (l.type === 'cidade' || l.type === 'vila') &&
    l.regionId === form.regionId &&
    l.id !== form.id
  );

  const selectedRegion = regions.find(r => r.id === form.regionId);
  const regionMapSrc   = selectedRegion?.mapImage || '';

  const selectedCity = worldLocations.find(l => l.id === form.cityId);
  const cityMapSrc    = !isCityType ? (selectedCity?.mapImage || '') : '';

  return (
    <Modal title={isNew ? 'Novo Local' : `Editar: ${location.name}`} onClose={onClose} size="lg">
      <ModalBody>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Nome *</label>
            <input className="form-input" value={form.name} onChange={e => set('name', e.target.value)} autoFocus />
          </div>
          <div className="form-group">
            <label className="form-label">Tipo</label>
            <select
              className="form-select"
              value={form.type}
              onChange={e => { set('type', e.target.value); if (e.target.value === 'cidade' || e.target.value === 'vila') set('cityId', ''); }}
            >
              {LOCATION_TYPES.map(t => <option key={t} value={t}>{TYPE_ICONS[t]} {TYPE_LABELS[t] || t}</option>)}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Região</label>
            <select
              className="form-select"
              value={form.regionId}
              onChange={e => { set('regionId', e.target.value); set('cityId', ''); }}
            >
              <option value="">— Sem região —</option>
              {regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          {form.type !== 'cidade' && form.type !== 'vila' && (
            <div className="form-group">
              <label className="form-label">Cidade / Vila</label>
              <select
                className="form-select"
                value={form.cityId || ''}
                onChange={e => set('cityId', e.target.value)}
              >
                <option value="">— Nenhuma —</option>
                {cityOptions.map(l => (
                  <option key={l.id} value={l.id}>{TYPE_ICONS[l.type]} {l.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {isCityType && (
          <div className="form-group">
            <label className="form-label">Mapa Próprio (Cidade/Vila)</label>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              {form.mapImage ? (
                <>
                  <span style={{ fontSize: '0.82rem', color: 'var(--forest-lt)' }}>✓ Mapa carregado</span>
                  <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                    🔄 Trocar
                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleCityMapUpload} />
                  </label>
                  <button className="btn btn-danger btn-sm" onClick={() => set('mapImage', '')}>✕</button>
                </>
              ) : (
                <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                  📁 Carregar mapa da cidade/vila
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleCityMapUpload} />
                </label>
              )}
            </div>
          </div>
        )}

        <div className="form-group">
          <label className="form-label">Posição no Mapa</label>
          <MapPicker
            worldMapSrc={worldMapSrc}
            regionMapSrc={regionMapSrc}
            cityMapSrc={cityMapSrc}
            mapX={form.mapX}
            mapY={form.mapY}
            regionMapX={form.regionMapX}
            regionMapY={form.regionMapY}
            cityMapX={form.cityMapX}
            cityMapY={form.cityMapY}
            onChange={setMap}
            height={240}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Descrição</label>
          <textarea className="form-textarea" rows={3} value={form.description} onChange={e => set('description', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Status Atual (Plot)</label>
          <input className="form-input" value={form.status} onChange={e => set('status', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Notas do Mestre</label>
          <textarea className="form-textarea" rows={3} value={form.notes} onChange={e => set('notes', e.target.value)} />
        </div>
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => onSave(form)}>
          {isNew ? 'Criar Local' : 'Salvar'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

function AddPOIModal({ onSave, onClose }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  return (
    <Modal title="Novo Ponto de Interesse" onClose={onClose} size="sm">
      <ModalBody>
        <div className="form-group">
          <label className="form-label">Nome *</label>
          <input className="form-input" value={name} onChange={e => setName(e.target.value)} autoFocus />
        </div>
        <div className="form-group">
          <label className="form-label">Descrição</label>
          <textarea className="form-textarea" rows={3} value={desc} onChange={e => setDesc(e.target.value)} />
        </div>
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => { if (name.trim()) onSave({ name, description: desc }); }}>
          Adicionar
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ── Edit region modal ─────────────────────────────────────────────────────────
function EditRegionModal({ region, onSave, onClose }) {
  const isNew = !region?.id;
  const [form, setForm] = useState({
    name: '', description: '', color: '#4a6a9a', mapImage: '',
    ...(region || {}),
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleImageUpload = fileInputHandler('map', (ref) => set('mapImage', ref));

  return (
    <Modal title={isNew ? 'Nova Região' : `Editar: ${region.name}`} onClose={onClose} size="sm">
      <ModalBody>
        <div className="form-group">
          <label className="form-label">Nome *</label>
          <input className="form-input" value={form.name} onChange={e => set('name', e.target.value)} autoFocus />
        </div>
        <div className="form-group">
          <label className="form-label">Cor</label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input type="color" value={form.color} onChange={e => set('color', e.target.value)} style={{ width: 40, height: 32, border: 'none', background: 'none', cursor: 'pointer' }} />
            <input className="form-input" value={form.color} onChange={e => set('color', e.target.value)} style={{ flex: 1 }} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Descrição</label>
          <textarea className="form-textarea" rows={3} value={form.description} onChange={e => set('description', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Mapa Regional</label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {form.mapImage ? (
              <>
                <span style={{ fontSize: '0.82rem', color: 'var(--forest-lt)' }}>✓ Mapa carregado</span>
                <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                  🔄 Trocar
                  <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
                </label>
                <button className="btn btn-danger btn-sm" onClick={() => set('mapImage', '')}>✕</button>
              </>
            ) : (
              <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
                📁 Carregar mapa regional
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageUpload} />
              </label>
            )}
          </div>
        </div>
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => onSave(form)}>
          {isNew ? 'Criar Região' : 'Salvar'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ── Main view ─────────────────────────────────────────────────────────────────
export function LocationsView() {
  const {
    activeWorldId, locations, regions, npcs, worlds, loreEntries, notes,
    addLocation, updateLocation, deleteLocation,
    addRegion, updateRegion,
    addPOI, deletePOI,
    goToNPC, goToLoreEntry, goToNote,
    pendingLocationId, clearPendingLocationId,
  } = useStore();

  const worldLocations = locations.filter(l => l.worldId === activeWorldId);
  const worldRegions   = regions.filter(r => r.worldId === activeWorldId);
  const worldNPCs      = npcs.filter(n => n.worldId === activeWorldId);
  const world          = worlds.find(w => w.id === activeWorldId);
  const worldLoreEntries = loreEntries.filter(e => e.worldId === activeWorldId);
  const worldNotes     = notes.filter(n => n.worldId === activeWorldId);

  const [showMap, setShowMap] = useState(false); // narrow screens: map instead of list
  const [selectedId,      setSelectedId]      = useState(null);

  // Arriving from another view (e.g. "ver local" on a note linked to it).
  useEffect(() => {
    if (!pendingLocationId) return;
    setSelectedId(pendingLocationId);
    clearPendingLocationId();
  }, [pendingLocationId, clearPendingLocationId]);
  const [editingLocation, setEditingLocation] = useState(null);
  const [editingRegion,   setEditingRegion]   = useState(null);
  const [showAddPOI,      setShowAddPOI]      = useState(false);
  const [defaultRegion,   setDefaultRegion]   = useState('');
  const [defaultCity,     setDefaultCity]     = useState('');
  // 'world' | `region:{id}` | `city:{id}` — controls which map is shown on the right panel
  const [mapPanelMode,    setMapPanelMode]    = useState('world');

  const selected       = worldLocations.find(l => l.id === selectedId);
  const selectedRegion = worldRegions.find(r => r.id === selected?.regionId);
  const selectedNPCs   = worldNPCs.filter(n => n.locationId === selected?.id);

  const regionsWithMaps = worldRegions.filter(r => r.mapImage);
  const citiesWithMaps  = worldLocations.filter(l => (l.type === 'cidade' || l.type === 'vila') && l.mapImage);

  const subLocsForCity = (cityId) =>
    worldLocations.filter(l =>
      l.cityId === cityId &&
      l.type !== 'cidade' && l.type !== 'vila'
    );

  const orphanLocsForRegion = (regionId) =>
    worldLocations.filter(l =>
      l.regionId === regionId &&
      l.type !== 'cidade' && l.type !== 'vila' &&
      !worldLocations.find(c => c.id === l.cityId && c.regionId === regionId)
    );

  const noRegionLocations = worldLocations.filter(l =>
    !l.regionId || !worldRegions.find(r => r.id === l.regionId)
  );

  // World map pins (mapX/mapY)
  const locationPins = worldLocations
    .filter(l => l.mapX != null && l.mapY != null)
    .map(l => ({
      id: l.id, mapX: l.mapX, mapY: l.mapY,
      type: l.type, name: l.name,
      icon: TYPE_ICONS[l.type] || '📍',
      pinType: 'location',
    }));

  // Regional map pins for the selected region (regionMapX/regionMapY)
  const activeRegionId = mapPanelMode.startsWith('region:') ? mapPanelMode.slice(7) : null;
  const activeMapRegion = activeRegionId
    ? worldRegions.find(r => r.id === activeRegionId)
    : null;

  const regionalPins = activeMapRegion
    ? worldLocations
        .filter(l => l.regionId === activeRegionId && l.regionMapX != null && l.regionMapY != null)
        .map(l => ({
          id: l.id, mapX: l.regionMapX, mapY: l.regionMapY,
          type: l.type, name: l.name,
          icon: TYPE_ICONS[l.type] || '📍',
          pinType: 'location',
        }))
    : [];

  // City map pins for the selected city (cityMapX/cityMapY)
  const activeCityId = mapPanelMode.startsWith('city:') ? mapPanelMode.slice(5) : null;
  const activeMapCity = activeCityId
    ? worldLocations.find(l => l.id === activeCityId)
    : null;

  const cityPins = activeMapCity
    ? worldLocations
        .filter(l => l.cityId === activeCityId && l.cityMapX != null && l.cityMapY != null)
        .map(l => ({
          id: l.id, mapX: l.cityMapX, mapY: l.cityMapY,
          type: l.type, name: l.name,
          icon: TYPE_ICONS[l.type] || '📍',
          pinType: 'location',
        }))
    : [];

  const activePins = mapPanelMode === 'world' ? locationPins
    : activeMapCity ? cityPins
    : regionalPins;

  const activeMapSrc = mapPanelMode === 'world' ? (world?.mapImage || '')
    : activeMapCity ? (activeMapCity.mapImage || '')
    : (activeMapRegion?.mapImage || '');

  const handleSaveLocation = (form) => {
    if (form.id) { updateLocation(form.id, form); }
    else { addLocation({ ...form, worldId: activeWorldId }); }
    setEditingLocation(null);
  };

  const handleSaveRegion = (form) => {
    if (form.id) { updateRegion(form.id, form); }
    else { addRegion({ ...form, worldId: activeWorldId }); }
    setEditingRegion(null);
  };

  const handleDelete = (id) => {
    if (!confirm('Remover este local?')) return;
    deleteLocation(id);
    setSelectedId(null);
  };

  const handleAddPOI = (poiData) => {
    if (!selectedId) return;
    addPOI(selectedId, poiData);
    setShowAddPOI(false);
  };

  const handleDeletePOI = (poiId) => {
    if (!selectedId || !confirm('Remover este ponto de interesse?')) return;
    deletePOI(selectedId, poiId);
  };

  const handleAddLocation = (regionId, cityId) => {
    setDefaultRegion(regionId || '');
    setDefaultCity(cityId || '');
    setEditingLocation({ regionId: regionId || '', cityId: cityId || '' });
  };

  const jumpToCityMap = (cityId) => { setMapPanelMode(`city:${cityId}`); setSelectedId(null); };

  // Map selector control — rendered as the last control, below the zoom/reset buttons
  const mapPanelControls = (regionsWithMaps.length > 0 || citiesWithMaps.length > 0) ? (
    <select
      className="map-ctrl-select"
      value={mapPanelMode}
      onChange={e => { setMapPanelMode(e.target.value); setSelectedId(null); }}
      title="Alternar mapa"
    >
      <option value="world">🌍 {world?.name || 'Mundo'}</option>
      {regionsWithMaps.length > 0 && (
        <optgroup label="Regiões">
          {regionsWithMaps.map(r => (
            <option key={r.id} value={`region:${r.id}`}>🗺️ {r.name}</option>
          ))}
        </optgroup>
      )}
      {citiesWithMaps.length > 0 && (
        <optgroup label="Cidades / Vilas">
          {citiesWithMaps.map(c => (
            <option key={c.id} value={`city:${c.id}`}>{TYPE_ICONS[c.type]} {c.name}</option>
          ))}
        </optgroup>
      )}
    </select>
  ) : null;

  return (
    <PanelLayout detailOpen={!!selected || showMap} onBack={() => { setSelectedId(null); setShowMap(false); }}>
      {/* ── Left: accordion list ── */}
      <div className="panel-list" style={{ width: '300px' }}>
        <div className="section-header">
          <span className="section-title">Locais</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="btn btn-ghost btn-sm narrow-only" onClick={() => setShowMap(true)}>🗺️ Mapa</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditingRegion({})}>+ Região</button>
            <button className="btn btn-primary btn-sm" onClick={() => handleAddLocation('', '')}>+ Local</button>
          </div>
        </div>

        <div className="panel-list-body" style={{ padding: '10px' }}>
          {worldRegions.map(region => {
            const cities = worldLocations.filter(l =>
              l.regionId === region.id && (l.type === 'cidade' || l.type === 'vila')
            );
            return (
              <RegionAccordion
                key={region.id}
                region={region}
                cities={cities}
                orphanLocs={orphanLocsForRegion(region.id)}
                subLocsForCity={subLocsForCity}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onAddLocation={handleAddLocation}
                onEditRegion={() => setEditingRegion(region)}
                onViewCityMap={jumpToCityMap}
              />
            );
          })}

          {noRegionLocations.length > 0 && (
            <RegionAccordion
              region={{ id: '__none', name: 'Sem Região', color: 'var(--text-faint)' }}
              cities={noRegionLocations.filter(l => l.type === 'cidade' || l.type === 'vila')}
              orphanLocs={noRegionLocations.filter(l => l.type !== 'cidade' && l.type !== 'vila' && !noRegionLocations.find(c => c.id === l.cityId))}
              subLocsForCity={subLocsForCity}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onAddLocation={() => handleAddLocation('', '')}
              onViewCityMap={jumpToCityMap}
            />
          )}

          {worldRegions.length === 0 && worldLocations.length === 0 && (
            <div className="panel-empty" style={{ marginTop: '40px' }}>
              <span className="empty-icon">🏰</span>
              <span>Nenhum local cadastrado</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Right: map + floating detail panel ── */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        {/* Region label when viewing regional map */}
        {activeMapRegion && (
          <div style={{
            position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
            background: 'var(--bg-panel)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius)', padding: '4px 12px', zIndex: 5,
            fontFamily: 'var(--font-head)', fontSize: '0.8rem', color: 'var(--text-muted)',
            pointerEvents: 'none', display: 'flex', alignItems: 'center', gap: '6px',
          }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: activeMapRegion.color, display: 'inline-block' }} />
            {activeMapRegion.name}
          </div>
        )}

        {/* City label when viewing a city/village's own map */}
        {activeMapCity && (
          <div style={{
            position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
            background: 'var(--bg-panel)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius)', padding: '4px 12px', zIndex: 5,
            fontFamily: 'var(--font-head)', fontSize: '0.8rem', color: 'var(--text-muted)',
            pointerEvents: 'none', display: 'flex', alignItems: 'center', gap: '6px',
          }}>
            <span>{TYPE_ICONS[activeMapCity.type]}</span>
            {activeMapCity.name}
          </div>
        )}

        <MapCanvas
          mapSrc={activeMapSrc}
          pins={activePins}
          selectedId={selectedId}
          onPinSelect={id => setSelectedId(id)}
          addingPin={false}
          onMapClick={null}
          onImageUpload={undefined}
          trailingControls={mapPanelControls}
        />

        {selected && (
          <LocationDetail
            location={selected}
            region={selectedRegion}
            npcs={selectedNPCs}
            loreEntries={worldLoreEntries.filter(e => e.locationIds?.includes(selected.id))}
            notes={worldNotes.filter(n => n.linkedLocationIds?.includes(selected.id))}
            onEdit={() => setEditingLocation(selected)}
            onDelete={() => handleDelete(selected.id)}
            onAddPOI={() => setShowAddPOI(true)}
            onDeletePOI={handleDeletePOI}
            onGoToNPC={goToNPC}
            onGoToLoreEntry={goToLoreEntry}
            onGoToNote={goToNote}
            onClose={() => setSelectedId(null)}
          />
        )}
      </div>

      {/* ── Modals ── */}
      {editingLocation !== null && (
        <EditLocationModal
          location={editingLocation?.id
            ? editingLocation
            : { regionId: defaultRegion, cityId: defaultCity }}
          regions={worldRegions}
          worldLocations={worldLocations}
          worldMapSrc={world?.mapImage || ''}
          onSave={handleSaveLocation}
          onClose={() => { setEditingLocation(null); setDefaultRegion(''); setDefaultCity(''); }}
        />
      )}

      {editingRegion !== null && (
        <EditRegionModal
          region={editingRegion?.id ? editingRegion : null}
          onSave={handleSaveRegion}
          onClose={() => setEditingRegion(null)}
        />
      )}

      {showAddPOI && (
        <AddPOIModal onSave={handleAddPOI} onClose={() => setShowAddPOI(false)} />
      )}
    </PanelLayout>
  );
}
