// List + detail split. On narrow screens only one side fits: the list, or —
// while `detailOpen` — the detail with a way back. (CSS: "Narrow screens".)
export function PanelLayout({ detailOpen, onBack, children }) {
  return (
    <div className={`panel-layout${detailOpen ? ' detail-open' : ''}`}>
      {detailOpen && (
        <button type="button" className="panel-back narrow-only" onClick={onBack}>← Voltar</button>
      )}
      {children}
    </div>
  );
}
