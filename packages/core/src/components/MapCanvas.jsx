import { useRef, useState, useCallback, useEffect } from 'react';
import { useAssetUrl } from '../assets';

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

  const [pan,       setPan]       = useState({ x: 0, y: 0 });
  const [zoom,      setZoom]      = useState(1);
  const [dragging,  setDragging]  = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [panMode,   setPanMode]   = useState(false);
  const dragMoved = useRef(false);

  // Reset view when map source changes
  useEffect(() => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
  }, [mapSrc]);

  const fitToContainer = useCallback(() => {
    const img       = imageRef.current;
    const container = containerRef.current;
    if (!img || !container) return;
    const scaleX = container.clientWidth  / img.naturalWidth;
    const scaleY = container.clientHeight / img.naturalHeight;
    const scale  = Math.min(scaleX, scaleY, 1);
    setZoom(scale);
    setPan({ x: (container.clientWidth - img.naturalWidth * scale) / 2, y: 10 });
  }, []);

  const handleMouseDown = useCallback((e) => {
    if (e.button !== 0) return;
    if (addingPin && !panMode) return;
    dragMoved.current = false;
    setDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  }, [addingPin, panMode, pan]);

  const handleMouseMove = useCallback((e) => {
    if (!dragging) return;
    dragMoved.current = true;
    setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
  }, [dragging, dragStart]);

  const handleMouseUp = useCallback(() => setDragging(false), []);

  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect   = container.getBoundingClientRect();
    const mx     = e.clientX - rect.left;
    const my     = e.clientY - rect.top;
    const factor = e.deltaY > 0 ? 0.85 : 1.15;
    const newZoom = Math.min(Math.max(zoom * factor, 0.15), 8);
    setPan(p => ({
      x: mx - (mx - p.x) * (newZoom / zoom),
      y: my - (my - p.y) * (newZoom / zoom),
    }));
    setZoom(newZoom);
  }, [zoom]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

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
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onClick={handleContainerClick}
    >
      {mapSrc ? (
        <div
          className="map-content"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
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
          onClick={() => setZoom(z => Math.min(z * 1.2, 8))}
          title="Zoom +"
        >+</button>
        <button
          className="map-ctrl-btn"
          onClick={() => setZoom(z => Math.max(z * 0.8, 0.15))}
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
