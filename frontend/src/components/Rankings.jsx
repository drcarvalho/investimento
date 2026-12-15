import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BuildingIcon,
  TrendingUpIcon,
  TrendingDownIcon,
  BarChartIcon,
  StarIcon,
} from './Icons';
import { useWatchlist } from '../hooks/useWatchlist';
import StockLogo from './StockLogo';
import { fmtBrl, fmtPct, fmtVol } from '../utils/format';

function RankingCard({ title, badge, icon, items = [], valueColor }) {
  const navigate = useNavigate();
  const { isStarred, toggle } = useWatchlist();

  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={styles.headerIcon}>{icon}</span>
          <h3 className="card-header-title">{title}</h3>
        </div>
        {badge && (
          <span className="pill pill-neutral mono" style={{ fontSize: '0.64rem', padding: '0.12rem 0.45rem' }}>
            {badge}
          </span>
        )}
      </div>

      <div>
        {items.length === 0 ? (
          <div style={styles.empty}>Sem dados disponíveis no momento</div>
        ) : (
          items.map((item, idx) => {
            const rank = item.rank ?? idx + 1;
            const color = valueColor ? valueColor(item) : 'var(--text-primary)';
            const displayValue =
              item.value !== undefined
                ? item.value
                : typeof item.change === 'number'
                ? fmtPct(item.change, 2, { signed: true })
                : '—';
            const starred = isStarred(item.symbol);

            return (
              <div
                key={`${item.symbol}-${rank}`}
                role="button"
                tabIndex={0}
                className="ranking-row"
                onClick={() => navigate(`/acoes/${item.symbol}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(`/acoes/${item.symbol}`);
                  }
                }}
                title={`Analisar ${item.symbol}`}
              >
                <span className="mono" style={styles.rankIndex}>
                  {String(rank).padStart(2, '0')}
                </span>
                <StockLogo src={item.logo} symbol={item.symbol} size={30} radius={7} />
                <div style={styles.info}>
                  <span style={styles.symbol} className="mono">{item.symbol}</span>
                  <span style={styles.name}>
                    {item.name}
                    {item.volume > 0 ? ` · Vol ${fmtVol(item.volume)}` : ''}
                  </span>
                </div>
                <div style={styles.rightCol}>
                  <div className="num" style={{ ...styles.value, color }}>
                    {displayValue}
                  </div>
                  {typeof item.price === 'number' && (
                    <div className="num" style={styles.subPrice}>
                      {fmtBrl(item.price)}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className={`star-btn ${starred ? 'starred' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(item.symbol);
                  }}
                  title={starred ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
                  aria-label={starred ? `Remover ${item.symbol} dos favoritos` : `Adicionar ${item.symbol} aos favoritos`}
                  aria-pressed={starred}
                >
                  <StarIcon size={14} filled={starred} />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function Rankings({ data }) {
  if (!data) return null;

  return (
    <section aria-label="Destaques e rankings do pregão">
      <div className="section-heading" style={{ marginTop: '1.5rem' }}>
        <h2 className="section-title">
          <span style={{ color: 'var(--brand)', display: 'flex' }}><BarChartIcon size={17} /></span>
          Panorama de Destaques B3
        </h2>
        <span style={{ fontSize: '0.74rem', color: 'var(--text-subtle)' }}>
          Líderes líquidos do pregão atual
        </span>
      </div>
      <div className="rankings-grid-2col">
        <RankingCard
          title="Maiores Altas do Dia"
          badge="Pregão"
          icon={<TrendingUpIcon size={15} />}
          items={(data.maioresAltas || []).slice(0, 5)}
          valueColor={() => 'var(--positive)'}
        />
        <RankingCard
          title="Maiores Baixas do Dia"
          badge="Pregão"
          icon={<TrendingDownIcon size={15} />}
          items={(data.maioresBaixas || []).slice(0, 5)}
          valueColor={() => 'var(--negative)'}
        />
        <RankingCard
          title="Maior Valor de Mercado"
          badge="Blue Chips"
          icon={<BuildingIcon size={15} />}
          items={(data.valorMercado || []).slice(0, 5)}
        />
        <RankingCard
          title="Maior Volume Negociado"
          badge="Liquidez"
          icon={<BarChartIcon size={15} />}
          items={(data.maioresVolumes || []).slice(0, 5)}
        />
      </div>
    </section>
  );
}

const styles = {
  headerIcon: {
    color: 'var(--brand)',
    display: 'inline-flex',
    alignItems: 'center',
  },
  empty: {
    padding: '1.5rem',
    textAlign: 'center',
    color: 'var(--text-muted)',
    fontSize: '0.84rem',
  },
  rankIndex: {
    width: '22px',
    fontSize: '0.72rem',
    fontWeight: 700,
    color: 'var(--text-subtle)',
    flexShrink: 0,
  },
  info: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minWidth: 0,
  },
  symbol: {
    fontWeight: 700,
    fontSize: '0.86rem',
    color: 'var(--text-primary)',
  },
  name: {
    fontSize: '0.71rem',
    color: 'var(--text-muted)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  rightCol: {
    textAlign: 'right',
    whiteSpace: 'nowrap',
  },
  value: {
    fontWeight: 700,
    fontSize: '0.84rem',
  },
  subPrice: {
    fontSize: '0.7rem',
    color: 'var(--text-subtle)',
  },
};

export default Rankings;
