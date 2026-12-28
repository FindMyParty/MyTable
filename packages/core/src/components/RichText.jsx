// Simple markdown-like rendering
export function RichText({ text }) {
  if (!text) return null;
  return text.split('\n').map((line, i) => {
    if (line.startsWith('# ')) return <h2 key={i} style={{ fontFamily: 'var(--font-head)', color: 'var(--gold)', marginBottom: '8px', marginTop: '16px' }}>{line.slice(2)}</h2>;
    if (line.startsWith('## ')) return <h3 key={i} style={{ fontFamily: 'var(--font-head)', color: 'var(--gold-dim)', marginBottom: '6px', marginTop: '12px', fontSize: '1rem' }}>{line.slice(3)}</h3>;
    if (line.startsWith('- ') || line.startsWith('• ')) return <li key={i} style={{ marginLeft: '16px', marginBottom: '2px', color: 'var(--text)' }}>{line.slice(2)}</li>;
    if (line.startsWith('**') && line.endsWith('**')) return <p key={i} style={{ fontWeight: 600, color: 'var(--gold)', marginBottom: '4px' }}>{line.slice(2, -2)}</p>;
    if (!line.trim()) return <br key={i} />;
    // Inline bold
    const parts = line.split(/\*\*(.*?)\*\*/g);
    return (
      <p key={i} style={{ marginBottom: '4px', color: 'var(--text)', lineHeight: 1.7 }}>
        {parts.map((part, j) => j % 2 === 1 ? <strong key={j} style={{ color: 'var(--gold)' }}>{part}</strong> : part)}
      </p>
    );
  });
}
