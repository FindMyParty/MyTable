import { useState, useEffect } from 'react';
import { useStore } from '../store';
import { Modal, ModalBody, ModalFoot } from '../components/Modal';
import { PanelLayout } from '../components/PanelLayout';
import { AssetImage, fileInputHandler } from '../assets';

function HpBar({ current, max }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (current / max) * 100)) : 0;
  const cls = pct > 60 ? 'high' : pct > 25 ? 'mid' : 'low';
  return (
    <div className="hp-bar-wrap" style={{ marginTop: '4px' }}>
      <div className={`hp-bar ${cls}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function PlayerCard({ player, onClick }) {
  const classDisplay = [player.class, player.subclass].filter(Boolean).join(' / ');
  return (
    <div className="card clickable" onClick={onClick}>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
        <div className="portrait" style={{ width: 56, height: 56, fontSize: '1.6rem' }}>
          {player.portrait ? <AssetImage assetRef={player.portrait} style={{ width: '100%', height: '100%', borderRadius: 'var(--radius)' }} /> : '⚔️'}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-head)', fontSize: '1rem', color: 'var(--gold)', marginBottom: '2px' }}>
            {player.name}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '6px' }}>
            {player.species} · {classDisplay}
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <span className="badge">Nível {player.level}</span>
            <span className="badge" style={{ borderColor: 'var(--border-lt)', color: 'var(--text-muted)' }}>{player.background}</span>
          </div>
        </div>
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem' }}>
            <span style={{ color: 'var(--forest-lt)' }}>{player.hp.current}</span>
            <span style={{ color: 'var(--text-faint)' }}>/{player.hp.max}</span>
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-ui)' }}>HP</div>
          <HpBar current={player.hp.current} max={player.hp.max} />
        </div>
      </div>
    </div>
  );
}

const EMPTY_TRAITS = {
  adventureReason: '', motivation: '', fears: '', goals: '',
  selfView: '', civilianView: '', moralCode: '', secret: '',
  faith: '', personality: '', backstory: '', ideals: '', bonds: '', flaws: '',
};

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

function PlayerDetail({ player, notes, onEdit, onDelete, onHpChange, onGoToNote }) {
  const classDisplay = [player.class, player.subclass].filter(Boolean).join(' / ');
  const hpPct = player.hp.max > 0 ? Math.max(0, Math.min(100, (player.hp.current / player.hp.max) * 100)) : 0;

  return (
    <div className="panel-detail">
      <div className="detail-header">
        <div>
          <div className="detail-title">{player.name}</div>
          <div className="detail-subtitle">{player.species} · {classDisplay} · Nível {player.level}</div>
          <div style={{ marginTop: '6px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {player.background && <span className="badge">{player.background}</span>}
            {player.alignment && <span className="badge">{player.alignment}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button className="btn btn-ghost btn-sm" onClick={onEdit}>✏️ Editar</button>
          <button className="btn btn-danger btn-sm" onClick={onDelete}>🗑️</button>
        </div>
      </div>

      {/* Combat stats */}
      <div className="detail-section">
        <div className="detail-section-title">Combate</div>
        <div className="detail-grid-3" style={{ marginBottom: '12px' }}>
          <div className="stat-box">
            <div className="stat-label">HP</div>
            <div className="stat-value" style={{ fontSize: '1rem' }}>
              <span style={{ color: hpPct > 60 ? 'var(--forest-lt)' : hpPct > 25 ? '#a08030' : 'var(--crimson-lt)' }}>
                {player.hp.current}
              </span>
              <span style={{ color: 'var(--text-faint)', fontSize: '0.85rem' }}>/{player.hp.max}</span>
            </div>
            <div style={{ display: 'flex', gap: '4px', justifyContent: 'center', marginTop: '6px' }}>
              <button className="hp-btn" onClick={() => onHpChange(player.id, -1)}>−</button>
              <button className="hp-btn" onClick={() => onHpChange(player.id, 1)}>+</button>
            </div>
          </div>
          <div className="stat-box">
            <div className="stat-label">CA</div>
            <div className="stat-value">{player.ac}</div>
          </div>
          <div className="stat-box">
            <div className="stat-label">Percepção</div>
            <div className="stat-value">{player.passivePerception}</div>
          </div>
        </div>
        <div className="hp-bar-wrap">
          <div className={`hp-bar ${hpPct > 60 ? 'high' : hpPct > 25 ? 'mid' : 'low'}`} style={{ width: `${hpPct}%` }} />
        </div>
      </div>

      {/* Proficiencies */}
      {player.proficiencies?.length > 0 && (
        <div className="detail-section">
          <div className="detail-section-title">Proficiências</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {player.proficiencies.map((p) => <span key={p} className="badge">{p}</span>)}
          </div>
        </div>
      )}

      {/* Character traits */}
      <div className="detail-section">
        <div className="detail-section-title">Personalidade</div>
        {player.traits?.personality && (
          <div className="info-row">
            <span className="info-key">Características</span>
            <span className="info-val">{player.traits?.personality}</span>
          </div>
        )}
        {player.traits?.adventureReason && (
          <div className="info-row">
            <span className="info-key">Como virou aventureiro</span>
            <span className="info-val">{player.traits?.adventureReason}</span>
          </div>
        )}
        {player.traits?.motivation && (
          <div className="info-row">
            <span className="info-key">O que o motiva</span>
            <span className="info-val">{player.traits?.motivation}</span>
          </div>
        )}
        {player.traits?.fears && (
          <div className="info-row">
            <span className="info-key">O que mais teme</span>
            <span className="info-val">{player.traits?.fears}</span>
          </div>
        )}
        {player.traits?.goals && (
          <div className="info-row">
            <span className="info-key">Objetivo</span>
            <span className="info-val">{player.traits?.goals}</span>
          </div>
        )}
        {player.traits?.selfView && (
          <div className="info-row">
            <span className="info-key">Se enxerga como</span>
            <span className="info-val">{player.traits?.selfView}</span>
          </div>
        )}
        {player.traits?.moralCode && (
          <div className="info-row">
            <span className="info-key">Os fins justificam os meios?</span>
            <span className="info-val">{player.traits?.moralCode}</span>
          </div>
        )}
        {player.traits?.secret && (
          <div className="info-row">
            <span className="info-key">Segredo</span>
            <span className="info-val" style={{ color: 'var(--gold)', fontStyle: 'italic' }}>{player.traits?.secret}</span>
          </div>
        )}
        {player.traits?.faith && (
          <div className="info-row">
            <span className="info-key">Fé</span>
            <span className="info-val">{player.traits?.faith}</span>
          </div>
        )}
        {player.traits?.bonds && (
          <div className="info-row">
            <span className="info-key">Vínculos</span>
            <span className="info-val">{player.traits?.bonds}</span>
          </div>
        )}
        {player.traits?.flaws && (
          <div className="info-row">
            <span className="info-key">Defeitos</span>
            <span className="info-val" style={{ color: 'var(--crimson-lt)' }}>{player.traits?.flaws}</span>
          </div>
        )}
      </div>

      {/* Backstory */}
      {player.traits?.backstory && (
        <div className="detail-section">
          <div className="detail-section-title">História</div>
          <p style={{ fontSize: '0.92rem', lineHeight: 1.7, color: 'var(--text)', whiteSpace: 'pre-wrap' }}>{player.traits?.backstory}</p>
        </div>
      )}

      {/* Notes */}
      {player.notes && (
        <div className="detail-section">
          <div className="detail-section-title">Notas do Mestre</div>
          <p style={{ fontSize: '0.88rem', color: 'var(--gold)', lineHeight: 1.6, whiteSpace: 'pre-wrap', background: 'rgba(201,168,76,0.06)', padding: '10px', borderRadius: 'var(--radius)', border: '1px solid var(--gold-dim)' }}>
            {player.notes}
          </p>
        </div>
      )}

      <NotesLinksSection notes={notes} onGoToNote={onGoToNote} />
    </div>
  );
}

function EditPlayerModal({ player, onSave, onClose }) {
  const isNew = !player?.id;
  const [form, setForm] = useState(player || {
    name: '', player: '', species: '', class: '', subclass: '', background: '',
    alignment: '', level: 1, xp: 0,
    hp: { current: 10, max: 10, temp: 0 },
    ac: 10, speed: 9, initiative: 0, passivePerception: 10,
    proficiencies: [], languages: [],
    traits: { ...EMPTY_TRAITS },
    notes: '', portrait: '', active: true,
  });

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setTrait = (k, v) => setForm((f) => ({ ...f, traits: { ...f.traits, [k]: v } }));
  const setHp = (k, v) => setForm((f) => ({ ...f, hp: { ...f.hp, [k]: Number(v) } }));

  const handlePortraitUpload = fileInputHandler('portrait', (ref) => set('portrait', ref));

  const [tab, setTab] = useState('basic');

  const tabBtn = (id, label) => (
    <button
      style={{
        padding: '6px 14px', border: 'none', cursor: 'pointer',
        background: tab === id ? 'var(--bg-active)' : 'transparent',
        color: tab === id ? 'var(--gold)' : 'var(--text-muted)',
        fontFamily: 'var(--font-head)', fontSize: '0.8rem', letterSpacing: '0.06em',
        borderBottom: tab === id ? '2px solid var(--gold)' : '2px solid transparent',
      }}
      onClick={() => setTab(id)}
    >{label}</button>
  );

  return (
    <Modal title={isNew ? 'Novo Personagem' : `Editar: ${player.name}`} onClose={onClose} size="lg">
      <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--border)', padding: '0 20px' }}>
        {tabBtn('basic', 'Básico')}
        {tabBtn('combat', 'Combate')}
        {tabBtn('traits', 'Personalidade')}
        {tabBtn('notes', 'Notas')}
      </div>
      <ModalBody>
        {tab === 'basic' && (
          <>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Nome *</label>
                <input className="form-input" value={form.name} onChange={(e) => set('name', e.target.value)} autoFocus />
              </div>
              <div className="form-group">
                <label className="form-label">Jogador</label>
                <input className="form-input" value={form.player} onChange={(e) => set('player', e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Espécie</label>
                <input className="form-input" value={form.species} onChange={(e) => set('species', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Origem</label>
                <input className="form-input" value={form.background} onChange={(e) => set('background', e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Classe</label>
                <input className="form-input" value={form.class} onChange={(e) => set('class', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Subclasse</label>
                <input className="form-input" value={form.subclass} onChange={(e) => set('subclass', e.target.value)} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Alinhamento</label>
                <input className="form-input" value={form.alignment} onChange={(e) => set('alignment', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Nível</label>
                <input className="form-input" type="number" min={1} max={20} value={form.level} onChange={(e) => set('level', Number(e.target.value))} />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Proficiências (separadas por vírgula)</label>
              <input
                className="form-input"
                value={form.proficiencies?.join(', ') || ''}
                onChange={(e) => set('proficiencies', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
              />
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
          </>
        )}
        {tab === 'combat' && (
          <>
            <div className="form-row-3">
              <div className="form-group">
                <label className="form-label">HP Máx.</label>
                <input className="form-input" type="number" min={1} value={form.hp.max} onChange={(e) => setHp('max', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">HP Atual</label>
                <input className="form-input" type="number" min={0} value={form.hp.current} onChange={(e) => setHp('current', e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">HP Temp.</label>
                <input className="form-input" type="number" min={0} value={form.hp.temp} onChange={(e) => setHp('temp', e.target.value)} />
              </div>
            </div>
            <div className="form-row-3">
              <div className="form-group">
                <label className="form-label">CA</label>
                <input className="form-input" type="number" value={form.ac} onChange={(e) => set('ac', Number(e.target.value))} />
              </div>
              <div className="form-group">
                <label className="form-label">Percepção Passiva</label>
                <input className="form-input" type="number" value={form.passivePerception} onChange={(e) => set('passivePerception', Number(e.target.value))} />
              </div>
              <div className="form-group">
                <label className="form-label">Iniciativa (mod)</label>
                <input className="form-input" type="number" value={form.initiative} onChange={(e) => set('initiative', Number(e.target.value))} />
              </div>
            </div>
          </>
        )}
        {tab === 'traits' && (
          <>
            {[
              ['personality', 'Personalidade / Características'],
              ['adventureReason', 'Como virou aventureiro'],
              ['motivation', 'O que o motiva'],
              ['fears', 'O que mais teme'],
              ['goals', 'Objetivo'],
              ['selfView', 'Se enxerga como'],
              ['civilianView', 'A vida de um civil comum é...'],
              ['moralCode', 'Os fins justificam os meios?'],
              ['secret', 'Segredo'],
              ['faith', 'Fé'],
              ['bonds', 'Vínculos'],
              ['flaws', 'Defeitos'],
            ].map(([key, label]) => (
              <div className="form-group" key={key}>
                <label className="form-label">{label}</label>
                <input className="form-input" value={form.traits[key] || ''} onChange={(e) => setTrait(key, e.target.value)} />
              </div>
            ))}
            <div className="form-group">
              <label className="form-label">História / Backstory</label>
              <textarea className="form-textarea" rows={5} value={form.traits.backstory || ''} onChange={(e) => setTrait('backstory', e.target.value)} />
            </div>
          </>
        )}
        {tab === 'notes' && (
          <div className="form-group">
            <label className="form-label">Notas do Mestre</label>
            <textarea className="form-textarea" rows={10} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </div>
        )}
      </ModalBody>
      <ModalFoot>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => onSave(form)}>
          {isNew ? 'Criar Personagem' : 'Salvar'}
        </button>
      </ModalFoot>
    </Modal>
  );
}

export function PlayersView() {
  const {
    activeWorldId, players, notes, addPlayer, updatePlayer, deletePlayer,
    goToNote, pendingPlayerId, clearPendingPlayerId,
  } = useStore();
  const worldPlayers = players.filter((p) => p.worldId === activeWorldId);
  const worldNotes   = notes.filter((n) => n.worldId === activeWorldId);

  const [selectedId, setSelectedId] = useState(null);
  const [editingPlayer, setEditingPlayer] = useState(null);

  // Arriving from another view (e.g. "ver personagem" on a note linked to it).
  useEffect(() => {
    if (!pendingPlayerId) return;
    setSelectedId(pendingPlayerId);
    clearPendingPlayerId();
  }, [pendingPlayerId, clearPendingPlayerId]);

  const selected = worldPlayers.find((p) => p.id === selectedId);

  const handleSave = (form) => {
    if (form.id) { updatePlayer(form.id, form); }
    else { addPlayer({ ...form, worldId: activeWorldId }); }
    setEditingPlayer(null);
  };

  const handleHpChange = (id, delta) => {
    const p = players.find((pl) => pl.id === id);
    if (!p) return;
    const newHp = Math.min(p.hp.max, Math.max(0, p.hp.current + delta));
    updatePlayer(id, { hp: { ...p.hp, current: newHp } });
  };

  const handleDelete = (id) => {
    if (!confirm('Remover este personagem?')) return;
    deletePlayer(id);
    setSelectedId(null);
  };

  return (
    <PanelLayout detailOpen={!!selected} onBack={() => setSelectedId(null)}>
      <div className="panel-list">
        <div className="section-header">
          <span className="section-title">Personagens</span>
          <button className="btn btn-primary btn-sm" onClick={() => setEditingPlayer({})}>+ Novo</button>
        </div>
        <div className="panel-list-body">
          {worldPlayers.length === 0 && (
            <div className="panel-empty" style={{ marginTop: '40px' }}>
              <span className="empty-icon">⚔️</span>
              <span>Nenhum personagem</span>
            </div>
          )}
          {worldPlayers.map((p) => (
            <PlayerCard
              key={p.id}
              player={p}
              onClick={() => setSelectedId(p.id === selectedId ? null : p.id)}
            />
          ))}
        </div>
      </div>

      {selected ? (
        <PlayerDetail
          player={selected}
          notes={worldNotes.filter((n) => n.linkedPlayerIds?.includes(selected.id))}
          onEdit={() => setEditingPlayer(selected)}
          onDelete={() => handleDelete(selected.id)}
          onHpChange={handleHpChange}
          onGoToNote={goToNote}
        />
      ) : (
        <div className="panel-empty">
          <span className="empty-icon">⚔️</span>
          <span>Selecione um personagem</span>
        </div>
      )}

      {editingPlayer !== null && (
        <EditPlayerModal
          player={editingPlayer?.id ? editingPlayer : null}
          onSave={handleSave}
          onClose={() => setEditingPlayer(null)}
        />
      )}
    </PanelLayout>
  );
}
