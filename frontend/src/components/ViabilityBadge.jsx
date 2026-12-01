import React from 'react';

const STATUS_MAP = {
  azulim: { cls: 'viab-azulim', dot: '#0f6b3e' },
  viavel: { cls: 'viab-viavel', dot: '#0369a1' },
  atencao: { cls: 'viab-atencao', dot: '#b45309' },
  risco: { cls: 'viab-risco', dot: '#b42318' },
  sem_dados: { cls: 'viab-neutral', dot: '#78716c' },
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

