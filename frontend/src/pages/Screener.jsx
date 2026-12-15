import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ScaleIcon, StarIcon, XIcon, RefreshIcon, DownloadIcon, FilterIcon } from '../components/Icons';
import ViabilityBadge from '../components/ViabilityBadge';
import { showToast } from '../components/Toast';
import { useWatchlist } from '../hooks/useWatchlist';
import { apiFetch } from '../api';
import { escapeCsvCell } from '../utils/security';
import StockLogo from '../components/StockLogo';

const FILTER_STORAGE_KEY = 'investanalytics_saved_screener_v1';

function fmt(v, dec = 2, suffix = '') {
  if (v === null || v === undefined || isNaN(v)) return '—';
  return `${Number(v).toFixed(dec).replace('.', ',')}${suffix}`;
}

function Screener() {
  const navigate = useNavigate();
  const { isStarred, toggle } = useWatchlist();
  const [stocks, setStocks] = React.useState([]);
  const [sectors, setSectors] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);

  const [query, setQuery] = React.useState('');
  const [sector, setSector] = React.useState('Todos');
  const [viability, setViability] = React.useState('Todos');
  const [minDy, setMinDy] = React.useState('');
  const [maxPl, setMaxPl] = React.useState('');
  const [minRoe, setMinRoe] = React.useState('');
  const [maxPvp, setMaxPvp] = React.useState('');
  const [onlyStarred, setOnlyStarred] = React.useState(false);
  const [activePreset, setActivePreset] = React.useState('');

  const [sortKey, setSortKey] = React.useState('dy');
  const [sortDir, setSortDir] = React.useState('desc');
  const [selected, setSelected] = React.useState([]);
  const [visibleLimit, setVisibleLimit] = React.useState(30);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [compact, setCompact] = React.useState(() => {
    try {
      return localStorage.getItem('investanalytics_screener_density') === 'compact';
    } catch {
      return false;
    }
  });

  const toggleDensity = () => {
    setCompact((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('investanalytics_screener_density', next ? 'compact' : 'comfortable');
      } catch {}
      return next;
    });
  };

  const loadScreener = React.useCallback(() => {
    setLoading(true);
    setError(null);
    apiFetch('/api/indicators')
      .then((json) => {
        setStocks(json.stocks || []);
        setSectors(json.sectors || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  React.useEffect(() => {
    loadScreener();
  }, [loadScreener]);

  const clearFilters = () => {
    setQuery('');
    setSector('Todos');
    setViability('Todos');
    setMinDy('');
    setMaxPl('');
    setMinRoe('');
    setMaxPvp('');
    setOnlyStarred(false);
    setActivePreset('');
  };

  const saveCurrentFilter = () => {
    const payload = { query, sector, viability, minDy, maxPl, minRoe, maxPvp, onlyStarred };
    localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(payload));
    showToast('Filtro salvo no navegador!', 'success');
  };

  const loadSavedFilter = () => {
    try {
      const raw = localStorage.getItem(FILTER_STORAGE_KEY);
      if (!raw) {
        showToast('Nenhum filtro salvo ainda.', 'info');
        return;
      }
      const f = JSON.parse(raw);
      setQuery(f.query || '');
      setSector(f.sector || 'Todos');
      setViability(f.viability || 'Todos');
      setMinDy(f.minDy || '');
      setMaxPl(f.maxPl || '');
      setMinRoe(f.minRoe || '');
      setMaxPvp(f.maxPvp || '');
      setOnlyStarred(Boolean(f.onlyStarred));
      setActivePreset('salvo');
      showToast('Filtro salvo aplicado!', 'info');
    } catch {
      showToast('Erro ao carregar filtro salvo.', 'error');
    }
  };

  const applyPreset = (preset) => {
    if (activePreset === preset) {
      clearFilters();
      return;
    }
    clearFilters();
    setActivePreset(preset);
    if (preset === 'dividendos') {
      setMinDy('6');
      setSortKey('dy');
      setSortDir('desc');
    } else if (preset === 'qualidade') {
      setMinRoe('15');
      setSortKey('roe');
      setSortDir('desc');
    } else if (preset === 'baratas') {
      setMaxPl('10');
      setMaxPvp('1.5');
      setSortKey('pl');
      setSortDir('asc');
    } else if (preset === 'atrativas') {
      setViability('azulim');
      setSortKey('score');
      setSortDir('desc');
    } else if (preset === 'favoritos') {
      setOnlyStarred(true);
    }
  };

  const toggleSelect = (symbol) => {
    setSelected((prev) => {
      if (prev.includes(symbol)) return prev.filter((s) => s !== symbol);
      if (prev.length >= 5) return prev;
      return [...prev, symbol];
    });
  };

  React.useEffect(() => {
    setVisibleLimit(30);
  }, [query, sector, viability, minDy, maxPl, minRoe, maxPvp, onlyStarred]);

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'pl' || key === 'pvp' || key === 'symbol' ? 'asc' : 'desc');
    }
  };

  const filtered = React.useMemo(() => {
    return stocks
      .filter((s) => {
        if (onlyStarred && !isStarred(s.symbol)) return false;
        if (query.trim()) {
          const t = query.trim().toUpperCase();
          if (!s.symbol.includes(t) && !s.name.toUpperCase().includes(t)) return false;
        }
        if (sector !== 'Todos' && s.sector !== sector) return false;
        if (viability !== 'Todos' && s.viability?.status !== viability) return false;
        if (minDy !== '' && (s.valuation?.dividendYield ?? -Infinity) < parseFloat(minDy)) return false;
        if (maxPl !== '' && (s.valuation?.pl == null || s.valuation.pl <= 0 || s.valuation.pl > parseFloat(maxPl))) return false;
        if (minRoe !== '' && (s.rentabilidade?.roe ?? -Infinity) < parseFloat(minRoe)) return false;
        if (maxPvp !== '' && (s.valuation?.pvp == null || s.valuation.pvp > parseFloat(maxPvp))) return false;
        return true;
      })
      .sort((a, b) => {
        const getVal = (item) => {
          switch (sortKey) {
            case 'symbol': return item.symbol;
            case 'price': return item.price ?? -Infinity;
            case 'change': return item.change ?? -Infinity;
            case 'pl': return item.valuation?.pl ?? (sortDir === 'asc' ? Infinity : -Infinity);
            case 'pvp': return item.valuation?.pvp ?? (sortDir === 'asc' ? Infinity : -Infinity);
            case 'dy': return item.valuation?.dividendYield ?? -Infinity;
            case 'roe': return item.rentabilidade?.roe ?? -Infinity;
            case 'margem': return item.rentabilidade?.margemLiquida ?? -Infinity;
            case 'graham': return item.fairValue?.grahamUpside ?? -Infinity;
            case 'score': return item.viability?.score ?? -Infinity;
            default: return 0;
          }
        };
        const va = getVal(a);
        const vb = getVal(b);
        if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
        return sortDir === 'asc' ? va - vb : vb - va;
      });
  }, [stocks, query, sector, viability, minDy, maxPl, minRoe, maxPvp, onlyStarred, isStarred, sortKey, sortDir]);

  const exportCsv = () => {
    const headers = ['Ticker', 'Empresa', 'Setor', 'Cotacao', 'VarDia%', 'PL', 'PVP', 'DY%', 'ROE%', 'MargemLiq%', 'Graham', 'Viabilidade', 'Score'];
    const rows = filtered.map((s) =>
      [
        s.symbol,
        s.name || '',
        s.sector || '',
        s.price ?? '',
        s.change ?? '',
        s.valuation?.pl ?? '',
        s.valuation?.pvp ?? '',
        s.valuation?.dividendYield ?? '',
        s.rentabilidade?.roe ?? '',
        s.rentabilidade?.margemLiquida ?? '',
        s.fairValue?.grahamPrice ?? '',
        s.viability?.label ?? '',
        s.viability?.score ?? '',
      ].map(escapeCsvCell)
    );
    const csv = [headers.map(escapeCsvCell).join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `screening-b3-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exportado ${filtered.length} ações em CSV.`, 'success');
  };

  const sortArrow = (k) => (sortKey === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : '');
  const hasFilters = query || sector !== 'Todos' || viability !== 'Todos' || minDy || maxPl || minRoe || maxPvp || onlyStarred;
  const activeAdvancedFilterCount = [sector !== 'Todos', viability !== 'Todos', minDy, maxPl, minRoe, maxPvp].filter(Boolean).length;

  return (
    <div>
      <div style={styles.headerRow}>
        <div>
          <span className="page-eyebrow">B3 · Filtro Fundamentalista</span>
          <h1 style={styles.title}>Filtro de Ações</h1>
          <p style={styles.subtitle}>
            Filtre empresas listadas por P/L, P/VP, dividendos, rentabilidade e margem de segurança.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={saveCurrentFilter}>
            Salvar filtro
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadSavedFilter}>
            Carregar salvo
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={exportCsv} disabled={filtered.length === 0}>
            <DownloadIcon size={14} /> Exportar CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <span>Erro ao carregar screening: {typeof error === 'object' ? (error?.message || JSON.stringify(error)) : String(error)}</span>
          <button type="button" className="btn btn-primary btn-sm" onClick={loadScreener}>
            <RefreshIcon size={14} /> Tentar novamente
          </button>
        </div>
      )}

      {/* Quick Presets */}
      <div className="mobile-hscroll" style={styles.presetsRow}>
        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>Estratégias:</span>
        <button type="button" onClick={() => applyPreset('atrativas')} className={`chip-btn ${activePreset === 'atrativas' ? 'active' : ''}`}>
          Selo Atrativa
        </button>
        <button type="button" onClick={() => applyPreset('dividendos')} className={`chip-btn ${activePreset === 'dividendos' ? 'active' : ''}`}>
          Dividendos (DY ≥ 6%)
        </button>
        <button type="button" onClick={() => applyPreset('baratas')} className={`chip-btn ${activePreset === 'baratas' ? 'active' : ''}`}>
          Descontadas (P/L ≤ 10 & P/VP ≤ 1,5)
        </button>
        <button type="button" onClick={() => applyPreset('qualidade')} className={`chip-btn ${activePreset === 'qualidade' ? 'active' : ''}`}>
          Alta Rentabilidade (ROE ≥ 15%)
        </button>
        <button type="button" onClick={() => applyPreset('favoritos')} className={`chip-btn ${activePreset === 'favoritos' ? 'active' : ''}`}>
          <StarIcon size={13} filled={activePreset === 'favoritos'} /> Favoritos
        </button>
        {hasFilters && (
          <button type="button" onClick={clearFilters} className="btn btn-danger-soft btn-sm">
            <XIcon size={13} /> Limpar
          </button>
        )}
      </div>

      {/* Compact Filter Bar + Collapsible Advanced Filters */}
      <div className="card" style={styles.filterCard}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ ...styles.field, flex: '1 1 240px' }}>
              <label htmlFor="scr-query" style={styles.label}>Ticker / Empresa</label>
              <input id="scr-query" type="search" inputMode="search" value={query} onChange={(e) => { setQuery(e.target.value); setActivePreset(''); }} placeholder="Ex: PETR4, Banco..." className="field-input" />
            </div>
            <div style={{ ...styles.field, flex: '1 1 200px', maxWidth: 260 }}>
              <label htmlFor="scr-sector" style={styles.label}>Setor</label>
              <select id="scr-sector" value={sector} onChange={(e) => { setSector(e.target.value); setActivePreset(''); }} className="field-input">
                <option value="Todos">Todos os setores</option>
                {sectors.map((sec) => (
                  <option key={sec} value={sec}>{sec}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className={`btn ${filtersOpen || activeAdvancedFilterCount > 0 ? 'btn-secondary' : 'btn-ghost'}`}
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              style={{ minHeight: 38 }}
            >
              <span>
                Filtros avançados{activeAdvancedFilterCount > 0 ? ` (${activeAdvancedFilterCount})` : ''}
              </span>
              <span aria-hidden="true" style={{ fontSize: '0.7rem' }}>{filtersOpen ? '▲' : '▼'}</span>
            </button>
          </div>

          {filtersOpen && (
            <div style={styles.filterGrid}>
              <div style={styles.field}>
                <label htmlFor="scr-viability" style={styles.label}>Viabilidade</label>
                <select id="scr-viability" value={viability} onChange={(e) => { setViability(e.target.value); setActivePreset(''); }} className="field-input">
                  <option value="Todos">Todos os selos</option>
                  <option value="azulim">Atrativa</option>
                  <option value="viavel">Viável</option>
                  <option value="atencao">Requer atenção</option>
                  <option value="risco">Alto risco</option>
                </select>
              </div>
              <div style={styles.field}>
                <label htmlFor="scr-min-dy" style={styles.label}>DY Mínimo (%)</label>
                <input id="scr-min-dy" type="number" inputMode="decimal" step="0.5" value={minDy} onChange={(e) => { setMinDy(e.target.value); setActivePreset(''); }} placeholder="Ex: 6" className="field-input" />
              </div>
              <div style={styles.field}>
                <label htmlFor="scr-max-pl" style={styles.label}>P/L Máximo</label>
                <input id="scr-max-pl" type="number" inputMode="decimal" step="1" value={maxPl} onChange={(e) => { setMaxPl(e.target.value); setActivePreset(''); }} placeholder="Ex: 15" className="field-input" />
              </div>
              <div style={styles.field}>
                <label htmlFor="scr-min-roe" style={styles.label}>ROE Mínimo (%)</label>
                <input id="scr-min-roe" type="number" inputMode="decimal" step="1" value={minRoe} onChange={(e) => { setMinRoe(e.target.value); setActivePreset(''); }} placeholder="Ex: 15" className="field-input" />
              </div>
              <div style={styles.field}>
                <label htmlFor="scr-max-pvp" style={styles.label}>P/VP Máximo</label>
                <input id="scr-max-pvp" type="number" inputMode="decimal" step="0.1" value={maxPvp} onChange={(e) => { setMaxPvp(e.target.value); setActivePreset(''); }} placeholder="Ex: 2" className="field-input" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Results Table with Sticky Ticker Column */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={styles.tableMeta}>
          <span>
            Exibindo <strong className="num">{filtered.length}</strong> de <span className="num">{stocks.length}</span> ações
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-subtle)' }}>
              Selecione 2 a 5 empresas para comparar
            </span>
            <div className="segmented-tabs desktop-only-inline" role="group" aria-label="Densidade das linhas">
              <button
                type="button"
                className={`segmented-tab ${compact ? 'active' : ''}`}
                onClick={() => { if (!compact) toggleDensity(); }}
              >
                Compacta
              </button>
              <button
                type="button"
                className={`segmented-tab ${!compact ? 'active' : ''}`}
                onClick={() => { if (compact) toggleDensity(); }}
              >
                Confortável
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skeleton" style={{ height: 42, width: '100%' }} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <span className="empty-state-icon" aria-hidden="true">
              {onlyStarred ? <StarIcon size={20} /> : <FilterIcon size={20} />}
            </span>
            <h2 className="empty-state-title">
              {onlyStarred ? 'Nenhum favorito cadastrado' : 'Nenhuma ação encontrada'}
            </h2>
            <p className="empty-state-desc">
              {onlyStarred
                ? 'Você ainda não favoritou nenhuma empresa. Clique na estrela em qualquer ação para acompanhar seus favoritos aqui.'
                : 'Nenhuma empresa corresponde aos filtros selecionados. Ajuste os critérios ou limpe os filtros.'}
            </p>
            {hasFilters && (
              <button type="button" className="btn btn-ghost" onClick={clearFilters}>
                <XIcon size={14} /> Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <>
          <div className="mobile-cards-list">
            {filtered.slice(0, visibleLimit).map((s) => {
              const isPos = (s.change ?? 0) >= 0;
              const gUpside = s.fairValue?.grahamUpside;
              const isChecked = selected.includes(s.symbol);
              const starred = isStarred(s.symbol);
              return (
                <div
                  key={`m-${s.symbol}`}
                  className={`mobile-asset-card is-clickable ${isChecked ? 'row-selected' : ''}`}
                  onClick={() => navigate(`/acoes/${s.symbol}`)}
                >
                  <div className="mobile-asset-top">
                    <div className="mobile-asset-id">
                      <button
                        type="button"
                        className={`star-btn ${starred ? 'starred' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggle(s.symbol);
                        }}
                        aria-label={starred ? `Remover ${s.symbol} dos favoritos` : `Adicionar ${s.symbol} aos favoritos`}
                      >
                        <StarIcon size={15} filled={starred} />
                      </button>
                      <StockLogo src={s.logo} symbol={s.symbol} size={32} radius={7} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-primary)' }} className="mono">
                          {s.symbol}
                        </div>
                        <div className="mobile-asset-name">{s.name}</div>
                      </div>
                    </div>
                    <div className="mobile-asset-price">
                      <div className="num" style={{ fontWeight: 800, fontSize: '0.94rem' }}>R$ {fmt(s.price)}</div>
                      <div className="num" style={{ fontSize: '0.75rem', fontWeight: 700, color: isPos ? 'var(--positive)' : 'var(--negative)' }}>
                        {s.change != null ? `${isPos ? '+' : ''}${fmt(s.change, 2, '%')}` : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="mobile-asset-metrics">
                    <div className="mobile-metric-cell">
                      <span className="mobile-metric-label">P/L</span>
                      <span className="mobile-metric-val">{fmt(s.valuation?.pl)}</span>
                    </div>
                    <div className="mobile-metric-cell">
                      <span className="mobile-metric-label">P/VP</span>
                      <span className="mobile-metric-val">{fmt(s.valuation?.pvp)}</span>
                    </div>
                    <div className="mobile-metric-cell">
                      <span className="mobile-metric-label">DY</span>
                      <span className="mobile-metric-val" style={{ color: (s.valuation?.dividendYield ?? 0) >= 6 ? 'var(--positive)' : 'var(--text-primary)' }}>
                        {fmt(s.valuation?.dividendYield, 2, '%')}
                      </span>
                    </div>
                    <div className="mobile-metric-cell">
                      <span className="mobile-metric-label">ROE</span>
                      <span className="mobile-metric-val" style={{ color: (s.rentabilidade?.roe ?? 0) >= 15 ? 'var(--positive)' : 'var(--text-primary)' }}>
                        {fmt(s.rentabilidade?.roe, 1, '%')}
                      </span>
                    </div>
                  </div>

                  <div className="mobile-asset-footer">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <ViabilityBadge viability={s.viability} />
                      {gUpside != null && (
                        <span className={`pill num ${gUpside >= 0 ? 'pill-pos' : 'pill-neg'}`} style={{ fontSize: '0.68rem' }}>
                          Graham {gUpside >= 0 ? '+' : ''}{fmt(gUpside, 0, '%')}
                        </span>
                      )}
                    </div>
                    <label
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', fontWeight: 600, color: isChecked ? 'var(--brand)' : 'var(--text-muted)', padding: '0.25rem 0.45rem', cursor: 'pointer' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelect(s.symbol)}
                        disabled={!isChecked && selected.length >= 5}
                        style={{ width: 18, height: 18, accentColor: 'var(--brand)' }}
                      />
                      <span>Comparar</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
            <table className={`data-table ${compact ? 'compact' : ''}`} style={{ minWidth: '940px' }}>
              <thead>
                <tr>
                  <th className="sticky-col" style={{ minWidth: 205 }}>
                    <button type="button" className="sortable-col" onClick={() => handleSort('symbol')} aria-label="Ordenar por ativo">
                      Ativo{sortArrow('symbol')}
                    </button>
                  </th>
                  <th style={{ textAlign: 'center', width: 42 }} title="Selecionar para comparar">
                    <ScaleIcon size={14} />
                  </th>
                  {[
                    ['price', 'Cotação', 'right'], ['change', 'Dia', 'right'], ['pl', 'P/L', 'right'],
                    ['pvp', 'P/VP', 'right'], ['dy', 'DY', 'right'], ['roe', 'ROE', 'right'],
                    ['margem', 'M. Líq.', 'right'], ['graham', 'Graham', 'right'], ['score', 'Viabilidade', 'center'],
                  ].map(([key, label, align]) => (
                    <th key={key} style={{ textAlign: align }}>
                      <button type="button" className="sortable-col" style={{ justifyContent: align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start' }} onClick={() => handleSort(key)} aria-label={`Ordenar por ${label}`}>
                        {label}{sortArrow(key)}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, visibleLimit).map((s) => {
                  const isPos = (s.change ?? 0) >= 0;
                  const gUpside = s.fairValue?.grahamUpside;
                  const isChecked = selected.includes(s.symbol);
                  const starred = isStarred(s.symbol);

                  return (
                    <tr key={s.symbol} className={isChecked ? 'row-selected' : undefined}>
                      <td className="sticky-col">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                          <button
                            type="button"
                            className={`star-btn ${starred ? 'starred' : ''}`}
                            onClick={() => toggle(s.symbol)}
                            title={starred ? 'Remover favorito' : 'Favoritar'}
                            aria-label={starred ? `Remover ${s.symbol} dos favoritos` : `Adicionar ${s.symbol} aos favoritos`}
                          >
                            <StarIcon size={14} filled={starred} />
                          </button>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                            <StockLogo src={s.logo} symbol={s.symbol} size={30} radius={7} />
                            <div style={{ minWidth: 0 }}>
                              <Link to={`/acoes/${s.symbol}`} className="ticker-link">
                                {s.symbol}
                              </Link>
                              <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 120 }}>
                                {s.name}
                              </div>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelect(s.symbol)}
                          disabled={!isChecked && selected.length >= 5}
                          aria-label={`Selecionar ${s.symbol} para comparação`}
                          style={{ cursor: 'pointer', accentColor: 'var(--brand)' }}
                        />
                      </td>
                      <td className="num" style={{ textAlign: 'right', fontWeight: 700 }}>
                        R$ {fmt(s.price)}
                      </td>
                      <td className="num" style={{ textAlign: 'right', fontWeight: 700, color: isPos ? 'var(--positive)' : 'var(--negative)' }}>
                        {s.change != null ? `${isPos ? '+' : ''}${fmt(s.change, 2, '%')}` : '—'}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>{fmt(s.valuation?.pl)}</td>
                      <td className="num" style={{ textAlign: 'right' }}>{fmt(s.valuation?.pvp)}</td>
                      <td className="num" style={{ textAlign: 'right', fontWeight: 700, color: (s.valuation?.dividendYield ?? 0) >= 6 ? 'var(--positive)' : 'var(--text-primary)' }}>
                        {fmt(s.valuation?.dividendYield, 2, '%')}
                      </td>
                      <td className="num" style={{ textAlign: 'right', fontWeight: 600, color: (s.rentabilidade?.roe ?? 0) >= 15 ? 'var(--positive)' : 'var(--text-primary)' }}>
                        {fmt(s.rentabilidade?.roe, 1, '%')}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>{fmt(s.rentabilidade?.margemLiquida, 1, '%')}</td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        {s.fairValue?.grahamPrice ? (
                          <div>
                            <div style={{ fontWeight: 600 }}>R$ {fmt(s.fairValue.grahamPrice)}</div>
                            {gUpside != null && (
                              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: gUpside >= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                                {gUpside >= 0 ? '+' : ''}{fmt(gUpside, 0, '%')}
                              </div>
                            )}
                          </div>
                        ) : '—'}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <ViabilityBadge viability={s.viability} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filtered.length > visibleLimit && (
            <div className="table-footer-bar">
              <span>
                Exibindo <strong className="num">{visibleLimit}</strong> de <strong className="num">{filtered.length}</strong> empresas filtradas
              </span>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ fontSize: '0.78rem', padding: '0.35rem 0.85rem' }}
                onClick={() => setVisibleLimit((v) => v + 30)}
              >
                Mostrar mais ({Math.min(30, filtered.length - visibleLimit)})
              </button>
            </div>
          )}
          </>
        )}
      </div>

      {/* Floating Compare Pill Bar */}
      {selected.length >= 2 && (
        <div className="floating-bar">
          <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>
            <strong className="mono">{selected.join(' · ')}</strong> ({selected.length}/5)
          </span>
          <button
            type="button"
            className="btn btn-emerald"
            style={{ padding: '0.42rem 0.95rem', fontSize: '0.82rem', borderRadius: '999px' }}
            onClick={() => navigate(`/comparar?tickers=${selected.join(',')}`)}
          >
            <ScaleIcon size={14} /> Comparar agora
          </button>
          <button
            type="button"
            style={{ background: 'none', border: 'none', color: 'var(--text-on-tooltip)', opacity: 0.72, cursor: 'pointer', display: 'flex' }}
            onClick={() => setSelected([])}
            title="Limpar seleção"
            aria-label="Limpar ativos selecionados para comparação"
          >
            <XIcon size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

const styles = {
  headerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '1rem',
    marginBottom: '1rem',
  },
  title: {
    margin: '0 0 0.25rem 0',
    fontSize: '1.45rem',
    fontWeight: 800,
    color: 'var(--text-primary)',
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    letterSpacing: '-0.02em',
  },
  subtitle: { margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' },
  presetsRow: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '1rem' },
  filterCard: { padding: '1.1rem', marginBottom: '1.25rem' },
  filterGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '0.85rem' },
  field: { display: 'flex', flexDirection: 'column', gap: '0.3rem' },
  label: { fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' },
  tableMeta: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '0.5rem',
    padding: '0.9rem 1.1rem',
    borderBottom: '1px solid var(--border-subtle)',
    fontSize: '0.84rem',
    color: 'var(--text-secondary)',
  },
};

export default Screener;
