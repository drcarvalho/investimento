import React from 'react';
import { useNavigate } from 'react-router-dom';
import { fmtBrl, fmtPct } from '../utils/format';

function tileColors(change) {
  const c = change ?? 0;
  if (c >= 3) return { bg: 'rgba(16, 185, 129, 0.30)', border: 'rgba(16, 185, 129, 0.55)', accent: '#34D399' };
  if (c >= 1.2) return { bg: 'rgba(16, 185, 129, 0.21)', border: 'rgba(16, 185, 129, 0.40)', accent: '#34D399' };
  if (c > 0) return { bg: 'rgba(16, 185, 129, 0.13)', border: 'rgba(16, 185, 129, 0.28)', accent: '#10B981' };
  if (c === 0) return { bg: 'rgba(148, 163, 184, 0.12)', border: 'rgba(148, 163, 184, 0.24)', accent: '#CBD5E1' };
  if (c > -1.2) return { bg: 'rgba(240, 82, 82, 0.13)', border: 'rgba(240, 82, 82, 0.28)', accent: '#F05252' };
  if (c > -3) return { bg: 'rgba(240, 82, 82, 0.22)', border: 'rgba(240, 82, 82, 0.42)', accent: '#FCA5A5' };
  return { bg: 'rgba(240, 82, 82, 0.32)', border: 'rgba(240, 82, 82, 0.58)', accent: '#FCA5A5' };
}

function MarketHeatmap({ items = [] }) {
  const navigate = useNavigate();
  if (!items || items.length === 0) return null;

  return (
    <div style={{ padding: '0.35rem 0.25rem' }}>
      <div style={styles.legendRow}>
        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          Top {items.length} companhias da B3 por valor de mercado
        </span>
        <div style={styles.scale} aria-label="Legenda de variação">
          <span style={{ ...styles.scaleChip, background: 'rgba(240, 82, 82, 0.32)', borderColor: 'rgba(240, 82, 82, 0.5)', color: 'var(--text-primary)' }}>≤ -3%</span>
          <span style={{ ...styles.scaleChip, background: 'rgba(240, 82, 82, 0.14)', borderColor: 'rgba(240, 82, 82, 0.3)', color: 'var(--text-primary)' }}>-1%</span>
          <span style={{ ...styles.scaleChip, background: 'rgba(148, 163, 184, 0.14)', borderColor: 'rgba(148, 163, 184, 0.28)', color: 'var(--text-primary)' }}>0%</span>
          <span style={{ ...styles.scaleChip, background: 'rgba(16, 185, 129, 0.14)', borderColor: 'rgba(16, 185, 129, 0.3)', color: 'var(--text-primary)' }}>+1%</span>
          <span style={{ ...styles.scaleChip, background: 'rgba(16, 185, 129, 0.30)', borderColor: 'rgba(16, 185, 129, 0.5)', color: 'var(--text-primary)' }}>≥ +3%</span>
        </div>
      </div>

      <div className="heatmap-grid">
        {items.map((item, idx) => {
          const ch = item.change ?? 0;
          const isBig = idx < 3;
          const tone = tileColors(ch);
          return (
            <div
              key={item.symbol}
              role="button"
              tabIndex={0}
              className={`heatmap-tile ${isBig ? 'heatmap-tile-lg' : ''}`}
              style={{
                background: tone.bg,
                borderColor: tone.border,
                color: 'var(--text-primary)',
              }}
              onClick={() => navigate(`/acoes/${item.symbol}`)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate(`/acoes/${item.symbol}`);
                }
              }}
              aria-label={`Analisar ${item.symbol}, variação ${fmtPct(ch)}`}
              title={`${item.symbol} — ${item.name} (${fmtPct(ch)})`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
                <strong className="mono" style={{ fontSize: isBig ? '1rem' : '0.88rem', color: 'var(--text-primary)' }}>
                  {item.symbol}
                </strong>
                <span className="num" style={{ fontSize: isBig ? '0.9rem' : '0.78rem', fontWeight: 800, color: ch > 0 ? 'var(--positive)' : ch < 0 ? 'var(--negative)' : 'var(--text-secondary)' }}>
                  {fmtPct(ch)}
                </span>
              </div>
              <div style={styles.tileFooter}>
                <span style={styles.tileName}>{item.name}</span>
                <span className="num" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  {item.price != null ? fmtBrl(item.price) : '—'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const styles = {
  legendRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '0.5rem',
    marginBottom: '0.85rem',
  },
  scale: { display: 'flex', gap: '0.28rem', alignItems: 'center', flexWrap: 'wrap' },
  scaleChip: {
    fontSize: '0.66rem',
    fontWeight: 700,
    fontFamily: 'var(--font-mono)',
    padding: '0.15rem 0.42rem',
    borderRadius: '4px',
    border: '1px solid transparent',
  },
  tileFooter: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: '0.4rem',
    marginTop: '0.5rem',
  },
  tileName: {
    fontSize: '0.68rem',
    color: 'var(--text-muted)',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
};

export default MarketHeatmap;
