import { useState } from 'react';
import { MapCanvas } from './MapCanvas';

/**
 * Mini-map pin picker for use inside modals.
 *
 * Props:
 *   worldMapSrc  — string  world map data URL ('' if none)
 *   regionMapSrc — string  regional map data URL ('' if none — hides the tab)
 *   cityMapSrc   — string  city/village map data URL ('' if none — hides the tab)
 *   mapX / mapY              — number|null  current world-map pin position
 *   regionMapX / regionMapY  — number|null  current regional-map pin position
 *   cityMapX / cityMapY      — number|null  current city-map pin position
 *   onChange     — fn called with {mapX, mapY} or {regionMapX, regionMapY} or {cityMapX, cityMapY}
 *   height       — number  height of the map area in px (default 260)
 */
export function MapPicker({
  worldMapSrc = '',
  regionMapSrc = '',
  cityMapSrc = '',
  mapX, mapY,
  regionMapX, regionMapY,
  cityMapX, cityMapY,
  onChange,
  height = 260,
}) {
  const [tab, setTab] = useState('world');
  const hasRegional = !!regionMapSrc;
  const hasCity     = !!cityMapSrc;

  const activeSrc = tab === 'world' ? worldMapSrc : tab === 'regional' ? regionMapSrc : cityMapSrc;

  const activePins = tab === 'world'
    ? (mapX != null
        ? [{ id: 'wp', mapX, mapY, name: 'Local', type: 'outro', icon: '📍', pinType: 'location' }]
        : [])
    : tab === 'regional'
    ? (regionMapX != null
        ? [{ id: 'rp', mapX: regionMapX, mapY: regionMapY, name: 'Local', type: 'outro', icon: '📍', pinType: 'location' }]
        : [])
    : (cityMapX != null
        ? [{ id: 'cp', mapX: cityMapX, mapY: cityMapY, name: 'Local', type: 'outro', icon: '📍', pinType: 'location' }]
        : []);

  const handleClick = (x, y) => {
    if (tab === 'world') onChange({ mapX: x, mapY: y });
    else if (tab === 'regional') onChange({ regionMapX: x, regionMapY: y });
    else onChange({ cityMapX: x, cityMapY: y });
  };

  return (
    <div>
      {(hasRegional || hasCity) && (
        <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
          <button
            type="button"
            className={`pill ${tab === 'world' ? 'active' : ''}`}
            onClick={() => setTab('world')}
          >
            🌍 Mapa Mundi
          </button>
          {hasRegional && (
            <button
              type="button"
              className={`pill ${tab === 'regional' ? 'active' : ''}`}
              onClick={() => setTab('regional')}
            >
              🗺️ Mapa Regional
            </button>
          )}
          {hasCity && (
            <button
              type="button"
              className={`pill ${tab === 'city' ? 'active' : ''}`}
              onClick={() => setTab('city')}
            >
              🏙️ Mapa da Cidade
            </button>
          )}
        </div>
      )}

      <div style={{
        height,
        borderRadius: 'var(--radius)',
        overflow: 'hidden',
        border: '1px solid var(--border)',
      }}>
        {activeSrc ? (
          <MapCanvas
            mapSrc={activeSrc}
            pins={activePins}
            selectedId={null}
            onPinSelect={() => {}}
            addingPin={true}
            onMapClick={handleClick}
            onImageUpload={undefined}
            extraControls={null}
          />
        ) : (
          <div style={{
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--bg-dark)',
            color: 'var(--text-faint)',
            fontSize: '0.83rem',
            gap: '8px',
          }}>
            <span style={{ fontSize: '1.5rem', opacity: 0.35 }}>🗺️</span>
            <span>
              {tab === 'world'
                ? 'Nenhum mapa mundi carregado.'
                : tab === 'regional'
                ? 'Esta região não possui mapa regional.'
                : 'Esta cidade não possui mapa próprio.'}
            </span>
          </div>
        )}
      </div>

      <p style={{ margin: '5px 0 0', fontSize: '0.76rem', color: 'var(--text-faint)', minHeight: '1.1em' }}>
        {tab === 'world' && (
          mapX != null
            ? `📍 ${mapX.toFixed(1)}%, ${mapY.toFixed(1)}%`
            : (activeSrc ? 'Clique no mapa para posicionar o pin.' : '')
        )}
        {tab === 'regional' && (
          regionMapX != null
            ? `📍 ${regionMapX.toFixed(1)}%, ${regionMapY.toFixed(1)}%`
            : (activeSrc ? 'Clique no mapa para posicionar o pin.' : '')
        )}
        {tab === 'city' && (
          cityMapX != null
            ? `📍 ${cityMapX.toFixed(1)}%, ${cityMapY.toFixed(1)}%`
            : (activeSrc ? 'Clique no mapa para posicionar o pin.' : '')
        )}
      </p>
    </div>
  );
}
