import { useNavigate } from 'react-router-dom';
import { fmtBrl, fmtPct } from '../utils/format';

function tileColors(change) {
  const c = change ?? 0;
  const mix = (token, pct) => `color-mix(in srgb, var(${token}) ${pct}%, transparent)`;
  if (c >= 3) return { bg: mix('--positive-bright', 30), border: mix('--positive-bright', 55) };
  if (c >= 1.2) return { bg: mix('--positive-bright', 21), border: mix('--positive-bright', 40) };
  if (c > 0) return { bg: mix('--positive-bright', 13), border: mix('--positive-bright', 28) };
  if (c === 0) return { bg: mix('--text-muted', 12), border: mix('--text-muted', 26) };
  if (c > -1.2) return { bg: mix('--negative-bright', 13), border: mix('--negative-bright', 28) };
  if (c > -3) return { bg: mix('--negative-bright', 22), border: mix('--negative-bright', 42) };
  return { bg: mix('--negative-bright', 32), border: mix('--negative-bright', 58) };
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
          <span style={{ ...styles.scaleChip, background: 'color-mix(in srgb, var(--negative-bright) 32%, transparent)', borderColor: 'color-mix(in srgb, var(--negative-bright) 50%, transparent)', color: 'var(--text-primary)' }}>≤ -3%</span>
          <span style={{ ...styles.scaleChip, background: 'color-mix(in srgb, var(--negative-bright) 14%, transparent)', borderColor: 'color-mix(in srgb, var(--negative-bright) 30%, transparent)', color: 'var(--text-primary)' }}>-1%</span>
          <span style={{ ...styles.scaleChip, background: 'color-mix(in srgb, var(--text-muted) 14%, transparent)', borderColor: 'color-mix(in srgb, var(--text-muted) 28%, transparent)', color: 'var(--text-primary)' }}>0%</span>
          <span style={{ ...styles.scaleChip, background: 'color-mix(in srgb, var(--positive-bright) 14%, transparent)', borderColor: 'color-mix(in srgb, var(--positive-bright) 30%, transparent)', color: 'var(--text-primary)' }}>+1%</span>
          <span style={{ ...styles.scaleChip, background: 'color-mix(in srgb, var(--positive-bright) 30%, transparent)', borderColor: 'color-mix(in srgb, var(--positive-bright) 50%, transparent)', color: 'var(--text-primary)' }}>≥ +3%</span>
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
                <span className="num" style={{ fontSize: isBig ? '0.9rem' : '0.78rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  {ch > 0 ? '▲ ' : ch < 0 ? '▼ ' : ''}{fmtPct(ch)}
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
