const SOURCE_LABELS = {
  'brapi-live': 'B3 (via brapi)',
  'live-price+fundamentals': 'B3 (via brapi) · Fundamentos CVM',
  bolsai: 'Bolsai / CVM',
  b3: 'B3',
  cvm: 'CVM',
  bcb: 'Banco Central',
};

export function humanSource(source) {
  if (!source) return null;
  if (SOURCE_LABELS[source]) return SOURCE_LABELS[source];
  if (String(source).startsWith('CVM')) return source;
  return source;
}

/**
 * Linha discreta e honesta de frescor do dado: fonte · atraso (quando
 * conhecido) · atualizado às HH:MM (somente se a API trouxe o horário).
 * Nunca inventa horário nem atraso.
 */
export default function DataFreshness({ source, delayMinutes, delayLabel, updatedAt, style }) {
  const parts = [];
  const src = humanSource(source);
  if (src) parts.push(src);
  if (delayLabel) parts.push(delayLabel);
  else if (typeof delayMinutes === 'number' && delayMinutes > 0) {
    parts.push(`atraso de ${delayMinutes} min`);
  }
  if (updatedAt) {
    const d = updatedAt instanceof Date ? updatedAt : new Date(updatedAt);
    if (!Number.isNaN(d.getTime())) {
      parts.push(
        `atualizado às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
      );
    }
  }
  if (parts.length === 0) return null;
  return (
    <span
      className="data-freshness"
      style={{
        fontSize: '0.72rem',
        color: 'var(--text-subtle)',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.3rem',
        ...style,
      }}
      title="Fonte e frescor dos dados exibidos. Cotações podem ter atraso em relação ao pregão."
    >
      {parts.join(' · ')}
    </span>
  );
}
