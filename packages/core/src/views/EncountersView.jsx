import { useState } from 'react';
import { useStore } from '../store';
import { MapCanvas } from '../components/MapCanvas';
import { MapPicker } from '../components/MapPicker';
import { Modal, ModalBody, ModalFoot } from '../components/Modal';
import { PanelLayout } from '../components/PanelLayout';

const CONDITIONS = [
  'Amedrontado', 'Agarrado', 'Atordoado', 'Caído', 'Cego', 'Encantado',
  'Envenenado', 'Incapacitado', 'Invisível', 'Paralisado', 'Petrificado',
  'Inconsciente', 'Surdo', 'Exausto',
];

const COMBATANT_COLORS = {
  player:  'var(--ocean-lt)',
  ally:    'var(--forest-lt)',
  enemy:   'var(--crimson-lt)',
  neutral: 'var(--text-muted)',
};

const COMBATANT_ICONS = {
  player: '⚔️', ally: '🛡️', enemy: '💀', neutral: '🔘',
};

const ENCOUNTER_STATUS_ICONS = { planned: '📋', active: '⚔️', completed: '✅' };

function rollD20() { return Math.floor(Math.random() * 20) + 1; }

// ── HP display ────────────────────────────────────────────────────────────────
function HpDisplay({ current, max, temp }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
  const cls = pct > 60 ? 'high' : pct > 25 ? 'mid' : 'low';
  return (
    <div style={{ minWidth: '70px', textAlign: 'center' }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.88rem' }}>
        <span style={{ color: pct > 60 ? 'var(--forest-lt)' : pct > 25 ? '#a08030' : 'var(--crimson-lt)' }}>
          {current}
        </span>
        <span style={{ color: 'var(--text-faint)' }}>/{max}</span>
        {temp > 0 && <span style={{ color: 'var(--ocean-lt)', fontSize: '0.75rem' }}> +{temp}</span>}
      </div>
      <div className="hp-bar-wrap" style={{ marginTop: '2px' }}>
        <div className={`hp-bar ${cls}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

// ── Single combatant row ──────────────────────────────────────────────────────
function CombatantRow({ combatant, isCurrentTurn, onHpChange, onToggleCondition, onRemove, onDefeated }) {
  const [hpDelta,    setHpDelta]    = useState('');
  const [showConds, setShowConds]  = useState(false);

  const applyDelta = (sign) => {
    const val = parseInt(hpDelta, 10);
    if (!isNaN(val) && val > 0) { onHpChange(sign * val); setHpDelta(''); }
  };

  return (
    <div className={`combatant-row ${isCurrentTurn ? 'current-turn' : ''} ${combatant.defeated ? 'defeated' : ''}`}>
      <div className="combatant-init">{combatant.initiative}</div>
      <span style={{ fontSize: '0.9rem', flexShrink: 0 }}>{COMBATANT_ICONS[combatant.type]}</span>

      <div className="combatant-main" style={{ flex: 1, minWidth: 0 }}>
        <div className={`combatant-name combatant-type-${combatant.type}`} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {combatant.name}
          {combatant.ac > 0 && (
            <span style={{ color: 'var(--text-faint)', fontSize: '0.75rem', marginLeft: '6px' }}>
              CA {combatant.ac}
            </span>
          )}
        </div>
        {combatant.conditions?.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px', marginTop: '3px' }}>
            {combatant.conditions.map(c => (
              <span key={c} className="condition-chip" onClick={() => onToggleCondition(c)}>
                {c} ✕
              </span>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
        <button className="hp-btn" onClick={() => applyDelta(-1)} title="Causar dano">−</button>
        <input
          className="form-input"
          type="number"
          min={1}
          value={hpDelta}
          onChange={e => setHpDelta(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') applyDelta(-1); if (e.key === '+') applyDelta(1); }}
          style={{ width: '48px', textAlign: 'center', padding: '3px 4px', fontSize: '0.85rem' }}
          placeholder="0"
        />
        <button className="hp-btn" onClick={() => applyDelta(1)} title="Curar">+</button>
      </div>

      <HpDisplay current={combatant.hp.current} max={combatant.hp.max} temp={combatant.hp.temp || 0} />

      <div style={{ display: 'flex', gap: '3px', flexShrink: 0 }}>
        <button
          className="btn-icon"
          style={{ fontSize: '0.75rem', padding: '3px 5px' }}
          onClick={() => setShowConds(!showConds)}
          title="Condições"
        >⚡</button>
        <button
          className="btn-icon"
          style={{ fontSize: '0.75rem', padding: '3px 5px', color: combatant.defeated ? 'var(--forest-lt)' : 'var(--crimson-lt)' }}
          onClick={onDefeated}
          title={combatant.defeated ? 'Restaurar' : 'Derrotado'}
        >{combatant.defeated ? '↩' : '💀'}</button>
        <button
          className="btn-icon"
          style={{ fontSize: '0.75rem', padding: '3px 5px' }}
          onClick={onRemove}
          title="Remover"
        >✕</button>
      </div>

      {showConds && (
        <div style={{
          position: 'absolute', right: '8px', top: 'calc(100% + 4px)',
          background: 'var(--bg-panel)', border: '1px solid var(--border-lt)',
          borderRadius: 'var(--radius-lg)', padding: '10px', zIndex: 50,
          display: 'flex', flexWrap: 'wrap', gap: '5px', maxWidth: '260px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
        }}>
          {CONDITIONS.map(c => (
            <button
              key={c}
              className={`pill ${combatant.conditions?.includes(c) ? 'active' : ''}`}
              onClick={() => onToggleCondition(c)}
            >{c}</button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Add combatant modal ───────────────────────────────────────────────────────
function AddCombatantModal({ players, npcs, onAdd, onClose }) {
  const [form,     setForm]     = useState({ name: '', type: 'enemy', initiative: '', hp: { current: 10, max: 10, temp: 0 }, ac: 10, conditions: [] });
  const [source,   setSource]   = useState('manual');
  const [sourceId, setSourceId] = useState('');

  const set   = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const setHp = (k, v) => setForm(f => ({ ...f, hp: { ...f.hp, [k]: Number(v) } }));

  const fillFromPlayer = (id) => {
    const p = players.find(pl => pl.id === id);
    if (p) setForm(f => ({ ...f, name: p.name, type: 'player', hp: { ...p.hp }, ac: p.ac, initiative: rollD20() + (p.initiative || 0) }));
  };

  const fillFromNPC = (id) => {
    const n = npcs.find(np => np.id === id);
    if (n) setForm(f => ({ ...f, name: n.name, type: n.isVillain ? 'enemy' : 'ally', initiative: rollD20() }));
  };

  const handleSourceChange = (id) => {
    setSourceId(id);
    if (source === 'player') fillFromPlayer(id);
    if (source === 'npc')    fillFromNPC(id);
  };

  return (
    <Modal title="Adicionar Combatente" onClose={onClose} size="sm">
      <ModalBody>
        <div className="form-group">
          <label className="form-label">Origem</label>
          <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
            {['manual', 'player', 'npc'].map(s => (
              <button key={s} className={`pill ${source === s ? 'active' : ''}`} onClick={() => setSource(s)}>
                {s === 'manual' ? '✍️ Manual' : s === 'player' ? '⚔️ PJ' : '👤 NPC'}
              </button>
            ))}
          </div>
          {source === 'player' && (
            <select className="form-select" value={sourceId} onChange={e => handleSourceChange(e.target.value)}>
              <option value="">Selecione um PJ...</option>
              {players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          {source === 'npc' && (
            <select className="form-select" value={sourceId} onChange={e => handleSourceChange(e.target.value)}>
              <option value="">Selecione um NPC...</option>
              {npcs.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          )}
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Nome *</label>
            <input className="form-input" value={form.name} onChange={e => set('name', e.target.value)} autoFocus />
          </div>
          <div className="form-group">
            <label className="form-label">Tipo</label>
            <select className="form-select" value={form.type} onChange={e => set('type', e.target.value)}>
              <option value="player">⚔️ Jogador</option>
              <option value="ally">🛡️ Aliado</option>
              <option value="enemy">💀 Inimigo</option>
              <option value="neutral">🔘 Neutro</option>
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Iniciativa</label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input className="form-input" type="number" value={form.initiative} onChange={e => set('initiative', Number(e.target.value))} style={{ flex: 1 }} />
              <button className="btn btn-ghost btn-sm" onClick={() => set('initiative', rollD20())}>🎲</button>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">CA</label>
            <input className="form-input" type="number" value={form.ac} onChange={e => set('ac', Number(e.target.value))} />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group">
            <label className="form-label">HP Máx.</label>
            <input className="form-input" type="number" min={1} value={form.hp.max} onChange={e => { const v = Number(e.target.value); setHp('max', v); setHp('current', v); }} />
          </div>
          <div className="form-group">
            <label className="form-label">HP Atual</label>
            <input className="form-input" type="number" min={0} value={form.hp.current} onChange={e => setHp('current', e.target.value)} />
          </div>
        </div>
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => { if (form.name.trim()) onAdd(form); }}>
          Adicionar
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ── Full-screen encounter tracker ─────────────────────────────────────────────
function EncounterTracker({ encounter, players, npcs, onBack }) {
  const { updateCombatant, removeCombatant, addCombatant, nextTurn, updateEncounter } = useStore();
  const [showAddCombatant, setShowAddCombatant] = useState(false);

  const sorted       = [...encounter.combatants].sort((a, b) => b.initiative - a.initiative);
  const activeSorted = sorted.filter(c => !c.defeated);
  const currentCombatant = activeSorted[encounter.currentTurnIndex % (activeSorted.length || 1)];

  const handleHpChange = (combatantId, delta) => {
    const c = encounter.combatants.find(x => x.id === combatantId);
    if (!c) return;
    const newHp = Math.min(c.hp.max, Math.max(0, c.hp.current + delta));
    updateCombatant(encounter.id, combatantId, { hp: { ...c.hp, current: newHp } });
  };

  const handleToggleCondition = (combatantId, condition) => {
    const c    = encounter.combatants.find(x => x.id === combatantId);
    if (!c) return;
    const conds    = c.conditions || [];
    const newConds = conds.includes(condition) ? conds.filter(x => x !== condition) : [...conds, condition];
    updateCombatant(encounter.id, combatantId, { conditions: newConds });
  };

  const handleDefeated = (combatantId) => {
    const c = encounter.combatants.find(x => x.id === combatantId);
    if (!c) return;
    updateCombatant(encounter.id, combatantId, { defeated: !c.defeated });
  };

  const rollAllInitiatives = () => {
    encounter.combatants.forEach(c => updateCombatant(encounter.id, c.id, { initiative: rollD20() }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="section-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button className="btn-icon" onClick={onBack}>←</button>
          <span className="section-title">{encounter.name}</span>
          <span className={`status-badge status-${encounter.status}`}>{encounter.status}</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <button className="btn btn-ghost btn-sm" onClick={rollAllInitiatives}>🎲 Rolar Iniciativa</button>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAddCombatant(true)}>+ Combatente</button>
          {encounter.status !== 'active' && (
            <button className="btn btn-primary btn-sm" onClick={() => updateEncounter(encounter.id, { status: 'active' })}>
              ▶ Iniciar
            </button>
          )}
          {encounter.status === 'active' && (
            <button className="btn btn-ghost btn-sm" onClick={() => updateEncounter(encounter.id, { status: 'completed' })}>
              ✓ Encerrar
            </button>
          )}
        </div>
      </div>

      {encounter.status === 'active' && (
        <div className="encounter-round">
          <span>RODADA</span>
          <span className="round-num">{encounter.round}</span>
          <div style={{ flex: 1 }} />
          {currentCombatant && (
            <span style={{ color: COMBATANT_COLORS[currentCombatant.type] }}>
              {COMBATANT_ICONS[currentCombatant.type]} {currentCombatant.name}
            </span>
          )}
          <button className="btn btn-primary btn-sm" onClick={() => nextTurn(encounter.id)}>
            Próximo turno →
          </button>
        </div>
      )}

      <div style={{ flex: 1, overflowY: 'auto' }}>
        {sorted.length === 0 && (
          <div className="panel-empty" style={{ padding: '40px' }}>
            <span className="empty-icon">⚔️</span>
            <span>Adicione combatentes para começar</span>
          </div>
        )}
        {sorted.map(c => (
          <div key={c.id} style={{ position: 'relative' }}>
            <CombatantRow
              combatant={c}
              isCurrentTurn={encounter.status === 'active' && c.id === currentCombatant?.id}
              onHpChange={delta => handleHpChange(c.id, delta)}
              onToggleCondition={cond => handleToggleCondition(c.id, cond)}
              onRemove={() => { if (confirm(`Remover ${c.name}?`)) removeCombatant(encounter.id, c.id); }}
              onDefeated={() => handleDefeated(c.id)}
            />
          </div>
        ))}
      </div>

      <div style={{ padding: '12px', borderTop: '1px solid var(--border)' }}>
        <textarea
          className="form-textarea"
          rows={2}
          placeholder="Notas do encontro..."
          value={encounter.notes || ''}
          onChange={e => updateEncounter(encounter.id, { notes: e.target.value })}
          style={{ fontSize: '0.85rem', minHeight: 'auto' }}
        />
      </div>

      {showAddCombatant && (
        <AddCombatantModal
          players={players}
          npcs={npcs}
          onAdd={combatant => { addCombatant(encounter.id, { ...combatant, conditions: [] }); setShowAddCombatant(false); }}
          onClose={() => setShowAddCombatant(false)}
        />
      )}
    </div>
  );
}

// ── Encounter card ────────────────────────────────────────────────────────────
function EncounterCard({ encounter, location, region, onClick }) {
  const totalCombatants = encounter.combatants?.length || 0;
  const enemies         = encounter.combatants?.filter(c => c.type === 'enemy').length || 0;

  return (
    <div className="card clickable" onClick={onClick}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
        <div style={{ fontFamily: 'var(--font-head)', fontSize: '0.95rem', color: 'var(--text)' }}>
          {encounter.name}
        </div>
        <span className={`status-badge status-${encounter.status}`} style={{ marginRight: '24px' }}>{encounter.status}</span>
      </div>
      <div style={{ display: 'flex', gap: '10px', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
        {location && (
          <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
            📍 {location.name}
            {region && <span style={{ color: region.color }}>· {region.name}</span>}
          </span>
        )}
        {totalCombatants > 0 && <span>⚔️ {totalCombatants} combatentes</span>}
        {enemies > 0 && <span style={{ color: 'var(--crimson-lt)' }}>💀 {enemies} inimigos</span>}
        {encounter.status === 'active' && <span style={{ color: 'var(--forest-lt)' }}>Rodada {encounter.round}</span>}
      </div>
      {encounter.notes && (
        <div style={{ marginTop: '6px', fontSize: '0.78rem', color: 'var(--text-faint)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {encounter.notes}
        </div>
      )}
    </div>
  );
}

// ── New encounter modal ───────────────────────────────────────────────────────
function NewEncounterModal({ locations, regions, worldMapSrc, onSave, onClose }) {
  const [form,         setForm]         = useState({ name: '', locationId: '', description: '', mapX: null, mapY: null });
  const [filterRegion, setFilterRegion] = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const filteredLocations = filterRegion
    ? locations.filter(l => l.regionId === filterRegion)
    : locations;

  return (
    <Modal title="Novo Encontro" onClose={onClose} size="md">
      <ModalBody>
        <div className="form-group">
          <label className="form-label">Nome *</label>
          <input
            className="form-input"
            value={form.name}
            onChange={e => set('name', e.target.value)}
            placeholder="Ex: Emboscada na Floresta..."
            autoFocus
          />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Região</label>
            <select className="form-select" value={filterRegion} onChange={e => { setFilterRegion(e.target.value); set('locationId', ''); }}>
              <option value="">— Todas —</option>
              {regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Local</label>
            <select className="form-select" value={form.locationId} onChange={e => set('locationId', e.target.value)}>
              <option value="">— Sem local —</option>
              {filteredLocations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Descrição</label>
          <textarea className="form-textarea" rows={2} value={form.description} onChange={e => set('description', e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Posição no Mapa</label>
          <MapPicker
            worldMapSrc={worldMapSrc}
            regionMapSrc=""
            mapX={form.mapX}
            mapY={form.mapY}
            regionMapX={null}
            regionMapY={null}
            onChange={({ mapX, mapY }) => setForm(f => ({ ...f, mapX, mapY }))}
            height={200}
          />
          {form.mapX != null && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ marginTop: '4px', fontSize: '0.75rem' }}
              onClick={() => setForm(f => ({ ...f, mapX: null, mapY: null }))}
            >
              ✕ Remover pin próprio
            </button>
          )}
        </div>
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => { if (form.name.trim()) onSave(form); }}>
          Criar Encontro
        </button>
      </ModalFoot>
    </Modal>
  );
}

// ── Main view ─────────────────────────────────────────────────────────────────
export function EncountersView() {
  const { activeWorldId, encounters, locations, regions, players, npcs, worlds, addEncounter, deleteEncounter } = useStore();

  const worldEncounters = encounters.filter(e => e.worldId === activeWorldId);
  const worldLocations  = locations.filter(l => l.worldId === activeWorldId);
  const worldRegions    = regions.filter(r => r.worldId === activeWorldId);
  const worldPlayers    = players.filter(p => p.worldId === activeWorldId);
  const worldNPCs       = npcs.filter(n => n.worldId === activeWorldId);
  const world           = worlds.find(w => w.id === activeWorldId);

  const [showMap, setShowMap] = useState(false); // narrow screens: map instead of list
  const [activeEncounterId, setActiveEncounterId] = useState(null);
  const [showNewEncounter,  setShowNewEncounter]  = useState(false);
  const [filterStatus,      setFilterStatus]      = useState('');

  const filtered        = worldEncounters.filter(e => !filterStatus || e.status === filterStatus);
  const activeEncounter = worldEncounters.find(e => e.id === activeEncounterId);

  // Build encounter pins — encounters with own mapX/mapY first,
  // then encounters inheriting their location's coordinates (stack-offset)
  const encounterPins = (() => {
    const result = [];
    const byLoc  = {};

    worldEncounters.forEach(e => {
      if (e.mapX != null && e.mapY != null) {
        result.push({
          id:      e.id,
          mapX:    e.mapX,
          mapY:    e.mapY,
          type:    'encounter',
          name:    e.name,
          icon:    ENCOUNTER_STATUS_ICONS[e.status] || '🎲',
          pinType: 'encounter',
        });
        return;
      }
      const loc = worldLocations.find(l => l.id === e.locationId);
      if (!loc || loc.mapX == null) return;
      if (!byLoc[e.locationId]) byLoc[e.locationId] = [];
      byLoc[e.locationId].push({ enc: e, loc });
    });

    Object.values(byLoc).forEach(group =>
      group.forEach(({ enc, loc }, i) => result.push({
        id:      enc.id,
        mapX:    loc.mapX + i * 1.8,
        mapY:    loc.mapY - i * 1.8,
        type:    'encounter',
        name:    enc.name,
        icon:    ENCOUNTER_STATUS_ICONS[enc.status] || '🎲',
        pinType: 'encounter',
      }))
    );

    return result;
  })();

  const handleSaveEncounter = (form) => {
    addEncounter({ ...form, worldId: activeWorldId });
    setShowNewEncounter(false);
  };

  const handleDelete = (id) => {
    if (!confirm('Remover este encontro?')) return;
    deleteEncounter(id);
    if (activeEncounterId === id) setActiveEncounterId(null);
  };

  // Full-screen tracker
  if (activeEncounter) {
    return (
      <EncounterTracker
        encounter={activeEncounter}
        players={worldPlayers}
        npcs={worldNPCs}
        onBack={() => setActiveEncounterId(null)}
      />
    );
  }

  return (
    <PanelLayout detailOpen={showMap} onBack={() => setShowMap(false)}>
      {/* ── Left: encounter list ── */}
      <div className="panel-list" style={{ width: '380px' }}>
        <div className="section-header">
          <span className="section-title">Encontros</span>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="btn btn-ghost btn-sm narrow-only" onClick={() => setShowMap(true)}>🗺️ Mapa</button>
            <button className="btn btn-primary btn-sm" onClick={() => setShowNewEncounter(true)}>+ Novo</button>
          </div>
        </div>

        <div className="filter-pills">
          <button className={`pill ${!filterStatus ? 'active' : ''}`}           onClick={() => setFilterStatus('')}>Todos</button>
          <button className={`pill ${filterStatus === 'planned'   ? 'active' : ''}`} onClick={() => setFilterStatus('planned')}>Planejados</button>
          <button className={`pill ${filterStatus === 'active'    ? 'active' : ''}`} onClick={() => setFilterStatus('active')}>Em andamento</button>
          <button className={`pill ${filterStatus === 'completed' ? 'active' : ''}`} onClick={() => setFilterStatus('completed')}>Concluídos</button>
        </div>

        <div className="panel-list-body">
          {filtered.length === 0 && (
            <div className="panel-empty" style={{ marginTop: '40px' }}>
              <span className="empty-icon">🎲</span>
              <span>Nenhum encontro</span>
              <button className="btn btn-primary btn-sm" onClick={() => setShowNewEncounter(true)}>
                Criar encontro
              </button>
            </div>
          )}
          {filtered.map(enc => {
            const loc    = worldLocations.find(l => l.id === enc.locationId);
            const region = worldRegions.find(r => r.id === loc?.regionId);
            return (
              <div key={enc.id} style={{ position: 'relative' }}>
                <EncounterCard
                  encounter={enc}
                  location={loc}
                  region={region}
                  onClick={() => setActiveEncounterId(enc.id)}
                />
                <button
                  className="btn-icon"
                  style={{ position: 'absolute', top: '8px', right: '8px', fontSize: '0.75rem', color: 'var(--crimson-lt)', opacity: 0.7 }}
                  onClick={e => { e.stopPropagation(); handleDelete(enc.id); }}
                  title="Remover"
                >🗑️</button>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Right: map with encounter pins ── */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <MapCanvas
          mapSrc={world?.mapImage || ''}
          pins={encounterPins}
          selectedId={null}
          onPinSelect={id => id && setActiveEncounterId(id)}
          addingPin={false}
          onMapClick={null}
          onImageUpload={undefined}
          extraControls={null}
        />
      </div>

      {showNewEncounter && (
        <NewEncounterModal
          locations={worldLocations}
          regions={worldRegions}
          worldMapSrc={world?.mapImage || ''}
          onSave={handleSaveEncounter}
          onClose={() => setShowNewEncounter(false)}
        />
      )}
    </PanelLayout>
  );
}
