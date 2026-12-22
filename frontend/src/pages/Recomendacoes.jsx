import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChartIcon,
  BookOpenIcon,
  ScaleIcon,
  TrendingUpIcon,
  AlertTriangleIcon,
  CheckIcon,
  TargetIcon,
} from '../components/Icons';
import StockLogo from '../components/StockLogo';
import PageHeader from '../components/ui/PageHeader';
import { ErrorBanner } from '../components/ui/StateBlocks';
import { apiFetch } from '../api';
import { fmtNum } from '../utils/format';

const fmt = fmtNum;

function scoreColor(score) {
  if (score >= 76) return 'var(--positive)';
  if (score >= 62) return 'var(--info)';
  if (score >= 45) return 'var(--warning)';
  return 'var(--negative)';
}

function classLabel(score) {
  if (score >= 76) return 'Fundamentos fortes';
  if (score >= 62) return 'Equilibrada';
  if (score >= 45) return 'Atenção';
  return 'Alto risco';
}

/* Tooltip educativo — aprende sobre cada indicador */
const METRIC_TIPS = {
  pl: {
    label: 'P/L',
    desc: 'Anos de lucro que pagam o preço. Menor (acima de 0) = mais barato.',
    good: (v) => v > 0 && v <= 12,
  },
  pvp: {
    label: 'P/VP',
    desc: 'Preço vs. patrimônio contábil. Abaixo de 1 sugere desconto.',
    good: (v) => v > 0 && v <= 1.5,
  },
  dy: {
    label: 'DY',
    desc: 'Dividendos dos últimos 12 meses sobre o preço.',
    good: (v) => v >= 6,
  },
  roe: {
    label: 'ROE',
    desc: 'Lucro sobre o capital dos acionistas.',
    good: (v) => v >= 15,
  },
  divLiqEbitda: {
    label: 'Dív/EBITDA',
    desc: 'Anos de geração operacional para pagar a dívida líquida.',
    good: (v) => v != null && v <= 2.5,
  },
};

function MetricPill({ tipKey, value, suffix = '' }) {
  const tip = METRIC_TIPS[tipKey];
  if (!tip || value == null || isNaN(value)) return null;
  const isGood = tip.good(value);
  return (
    <span
      className={`pill ${isGood ? 'pill-pos' : 'pill-neutral'}`}
      title={tip.desc}
      style={{ cursor: 'help', fontSize: '0.74rem' }}
    >
      {tip.label}: {fmt(value, tipKey === 'dy' || tipKey === 'roe' ? 1 : 2)}{suffix}
    </span>
  );
}

function Recomendacoes({ embedded = false }) {
  const navigate = useNavigate();
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [expanded, setExpanded] = React.useState(null);
  const [expandedProj, setExpandedProj] = React.useState(null);

  React.useEffect(() => {
    setLoading(true);
    setError(null);
    apiFetch('/api/intelligence/top-picks')
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  const picks = data?.picks || [];

  return (
    <div>
      <PageHeader embedded={embedded}
        title="Destaques"
        subtitle="As 10 maiores pontuações do modelo, com cenários."
        actions={(
          <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/inteligencia?tab=cenarios')}>
            <TrendingUpIcon size={14} /> Ver cenários
          </button>
        )}
      />

      {/* Disclaimer educativo */}
      <div className="card disclaimer-banner disclaimer-banner-warn" style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
        <span className="icon-badge icon-badge-warn" aria-hidden="true"><AlertTriangleIcon size={14} /></span>
        <div>
          Lista quantitativa para <strong>estudo</strong> — não é recomendação de compra ou venda.
        </div>
      </div>

      {/* Guia rápido de indicadores */}
      <details className="card" style={{ padding: '0.85rem 1.25rem', marginBottom: '1.15rem' }}>
        <summary style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', minHeight: 44 }}>
          <BookOpenIcon size={16} /> Como ler os indicadores
        </summary>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.65rem' }}>
          {Object.values(METRIC_TIPS).map((tip) => (
            <div key={tip.label} style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              <strong style={{ color: 'var(--text-primary)' }}>{tip.label}:</strong> {tip.desc}
            </div>
          ))}
        </div>
      </details>

      <ErrorBanner message={error ? `Não foi possível carregar: ${error}` : null} />

      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {[1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton" style={{ height: 120 }} />)}
        </div>
      ) : picks.length === 0 ? (
        <div className="card" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          Nenhum destaque agora. Volte após a próxima atualização.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {picks.map((item, idx) => (
            <div key={item.symbol} className="card" style={{ padding: '1.25rem 1.4rem', transition: 'box-shadow 0.2s' }}>
              {/* Top Row: Rank + Info + Score */}
              <div style={styles.cardTop}>
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}
                  onClick={() => navigate(`/acoes/${item.symbol}`)}
                >
                  <span className={`rank-medal ${idx === 0 ? 'rank-1' : idx === 1 ? 'rank-2' : idx === 2 ? 'rank-3' : 'rank-other'}`}>
                    {idx + 1}
                  </span>
                  <StockLogo src={item.logo} symbol={item.symbol} size={44} radius={10} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.1rem', color: 'var(--text-primary)' }}>{item.symbol}</strong>
                      <span className="pill pill-brand" style={{ fontSize: '0.7rem' }}>{item.sector}</span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{item.name}</div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1.1rem', flexWrap: 'wrap' }}>
                  {item.price != null && (
                    <div style={{ textAlign: 'right' }}>
                      <div className="num" style={{ fontWeight: 800, fontSize: '1.05rem' }}>R$ {fmt(item.price)}</div>
                      {item.change != null && (
                        <div className="num" style={{ fontSize: '0.76rem', fontWeight: 700, color: item.change >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                          {item.change >= 0 ? '+' : ''}{fmt(item.change, 2, '%')}
                        </div>
                      )}
                    </div>
                  )}
                  <div style={{ textAlign: 'right' }}>
                    <div className="num" style={{ fontSize: '1.4rem', fontWeight: 800, color: scoreColor(item.score) }}>
                      {item.score}<span style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>/100</span>
                    </div>
                    <div style={{ fontSize: '0.73rem', fontWeight: 700, color: scoreColor(item.score) }}>
                      {classLabel(item.score)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Metrics Pills — educativo */}
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                <MetricPill tipKey="pl" value={item.metrics?.pl} />
                <MetricPill tipKey="pvp" value={item.metrics?.pvp} />
                <MetricPill tipKey="dy" value={item.metrics?.dy} suffix="%" />
                <MetricPill tipKey="roe" value={item.metrics?.roe} suffix="%" />
                <MetricPill tipKey="divLiqEbitda" value={item.metrics?.dividaLiquidaEbitda} suffix="x" />
              </div>

              {/* Pontos fortes / riscos — sempre visíveis */}
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.65rem' }}>
                {(item.positives || []).slice(0, 3).map((pos, i) => (
                  <span key={`p-${i}`} className="pill pill-pos" style={{ fontSize: '0.72rem' }}>
                    <CheckIcon size={11} /> {pos}
                  </span>
                ))}
                {(item.risks || []).slice(0, 2).map((rk, i) => (
                  <span key={`r-${i}`} className="pill pill-neg" style={{ fontSize: '0.72rem' }}>
                    <AlertTriangleIcon size={11} /> {rk}
                  </span>
                ))}
              </div>

              {/* Expandir para explicação educativa / projeções */}
              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.7rem' }}>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-ghost"
                    style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem' }}
                    onClick={() => setExpanded(expanded === item.symbol ? null : item.symbol)}
                  >
                    <BookOpenIcon size={13} /> {expanded === item.symbol ? 'Fechar' : 'Por que se destaca?'}
                  </button>
                  {item.projections && (
                    <button
                      className="btn btn-ghost"
                      style={{ fontSize: '0.78rem', padding: '0.3rem 0.6rem', color: 'var(--brand-text)' }}
                      onClick={() => setExpandedProj(expandedProj === item.symbol ? null : item.symbol)}
                    >
                      <TrendingUpIcon size={13} /> {expandedProj === item.symbol ? 'Ocultar cenários' : 'Cenários 3M / 6M / 1A'}
                    </button>
                  )}
                </div>

                {expanded === item.symbol && (
                  <div style={styles.learnBox}>
                    <p style={{ margin: '0 0 0.65rem', fontSize: '0.84rem', lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                      {item.explanation}
                    </p>

                    <h4 style={{ margin: '0 0 0.4rem', fontSize: '0.82rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span style={{ color: 'var(--brand-text)', display: 'flex' }}><TargetIcon size={14} /></span>
                      Para estudar
                    </h4>
                    <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      {(item.learningPoints || []).map((point, i) => (
                        <li key={i}>{point}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {expandedProj === item.symbol && item.projections && (
                  <div style={{ marginTop: '0.65rem', padding: '0.85rem 1rem', background: 'var(--bg-surface-subtle)', borderRadius: 8, borderLeft: '3px solid var(--positive)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.55rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <strong style={{ fontSize: '0.84rem', color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span style={{ color: 'var(--positive)', display: 'flex' }}><TrendingUpIcon size={15} /></span>
                        Cenários estimados
                      </strong>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                        Graham + Bazin + ROE + risco
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '0.6rem', marginBottom: '0.6rem' }}>
                      {item.projections.scenarios.map((s) => (
                        <div key={s.horizon} style={{ padding: '0.6rem 0.75rem', background: 'var(--bg-surface)', borderRadius: 6 }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
                            {s.horizon}
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.2rem', textAlign: 'center', fontSize: '0.68rem' }}>
                            <div>
                              <span style={{ color: 'var(--negative)', fontWeight: 700 }}>Pessimista</span>
                              <div className="num" style={{ color: 'var(--negative)', fontWeight: 800 }}>{s.bear.returnPct >= 0 ? '+' : ''}{fmt(s.bear.returnPct, 1)}%</div>
                              <div className="num" style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>R$ {fmt(s.bear.price)}</div>
                            </div>
                            <div>
                              <span style={{ color: 'var(--brand-text)', fontWeight: 700 }}>Base</span>
                              <div className="num" style={{ color: 'var(--brand-text)', fontWeight: 800 }}>{s.base.returnPct >= 0 ? '+' : ''}{fmt(s.base.returnPct, 1)}%</div>
                              <div className="num" style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>R$ {fmt(s.base.price)}</div>
                            </div>
                            <div>
                              <span style={{ color: 'var(--positive)', fontWeight: 700 }}>Otimista</span>
                              <div className="num" style={{ color: 'var(--positive)', fontWeight: 800 }}>{s.bull.returnPct >= 0 ? '+' : ''}{fmt(s.bull.returnPct, 1)}%</div>
                              <div className="num" style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}>R$ {fmt(s.bull.price)}</div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {item.projections.fairValue && (
                      <div style={{ display: 'flex', gap: '0.8rem', fontSize: '0.74rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                        {item.projections.fairValue.graham && (
                          <span>Graham: <strong>R$ {fmt(item.projections.fairValue.graham)}</strong></span>
                        )}
                        {item.projections.fairValue.bazin && (
                          <span>Bazin: <strong>R$ {fmt(item.projections.fairValue.bazin)}</strong></span>
                        )}
                        <span>Média Graham/Bazin: <strong style={{ color: item.projections.fairValue.avgUpside >= 0 ? 'var(--positive)' : 'var(--negative)' }}>{item.projections.fairValue.avgUpside >= 0 ? '+' : ''}{fmt(item.projections.fairValue.avgUpside, 1)}%</strong></span>
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem' }}>
                  <button
                    className="btn btn-primary"
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }}
                    onClick={() => navigate(`/acoes/${item.symbol}`)}
                  >
                    <BarChartIcon size={13} /> Abrir ficha
                  </button>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }}
                    onClick={() => navigate(`/comparar?tickers=${item.symbol}`)}
                  >
                    <ScaleIcon size={13} /> Comparar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}

const styles = {
  headerRow: { marginBottom: '0.9rem' },
  title: { margin: '0 0 0.3rem 0', fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' },
  subtitle: { margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.55 },
  disclaimerBox: {
    padding: '0.8rem 1.1rem',
    marginBottom: '1.1rem',
    fontSize: '0.8rem',
    color: 'var(--text-secondary)',
    borderLeft: '3.5px solid var(--warning)',
    background: 'var(--bg-surface-subtle)',
  },
  cardTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '0.85rem' },
  learnBox: {
    marginTop: '0.65rem',
    padding: '0.9rem 1rem',
    background: 'var(--bg-surface-subtle)',
    borderRadius: '8px',
    borderLeft: '3px solid var(--brand)',
  },
};

export default Recomendacoes;
