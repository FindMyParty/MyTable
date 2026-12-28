import { useRef, useState, useCallback, useEffect } from 'react';
import { useAssetUrl } from '../assets';

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 8;
const DRAG_THRESHOLD = 5; // px

function PinMarker({ pin, selected, onSelect, zoom, panMode }) {
  return (
    <div
      className={`map-marker${selected ? ' marker-selected' : ''}`}
      style={{ left: `${pin.mapX}%`, top: `${pin.mapY}%` }}
      onClick={(e) => { if (panMode) return; e.stopPropagation(); onSelect(pin.id); }}
      title={pin.name}
    >
      <div className={`marker-pin marker-${pin.pinType === 'encounter' ? 'encounter' : pin.type}`}>
        <span>{pin.icon}</span>
      </div>
      {zoom > 0.5 && <div className="marker-label">{pin.name}</div>}
    </div>
  );
}

// Props:
//   mapSrc        — string (image reference or '')
//   pins          — Array<{ id, mapX, mapY, type, name, icon, pinType: 'location'|'encounter' }>
//   selectedId    — string | null
//   onPinSelect   — (id: string | null) => void  (null = clicked empty map)
//   addingPin     — bool
//   onMapClick    — (x: number, y: number) => void  (percentage coords, called when addingPin=true)
//   onImageUpload — (file: File) => void | undefined
//   extraControls    — ReactNode | null  (rendered inside .map-controls, above zoom buttons)
//   trailingControls — ReactNode | null  (rendered inside .map-controls, after the reset button — last item)
export function MapCanvas({
  mapSrc,
  pins = [],
  selectedId,
  onPinSelect,
  addingPin = false,
  onMapClick,
  onImageUpload,
  extraControls,
  trailingControls,
}) {
  const containerRef = useRef(null);
  const imageRef     = useRef(null);
  const mapUrl       = useAssetUrl(mapSrc);

  // Position and scale change together (zooming keeps the point under the
  // cursor still), so they live in a single value.
  const [{ x, y, zoom }, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const [dragging, setDragging] = useState(false);
  const [panMode,  setPanMode]  = useState(false);
  const pointers  = useRef(new Map()); // active fingers / mouse button → last position
  const dragMoved = useRef(false);

  // Reset view when map source changes
  useEffect(() => { setView({ x: 0, y: 0, zoom: 1 }); }, [mapSrc]);

  const fitToContainer = useCallback(() => {
    const img       = imageRef.current;
    const container = containerRef.current;
    if (!img || !container) return;
    const scale = Math.min(container.clientWidth / img.naturalWidth, container.clientHeight / img.naturalHeight, 1);
    setView({ x: (container.clientWidth - img.naturalWidth * scale) / 2, y: 10, zoom: scale });
  }, []);

  // Scales around a point given in page coordinates (default: the center).
  const zoomBy = useCallback((factor, clientX, clientY) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = clientX === undefined ? rect.width / 2 : clientX - rect.left;
    const my = clientY === undefined ? rect.height / 2 : clientY - rect.top;
    setView((v) => {
      const next = Math.min(Math.max(v.zoom * factor, MIN_ZOOM), MAX_ZOOM);
      const k = next / v.zoom;
      return { x: mx - (mx - v.x) * k, y: my - (my - v.y) * k, zoom: next };
    });
  }, []);

  // One pointer drags the map, two pinch it. A press that barely moves stays
  // a click, so taps with a shaky finger still select pins.
  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.map-controls')) return;
    if (pointers.current.size === 0) dragMoved.current = false;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
  };

  const handlePointerMove = (e) => {
    const all = pointers.current;
    const p = all.get(e.pointerId);
    if (!p) return;
    if (!dragMoved.current) {
      if (all.size === 1 && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < DRAG_THRESHOLD) return;
      dragMoved.current = true;
      setDragging(true);
      // Only now: capturing earlier would steal the click from the pins.
      for (const id of all.keys()) containerRef.current.setPointerCapture(id);
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (all.size === 1) {
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (all.size === 2) {
      const other = [...all].find(([id]) => id !== e.pointerId)[1];
      const before = Math.hypot(p.x - other.x, p.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      setView((v) => ({ ...v, x: v.x + dx / 2, y: v.y + dy / 2 }));
      if (before > 0) zoomBy(after / before, (e.clientX + other.x) / 2, (e.clientY + other.y) / 2);
    }
    p.x = e.clientX;
    p.y = e.clientY;
  };

  const handlePointerEnd = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) setDragging(false);
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const handleWheel = (e) => {
      e.preventDefault();
      zoomBy(e.deltaY > 0 ? 0.85 : 1.15, e.clientX, e.clientY);
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [zoomBy]);

  // Container click: place pin (addingPin mode) or deselect
  const handleContainerClick = useCallback((e) => {
    if (panMode || dragMoved.current) return;
    if (addingPin) {
      const img = imageRef.current;
      if (!img) return;
      const rect = img.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width)  * 100;
      const y = ((e.clientY - rect.top)  / rect.height) * 100;
      onMapClick?.(Math.max(0, Math.min(100, x)), Math.max(0, Math.min(100, y)));
    } else {
      onPinSelect?.(null);
    }
  }, [addingPin, panMode, onMapClick, onPinSelect]);

  const handleUpload = (e) => {
    const file = e.target.files[0];
    if (file) onImageUpload?.(file);
    e.target.value = '';
  };

  return (
    <div
      ref={containerRef}
      className={`map-container${dragging ? ' grabbing' : ''}${addingPin && !panMode ? ' adding' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={handlePointerEnd}
      onClick={handleContainerClick}
    >
      {mapSrc ? (
        <div
          className="map-content"
          style={{
            transform: `translate(${x}px, ${y}px) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
        >
          {mapUrl && (
            <img
              ref={imageRef}
              src={mapUrl}
              className="map-image"
              onLoad={fitToContainer}
              draggable={false}
            />
          )}
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {mapUrl && pins.map(pin => (
              <div key={pin.id} style={{ pointerEvents: 'all' }}>
                <PinMarker
                  pin={pin}
                  selected={pin.id === selectedId}
                  onSelect={onPinSelect}
                  zoom={zoom}
                  panMode={panMode}
                />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', height: '100%', gap: '16px', color: 'var(--text-faint)',
        }}>
          <div style={{ fontSize: '4rem', opacity: 0.3 }}>🗺️</div>
          <div style={{ fontFamily: 'var(--font-head)', color: 'var(--text-muted)' }}>
            Nenhum mapa carregado
          </div>
          {onImageUpload && (
            <>
              <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
                📁 Carregar Mapa
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleUpload}
                />
              </label>
              <p style={{ fontSize: '0.8rem', textAlign: 'center', maxWidth: 300 }}>
                Carregue uma imagem PNG ou JPG do mapa.
              </p>
            </>
          )}
        </div>
      )}

      {/* Controls overlay */}
      <div className="map-controls" onClick={e => e.stopPropagation()}>
        {mapSrc && (
          <button
            className={`map-ctrl-btn${panMode ? ' active' : ''}`}
            onClick={() => setPanMode(p => !p)}
            title={panMode ? 'Modo mover ativo — clique para voltar a selecionar' : 'Ativar modo mover (arrastar o mapa)'}
          >{panMode ? '✋' : '🖱️'}</button>
        )}
        {extraControls}
        {mapSrc && onImageUpload && (
          <label className="map-ctrl-btn" title="Trocar mapa" style={{ cursor: 'pointer' }}>
            🔄
            <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleUpload} />
          </label>
        )}
        <button
          className="map-ctrl-btn"
          onClick={() => zoomBy(1.2)}
          title="Zoom +"
        >+</button>
        <button
          className="map-ctrl-btn"
          onClick={() => zoomBy(0.8)}
          title="Zoom −"
        >−</button>
        <button className="map-ctrl-btn" onClick={fitToContainer} title="Resetar vista">⊙</button>
        {trailingControls}
      </div>

      {addingPin && (
        <div style={{
          position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)',
          background: 'var(--gold-dim)', color: 'var(--text)', padding: '6px 16px',
          borderRadius: 'var(--radius)', fontFamily: 'var(--font-head)', fontSize: '0.85rem',
          pointerEvents: 'none', zIndex: 10,
        }}>
          {panMode
            ? 'Modo mover — arraste para navegar • clique em 🖱️ para voltar a posicionar'
            : 'Clique no mapa para posicionar • ESC para cancelar'}
        </div>
      )}
    </div>
  );
}
