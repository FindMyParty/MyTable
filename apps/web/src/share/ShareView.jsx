import { useState } from 'react';
import { AssetImage, AttachmentGrid, MapCanvas, PanelLayout, RichText, TYPE_ICONS, TYPE_LABELS } from '@mytable/core/viewer';

// What players see. Also used as the GM's preview, so both always match.

const TABS = [
  { id: 'maps', icon: '🗺️', label: 'Mapas' },
  { id: 'locations', icon: '🏰', label: 'Locais' },
  { id: 'npcs', icon: '👥', label: 'NPCs' },
  { id: 'players', icon: '⚔️', label: 'Heróis' },
  { id: 'notes', icon: '📜', label: 'Notas' },
  { id: 'lore', icon: '✨', label: 'Lore' },
];
const titleOf = (item) => item.name || item.title || 'Sem nome';
const join = (...parts) => parts.filter(Boolean).join(' · ');

const SUBTITLE = {
  locations: (l) => TYPE_LABELS[l.type] || '',
  npcs: (n) => join(n.species, n.role),
  players: (p) => join(p.species, [p.class, p.level && `nível ${p.level}`].filter(Boolean).join(' '), p.player && `Jogador: ${p.player}`),
  notes: (n) => (n.sessionNumber ? `Sessão ${n.sessionNumber}` : ''),
  lore: () => '',
};

function Thumb({ tab, item }) {
  if (item.portrait) return <AssetImage assetRef={item.portrait} className="share-thumb" />;
  const icon = tab === 'locations' ? TYPE_ICONS[item.type] || '📍' : TABS.find((t) => t.id === tab).icon;
  return <span className="share-thumb">{icon}</span>;
}

function Row({ label, children }) {
  if (!children) return null;
  return <div className="info-row"><span className="info-key">{label}</span><span className="info-val">{children}</span></div>;
}

function Links({ title, tab, items, onGo }) {
  if (!items.length) return null;
  return (
    <div className="detail-section">
      <div className="detail-section-title">{title}</div>
      <div className="share-links">
        {items.map((i) => (
          <button key={i.id} className="btn btn-ghost btn-sm" onClick={() => onGo(tab, i.id)}>{titleOf(i)}</button>
        ))}
      </div>
    </div>
  );
}

function Detail({ tab, item, data, onGo }) {
  const near = (id) => data.locations.filter((l) => l.id === id);
  return (
    <div className="panel-detail">
      <div className="detail-header share-detail-header">
        {item.portrait && <AssetImage assetRef={item.portrait} className="share-portrait" />}
        <div>
          <h1 className="detail-title">{titleOf(item)}</h1>
          <div className="share-subtitle">{SUBTITLE[tab](item)}</div>
        </div>
      </div>
      <Row label="Idade">{item.age}</Row>
      <Row label="Subclasse">{item.subclass}</Row>
      <Row label="Origem">{item.background}</Row>
      <div className="share-text"><RichText text={item.description || item.appearance || item.content} /></div>
      {item.attachments?.length > 0 && (
        <div className="detail-section">
          <div className="detail-section-title">Anexos</div>
          <AttachmentGrid attachments={item.attachments} />
        </div>
      )}
      {tab === 'locations' && (
        <>
          <Links title="Fica em" tab="locations" items={near(item.cityId)} onGo={onGo} />
          <Links title="Lugares" tab="locations" items={data.locations.filter((l) => l.cityId === item.id)} onGo={onGo} />
          <Links title="Pessoas" tab="npcs" items={data.npcs.filter((n) => n.locationId === item.id)} onGo={onGo} />
        </>
      )}
      {tab === 'npcs' && <Links title="Onde encontrar" tab="locations" items={near(item.locationId)} onGo={onGo} />}
    </div>
  );
}

function Maps({ data, onGo }) {
  const [mapId, setMapId] = useState(data.maps[0].id);
  const [pinId, setPinId] = useState(null);
  const map = data.maps.find((m) => m.id === mapId) || data.maps[0];
  const byId = new Map(data.locations.map((l) => [l.id, l]));
  const pins = map.pins.filter((p) => byId.has(p.id)).map((p) => {
    const { name, type } = byId.get(p.id);
    return { id: p.id, mapX: p.x, mapY: p.y, name, type, icon: TYPE_ICONS[type] || '📍' };
  });
  const selected = byId.get(pinId);

  return (
    <div className="share-map">
      <MapCanvas
        mapSrc={map.image}
        pins={pins}
        selectedId={pinId}
        onPinSelect={setPinId}
        trailingControls={data.maps.length > 1 && (
          <select
            className="form-select" aria-label="Mapa" value={map.id}
            onChange={(e) => { setMapId(e.target.value); setPinId(null); }}
          >
            {data.maps.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        )}
      />
      {selected && (
        <div className="share-pin-card">
          <strong>{titleOf(selected)}</strong>
          <span className="share-subtitle">{SUBTITLE.locations(selected)}</span>
          {selected.description && <p>{selected.description}</p>}
          <button className="btn btn-ghost btn-sm" onClick={() => onGo('locations', selected.id)}>Ver detalhes</button>
        </div>
      )}
    </div>
  );
}

export function ShareView({ data, headerExtra }) {
  const tabs = TABS.filter((t) => data[t.id]?.length);
  const [place, setPlace] = useState({ tab: tabs[0]?.id, id: null });
  const tab = tabs.some((t) => t.id === place.tab) ? place.tab : tabs[0]?.id;
  const go = (nextTab, id = null) => setPlace({ tab: nextTab, id });
  const item = tab && tab !== 'maps' && data[tab].find((i) => i.id === place.id);

  return (
    <div className="app-shell share-shell">
      <header className="app-header">
        <span className="app-logo">⚔ {data.name}</span>
        <div className="header-spacer" />
        {headerExtra}
      </header>
      <nav className="app-sidebar">
        {tabs.map((t) => (
          <button key={t.id} className={`nav-btn ${tab === t.id ? 'active' : ''}`} title={t.label} onClick={() => go(t.id)}>
            <span>{t.icon}</span><span className="nav-label">{t.label}</span>
          </button>
        ))}
      </nav>
      <main className="app-main">
        {!tab && <div className="panel-empty">O mestre ainda não publicou nada aqui.</div>}
        {tab === 'maps' && <Maps data={data} onGo={go} />}
        {tab && tab !== 'maps' && (
          <PanelLayout detailOpen={!!item} onBack={() => go(tab)}>
            <div className="panel-list">
              <div className="section-header"><span className="section-title">{TABS.find((t) => t.id === tab).label}</span></div>
              <div className="panel-list-body">
                {data[tab].map((i) => (
                  <button key={i.id} className={`card clickable share-card ${i.id === item?.id ? 'selected' : ''}`} onClick={() => go(tab, i.id)}>
                    <Thumb tab={tab} item={i} />
                    <span className="share-card-text">
                      <strong>{titleOf(i)}</strong>
                      <span className="share-subtitle">{SUBTITLE[tab](i)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
            {item
              ? <Detail key={item.id} tab={tab} item={item} data={data} onGo={go} />
              : <div className="panel-empty">Escolha um item da lista.</div>}
          </PanelLayout>
        )}
      </main>
    </div>
  );
}
