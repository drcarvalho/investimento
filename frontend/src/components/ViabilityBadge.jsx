import React from 'react';

const STATUS_MAP = {
  azulim: { cls: 'viab-azulim', dot: 'var(--positive)' },
  viavel: { cls: 'viab-viavel', dot: 'var(--info)' },
  atencao: { cls: 'viab-atencao', dot: 'var(--warning)' },
  risco: { cls: 'viab-risco', dot: 'var(--negative)' },
  sem_dados: { cls: 'viab-neutral', dot: 'var(--text-subtle)' },
};

export function getViabilityColor(status) {
  return (STATUS_MAP[status] || STATUS_MAP.sem_dados).dot;
}

function ViabilityBadge({ viability, showScore = false }) {
  if (!viability) return null;
  const meta = STATUS_MAP[viability.status] || STATUS_MAP.sem_dados;
  return (
    <span className={`pill ${meta.cls}`}>
      <span
        style={{
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: meta.dot,
          display: 'inline-block',
        }}
      />
      <span>{viability.label}</span>
      {showScore && viability.score != null && (
        <span className="num" style={{ opacity: 0.85 }}>· {viability.score}</span>
      )}
    </span>
  );
}

export default ViabilityBadge;

