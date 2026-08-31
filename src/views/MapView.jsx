import { useState } from 'react';
import { useStore } from '../store';
import { MapCanvas } from '../components/MapCanvas';
import { MapPicker } from '../components/MapPicker';
import { Modal, ModalBody, ModalFoot } from '../components/Modal';

const LOCATION_TYPES = [
  'cidade', 'vila', 'floresta', 'montanha', 'dungeon', 'fenomeno',
  'fortaleza', 'ilha', 'rota', 'instituicao', 'outro',
  'taverna', 'loja', 'casa', 'acampamento', 'caverna', 'base', 'dormitorio', 'banheiro',
];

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

// ── Side panel: selected location ───────────────────────────────────────────
function LocationSidePanel({ location, regions, npcs, loreEntries, onClose, onEdit, onGoToNPC, onGoToLoreEntry }) {
  if (!location) return null;
  const region       = regions.find(r => r.id === location.regionId);
  const locationNpcs = npcs.filter(n => n.locationId === location.id);
  const locationLore = loreEntries.filter(e => e.locationIds?.includes(location.id));

  return (
    <div className="map-side-panel open">
      <div className="section-header">
        <span className="section-title">{location.name}</span>
        <button className="btn-icon" onClick={onClose}>✕</button>
      </div>
      <div style={{ padding: '16px', flex: 1, overflowY: 'auto' }}>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
          <span className="badge">{TYPE_ICONS[location.type]} {TYPE_LABELS[location.type] || location.type}</span>
          {region && <span className="badge" style={{ color: region.color }}>{region.name}</span>}
        </div>

        {location.status && (
          <div style={{
            background: 'rgba(201,168,76,0.08)', border: '1px solid var(--gold-dim)',
            borderRadius: 'var(--radius)', padding: '8px 10px',
            fontSize: '0.88rem', color: 'var(--gold)', marginBottom: '12px',
          }}>
            ⚠️ {location.status}
          </div>
        )}

        {location.description && (
          <div className="detail-section">
            <div className="detail-section-title">Descrição</div>
            <p style={{ fontSize: '0.92rem', lineHeight: 1.7, color: 'var(--text)' }}>
              {location.description}
            </p>
          </div>
        )}

        {location.pointsOfInterest?.length > 0 && (
          <div className="detail-section">
            <div className="detail-section-title">Pontos de Interesse</div>
            {location.pointsOfInterest.map(poi => (
              <div key={poi.id} style={{ marginBottom: '10px' }}>
                <div style={{ fontFamily: 'var(--font-head)', fontSize: '0.88rem', color: 'var(--text-gold)', marginBottom: '3px' }}>
                  {poi.name}
                </div>
                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {poi.description}
                </div>
              </div>
            ))}
          </div>
        )}

        {locationNpcs.length > 0 && (
          <div className="detail-section">
            <div className="detail-section-title">NPCs Presentes</div>
            {locationNpcs.map(npc => (
              <div key={npc.id} style={{
                display: 'flex', alignItems: 'center', gap: '8px',
                padding: '6px 8px', borderRadius: 'var(--radius)',
                background: 'var(--bg-dark)', marginBottom: '4px',
              }}>
                <div className="portrait" style={{ width: 28, height: 28, fontSize: '0.9rem', flexShrink: 0 }}>
                  {npc.portrait ? <img src={npc.portrait} style={{ width: '100%', height: '100%', borderRadius: 'var(--radius)', objectFit: 'cover' }} />
                    : npc.isVillain ? '💀' : '👤'}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '0.88rem', fontFamily: 'var(--font-head)' }}>{npc.name}</div>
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
        )}

        {location.notes && (
          <div className="detail-section">
            <div className="detail-section-title">Notas</div>
            <p style={{ fontSize: '0.88rem', lineHeight: 1.6, color: 'var(--text-muted)', whiteSpace: 'pre-wrap' }}>
              {location.notes}
            </p>
          </div>
        )}

        <LoreLinksSection entries={locationLore} onGoToLoreEntry={onGoToLoreEntry} />

        <button className="btn btn-ghost btn-sm" onClick={onEdit} style={{ marginTop: '8px' }}>
          ✏️ Editar Local
        </button>
      </div>
    </div>
  );
}

// ── Side panel: selected encounter ──────────────────────────────────────────
function EncounterSidePanel({ encounter, location, region, onClose, onGoToEncounters }) {
  if (!encounter) return null;

  const COMB_ICONS = { player: '⚔️', ally: '🛡️', enemy: '💀', neutral: '🔘' };

  return (
    <div className="map-side-panel open">
      <div className="section-header">
        <span className="section-title">{encounter.name}</span>
        <button className="btn-icon" onClick={onClose}>✕</button>
      </div>
      <div style={{ padding: '16px', flex: 1, overflowY: 'auto' }}>
        <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
          <span className={`status-badge status-${encounter.status}`}>{encounter.status}</span>
          {location && <span className="badge">📍 {location.name}</span>}
          {region  && <span className="badge" style={{ color: region.color }}>{region.name}</span>}
        </div>

        {encounter.status === 'active' && (
          <div style={{
            marginBottom: '12px', padding: '8px 10px',
            background: 'rgba(154,42,42,0.15)', border: '1px solid var(--crimson)',
            borderRadius: 'var(--radius)', fontSize: '0.88rem', color: 'var(--crimson-lt)',
          }}>
            ⚔️ Em combate — Rodada {encounter.round}
          </div>
        )}

        <div className="detail-section">
          <div className="detail-section-title">Combatentes</div>
          {(!encounter.combatants || encounter.combatants.length === 0) && (
            <p style={{ color: 'var(--text-faint)', fontSize: '0.85rem', fontStyle: 'italic' }}>
              Nenhum combatente adicionado.
            </p>
          )}
          {encounter.combatants?.slice(0, 6).map(c => (
            <div key={c.id} style={{
              display: 'flex', gap: '8px', alignItems: 'center',
              padding: '4px 8px', marginBottom: '3px',
              borderRadius: 'var(--radius)', background: 'var(--bg-dark)',
            }}>
              <span style={{ fontSize: '0.8rem' }}>{COMB_ICONS[c.type] || '🔘'}</span>
              <span style={{ flex: 1, fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {c.name}
              </span>
              {c.hp && (
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {c.hp.current}/{c.hp.max}
                </span>
              )}
              {c.defeated && <span style={{ fontSize: '0.7rem', color: 'var(--text-faint)' }}>✕</span>}
            </div>
          ))}
          {(encounter.combatants?.length || 0) > 6 && (
            <div style={{ fontSize: '0.78rem', color: 'var(--text-faint)', padding: '4px 8px' }}>
              +{encounter.combatants.length - 6} combatentes...
            </div>
          )}
        </div>

        {encounter.notes && (
          <div className="detail-section">
            <div className="detail-section-title">Notas</div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', whiteSpace: 'pre-wrap' }}>
              {encounter.notes}
            </p>
          </div>
        )}

        <button className="btn btn-primary btn-sm" onClick={onGoToEncounters} style={{ marginTop: '8px' }}>
          ⚔️ Ir para Encontros
        </button>
      </div>
    </div>
  );
}

// ── Edit / create location modal ─────────────────────────────────────────────
// Receives the full editingLocation object (may have no id for new locations).
// This lets mapX/mapY from a map click be pre-filled in the form.
function EditLocationModal({ location, regions, worldLocations, worldMapSrc, onSave, onClose }) {
  const isNew = !location?.id;

  // Spread defaults first, then location fields, so existing/pre-filled values win
  const [form, setForm] = useState({
    name: '', type: 'cidade', regionId: '', cityId: '',
    description: '', status: '', notes: '', npcIds: [], pointsOfInterest: [],
    mapX: null, mapY: null, regionMapX: null, regionMapY: null,
    cityMapX: null, cityMapY: null, mapImage: '',
    ...(location || {}),
  });

  const set    = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const setMap = (patch) => setForm(f => ({ ...f, ...patch }));

  const isCityType = form.type === 'cidade' || form.type === 'vila';

  const cityOptions = (worldLocations || []).filter(l =>
    (l.type === 'cidade' || l.type === 'vila') &&
    l.regionId === form.regionId &&
    l.id !== form.id
  );

  const selectedRegion = regions.find(r => r.id === form.regionId);
  const regionMapSrc   = selectedRegion?.mapImage || '';

  const selectedCity = (worldLocations || []).find(l => l.id === form.cityId);
  const cityMapSrc    = !isCityType ? (selectedCity?.mapImage || '') : '';

  return (
    <Modal title={isNew ? 'Novo Local' : `Editar: ${location.name}`} onClose={onClose} size="xl">
      <ModalBody>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Nome *</label>
            <input
              className="form-input"
              value={form.name}
              onChange={e => set('name', e.target.value)}
              autoFocus
            />
          </div>
          <div className="form-group">
            <label className="form-label">Tipo</label>
            <select
              className="form-select"
              value={form.type}
              onChange={e => {
                set('type', e.target.value);
                if (e.target.value === 'cidade' || e.target.value === 'vila') set('cityId', '');
              }}
            >
              {LOCATION_TYPES.map(t => (
                <option key={t} value={t}>{TYPE_ICONS[t]} {TYPE_LABELS[t] || t}</option>
              ))}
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
            height={280}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Descrição</label>
          <textarea
            className="form-textarea"
            value={form.description}
            onChange={e => set('description', e.target.value)}
            rows={4}
          />
        </div>
        <div className="form-group">
          <label className="form-label">Status Atual (Plot)</label>
          <input
            className="form-input"
            value={form.status}
            onChange={e => set('status', e.target.value)}
            placeholder="Ex: Cidade sob ameaça do culto..."
          />
        </div>
        <div className="form-group">
          <label className="form-label">Notas do Mestre</label>
          <textarea
            className="form-textarea"
            value={form.notes}
            onChange={e => set('notes', e.target.value)}
            rows={3}
          />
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

// ── Main view ────────────────────────────────────────────────────────────────
export function MapView() {
  const {
    activeWorldId, locations, regions, npcs, encounters, loreEntries,
    addLocation, updateLocation,
    worlds, updateWorld, updateRegion, setActiveTab, goToNPC, goToLoreEntry,
  } = useStore();

  const worldLocations  = locations.filter(l => l.worldId === activeWorldId);
  const worldRegions    = regions.filter(r => r.worldId === activeWorldId);
  const worldEncounters = encounters.filter(e => e.worldId === activeWorldId);
  const worldNPCs       = npcs.filter(n => n.worldId === activeWorldId);
  const worldLoreEntries = loreEntries.filter(e => e.worldId === activeWorldId);
  const world           = worlds.find(w => w.id === activeWorldId);

  // mapMode: 'world' | `region:{id}` | `city:{id}` — controls which map is displayed
  const [mapMode,       setMapMode]       = useState('world');
  const [selectedPinId, setSelectedPinId] = useState(null);
  const [editingLocation, setEditingLocation] = useState(null);
  const [addingMarker,  setAddingMarker]  = useState(false);
  const [showLocations, setShowLocations] = useState(true);
  const [showEncounters, setShowEncounters] = useState(true);

  // Regions and cities/vilas that have their own map image
  const regionsWithMaps = worldRegions.filter(r => r.mapImage);
  const citiesWithMaps  = worldLocations.filter(l => (l.type === 'cidade' || l.type === 'vila') && l.mapImage);

  const activeRegionId = mapMode.startsWith('region:') ? mapMode.slice(7) : null;
  const activeRegion   = activeRegionId ? worldRegions.find(r => r.id === activeRegionId) : null;

  const activeCityId = mapMode.startsWith('city:') ? mapMode.slice(5) : null;
  const activeCity    = activeCityId ? worldLocations.find(l => l.id === activeCityId) : null;

  // Active map source
  const mapSrc = mapMode === 'world' ? (world?.mapImage || '')
    : activeCity ? (activeCity.mapImage || '')
    : (activeRegion?.mapImage || '');

  // Determine which entity is selected from the prefixed pin id
  const isLocationSel  = selectedPinId?.startsWith('loc-');
  const isEncounterSel = selectedPinId?.startsWith('enc-');
  const selLocationId  = isLocationSel  ? selectedPinId.slice(4) : null;
  const selEncounterId = isEncounterSel ? selectedPinId.slice(4) : null;

  const selectedLocation  = worldLocations.find(l  => l.id === selLocationId);
  const selectedEncounter = worldEncounters.find(e => e.id === selEncounterId);
  const encLocation       = selectedEncounter
    ? worldLocations.find(l => l.id === selectedEncounter.locationId)
    : null;
  const encRegion = encLocation
    ? worldRegions.find(r => r.id === encLocation.regionId)
    : null;

  // Build location pins based on current map mode
  const locationPins = showLocations
    ? (mapMode === 'world'
        ? worldLocations
            .filter(l => l.mapX != null && l.mapY != null)
            .map(l => ({
              id:      `loc-${l.id}`,
              mapX:    l.mapX,
              mapY:    l.mapY,
              type:    l.type,
              name:    l.name,
              icon:    TYPE_ICONS[l.type] || '📍',
              pinType: 'location',
            }))
        : activeCity
        ? worldLocations
            .filter(l => l.cityId === activeCityId && l.cityMapX != null && l.cityMapY != null)
            .map(l => ({
              id:      `loc-${l.id}`,
              mapX:    l.cityMapX,
              mapY:    l.cityMapY,
              type:    l.type,
              name:    l.name,
              icon:    TYPE_ICONS[l.type] || '📍',
              pinType: 'location',
            }))
        : worldLocations
            .filter(l => l.regionId === activeRegionId && l.regionMapX != null && l.regionMapY != null)
            .map(l => ({
              id:      `loc-${l.id}`,
              mapX:    l.regionMapX,
              mapY:    l.regionMapY,
              type:    l.type,
              name:    l.name,
              icon:    TYPE_ICONS[l.type] || '📍',
              pinType: 'location',
            }))
      )
    : [];

  // Build encounter pins — encounters with own mapX/mapY shown first,
  // then encounters inheriting from their location (with stack offset)
  const encounterPins = (() => {
    if (!showEncounters) return [];

    if (mapMode === 'world') {
      const result = [];
      const byLoc  = {};

      worldEncounters.forEach(e => {
        // Encounter has its own world-map position
        if (e.mapX != null && e.mapY != null) {
          result.push({
            id:      `enc-${e.id}`,
            mapX:    e.mapX,
            mapY:    e.mapY,
            type:    'encounter',
            name:    e.name,
            icon:    '⚔️',
            pinType: 'encounter',
          });
          return;
        }
        // Fall back to location coords
        const loc = worldLocations.find(l => l.id === e.locationId);
        if (!loc || loc.mapX == null) return;
        if (!byLoc[e.locationId]) byLoc[e.locationId] = [];
        byLoc[e.locationId].push({ enc: e, loc });
      });

      Object.values(byLoc).forEach(group =>
        group.forEach(({ enc, loc }, i) => result.push({
          id:      `enc-${enc.id}`,
          mapX:    loc.mapX + i * 1.8,
          mapY:    loc.mapY - i * 1.8,
          type:    'encounter',
          name:    enc.name,
          icon:    '⚔️',
          pinType: 'encounter',
        }))
      );
      return result;
    } else if (activeCity) {
      // City mode: show encounters whose location belongs to this city
      // and has cityMapX/Y set
      const byLoc = {};
      worldEncounters.forEach(e => {
        const loc = worldLocations.find(l => l.id === e.locationId);
        if (!loc || loc.cityId !== activeCityId || loc.cityMapX == null) return;
        if (!byLoc[e.locationId]) byLoc[e.locationId] = [];
        byLoc[e.locationId].push({ enc: e, loc });
      });
      return Object.values(byLoc).flatMap(group =>
        group.map(({ enc, loc }, i) => ({
          id:      `enc-${enc.id}`,
          mapX:    loc.cityMapX + i * 1.8,
          mapY:    loc.cityMapY - i * 1.8,
          type:    'encounter',
          name:    enc.name,
          icon:    '⚔️',
          pinType: 'encounter',
        }))
      );
    } else {
      // Regional mode: show encounters whose location is in this region
      // and has regionMapX/Y set
      const byLoc = {};
      worldEncounters.forEach(e => {
        const loc = worldLocations.find(l => l.id === e.locationId);
        if (!loc || loc.regionId !== activeRegionId || loc.regionMapX == null) return;
        if (!byLoc[e.locationId]) byLoc[e.locationId] = [];
        byLoc[e.locationId].push({ enc: e, loc });
      });
      return Object.values(byLoc).flatMap(group =>
        group.map(({ enc, loc }, i) => ({
          id:      `enc-${enc.id}`,
          mapX:    loc.regionMapX + i * 1.8,
          mapY:    loc.regionMapY - i * 1.8,
          type:    'encounter',
          name:    enc.name,
          icon:    '⚔️',
          pinType: 'encounter',
        }))
      );
    }
  })();

  const allPins = [...locationPins, ...encounterPins];

  const handlePinSelect = (id) => {
    setSelectedPinId(id);
    setEditingLocation(null);
  };

  // When clicking on the map, set the appropriate coordinate fields
  // based on whether we're in world or regional mode
  const handleMapClick = (x, y) => {
    setAddingMarker(false);
    if (mapMode === 'world') {
      setEditingLocation({
        mapX: x, mapY: y, worldId: activeWorldId,
        regionMapX: null, regionMapY: null, cityMapX: null, cityMapY: null,
        name: '', type: 'cidade', regionId: '', cityId: '',
        description: '', status: '', notes: '', npcIds: [], pointsOfInterest: [],
      });
    } else if (activeCity) {
      // Pre-fill the active city (and its region) and set cityMapX/Y
      setEditingLocation({
        cityMapX: x, cityMapY: y, worldId: activeWorldId,
        mapX: null, mapY: null, regionMapX: null, regionMapY: null,
        regionId: activeCity.regionId || '', cityId: activeCityId,
        name: '', type: 'outro',
        description: '', status: '', notes: '', npcIds: [], pointsOfInterest: [],
      });
    } else {
      // Pre-fill the active region and set regionMapX/Y
      setEditingLocation({
        regionMapX: x, regionMapY: y, worldId: activeWorldId,
        mapX: null, mapY: null, cityMapX: null, cityMapY: null,
        regionId: activeRegionId,
        name: '', type: 'cidade', cityId: '',
        description: '', status: '', notes: '', npcIds: [], pointsOfInterest: [],
      });
    }
  };

  const handleSaveLocation = (form) => {
    if (!form.name.trim()) return;
    if (form.id) { updateLocation(form.id, form); }
    else { addLocation({ ...form, worldId: activeWorldId }); }
    setEditingLocation(null);
  };

  const handleImageUpload = (file) => {
    const reader = new FileReader();
    reader.onload = ev => {
      if (mapMode === 'world') {
        updateWorld(activeWorldId, { mapImage: ev.target.result });
      } else if (activeCity) {
        updateLocation(activeCityId, { mapImage: ev.target.result });
      } else {
        updateRegion(activeRegionId, { mapImage: ev.target.result });
      }
    };
    reader.readAsDataURL(file);
  };

  // Controls injected into the MapCanvas overlay
  const extraControls = mapSrc ? (
    <>
      <button
        className={`map-ctrl-btn ${addingMarker ? 'active' : ''}`}
        onClick={() => setAddingMarker(m => !m)}
        title="Adicionar local"
      >📍</button>
      <button
        className={`map-ctrl-btn ${showLocations ? 'active' : ''}`}
        onClick={() => setShowLocations(v => !v)}
        title={showLocations ? 'Ocultar locais' : 'Mostrar locais'}
      >🏰</button>
      <button
        className={`map-ctrl-btn ${showEncounters ? 'active' : ''}`}
        onClick={() => setShowEncounters(v => !v)}
        title={showEncounters ? 'Ocultar encontros' : 'Mostrar encontros'}
      >⚔️</button>
    </>
  ) : null;

  // Map selector — rendered as the last control, below the zoom/reset buttons
  const mapSelectorControl = (mapSrc && (world?.mapImage || regionsWithMaps.length > 0 || citiesWithMaps.length > 0)) ? (
    <select
      className="map-ctrl-select"
      value={mapMode}
      onChange={e => { setMapMode(e.target.value); setSelectedPinId(null); setAddingMarker(false); }}
      title="Alternar entre todos os mapas do mundo"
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
    <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex' }}>
      <MapCanvas
        mapSrc={mapSrc}
        pins={allPins}
        selectedId={selectedPinId}
        onPinSelect={handlePinSelect}
        addingPin={addingMarker}
        onMapClick={handleMapClick}
        onImageUpload={handleImageUpload}
        extraControls={extraControls}
        trailingControls={mapSelectorControl}
      />

      {/* Region indicator when in regional mode */}
      {activeRegion && (
        <div style={{
          position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)',
          background: 'var(--bg-panel)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius)', padding: '5px 14px',
          fontFamily: 'var(--font-head)', fontSize: '0.82rem', color: 'var(--text-muted)',
          pointerEvents: 'none', zIndex: 5,
          display: 'flex', alignItems: 'center', gap: '6px',
        }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: activeRegion.color, display: 'inline-block' }} />
          {activeRegion.name}
        </div>
      )}

      {/* City indicator when viewing a city/village's own map */}
      {activeCity && (
        <div style={{
          position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)',
          background: 'var(--bg-panel)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius)', padding: '5px 14px',
          fontFamily: 'var(--font-head)', fontSize: '0.82rem', color: 'var(--text-muted)',
          pointerEvents: 'none', zIndex: 5,
          display: 'flex', alignItems: 'center', gap: '6px',
        }}>
          <span>{TYPE_ICONS[activeCity.type]}</span>
          {activeCity.name}
        </div>
      )}

      {/* Location detail side panel */}
      {isLocationSel && (
        <LocationSidePanel
          location={selectedLocation}
          regions={worldRegions}
          npcs={worldNPCs}
          loreEntries={worldLoreEntries}
          onClose={() => setSelectedPinId(null)}
          onEdit={() => selectedLocation && setEditingLocation(selectedLocation)}
          onGoToNPC={goToNPC}
          onGoToLoreEntry={goToLoreEntry}
        />
      )}

      {/* Encounter detail side panel */}
      {isEncounterSel && (
        <EncounterSidePanel
          encounter={selectedEncounter}
          location={encLocation}
          region={encRegion}
          onClose={() => setSelectedPinId(null)}
          onGoToEncounters={() => { setSelectedPinId(null); setActiveTab('encounters'); }}
        />
      )}

      {/* Edit / create location modal — receives full editingLocation object */}
      {editingLocation && (
        <EditLocationModal
          location={editingLocation}
          regions={worldRegions}
          worldLocations={worldLocations}
          worldMapSrc={world?.mapImage || ''}
          onSave={handleSaveLocation}
          onClose={() => setEditingLocation(null)}
        />
      )}

      {/* ESC to cancel adding pin */}
      {addingMarker && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: -1 }}
          onKeyDown={e => e.key === 'Escape' && setAddingMarker(false)}
          tabIndex={-1}
        />
      )}
    </div>
  );
}
