const express = require('express');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const router = express.Router();
const db = require('../models/db');
const staticIndicators = require('../data/indicators-static.json');
const { getFullStockList, getFundsList } = require('../services/brapi');
const { normalizeTicker } = require('../utils/validation');
const { withTimeout } = require('../utils/async');
const { timingSafeEqualStr, isLoopbackIp } = require('../middleware/security');

let engineRunning = false;
let lastEngineRunAt = 0;
const ENGINE_COOLDOWN_MS = 30 * 1000;

function parseJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function buildFallbackRankings() {
  const entries = Object.entries(staticIndicators);
  const list = entries.map(([sym, item]) => {
    const val = item.valuation || {};
    const rent = item.rentabilidade || {};
    const endiv = item.endividamento || {};

    let valScore = 0;
    let profScore = 0;
    let divScore = 0;
    let debtScore = 10;
    const growthScore = 7.5;

    const positives = [];
    const risks = [];
    const deteriorationFlags = [];

    if (typeof val.pl === 'number') {
      if (val.pl < 0) {
        deteriorationFlags.push(`Prejuízo líquido (P/L ${val.pl}x)`);
        risks.push('Empresa operando no prejuízo');
      } else if (val.pl > 0 && val.pl <= 8) {
        valScore += 15;
        positives.push(`P/L muito descontado (${val.pl}x)`);
      } else if (val.pl > 0 && val.pl <= 14) {
        valScore += 11;
        positives.push(`P/L atrativo (${val.pl}x)`);
      } else if (val.pl > 22) {
        valScore += 2;
        risks.push(`Múltiplo P/L elevado (${val.pl}x)`);
      } else if (val.pl > 0) {
        valScore += 6;
      }
    }

    if (typeof val.pvp === 'number') {
      if (val.pvp <= 0) {
        deteriorationFlags.push(`P/VP inválido (${val.pvp}x)`);
      } else if (val.pvp <= 1.2) {
        valScore += 10;
      } else if (val.pvp <= 2.2) {
        valScore += 6;
      } else if (val.pvp <= 4.0) {
        valScore += 4;
      } else {
        valScore += 2;
        risks.push(`P/VP esticado (${val.pvp}x)`);
      }
    }

    if (typeof rent.roe === 'number') {
      if (rent.roe >= 20) {
        profScore += 15;
        positives.push(`ROE excelente (${rent.roe}%)`);
      } else if (rent.roe >= 15) {
        profScore += 12;
        positives.push(`ROE consistente (${rent.roe}%)`);
      } else if (rent.roe >= 10) {
        profScore += 8;
      } else if (rent.roe > 0) {
        profScore += 3;
      } else {
        deteriorationFlags.push(`ROE negativo (${rent.roe}%)`);
      }
    }

    if (typeof rent.margemLiquida === 'number') {
      if (rent.margemLiquida >= 18) profScore += 10;
      else if (rent.margemLiquida >= 10) profScore += 7;
      else if (rent.margemLiquida > 0) profScore += 3;
      else deteriorationFlags.push(`Margem líquida negativa (${rent.margemLiquida}%)`);
    }

    if (typeof val.dividendYield === 'number') {
      if (val.dividendYield >= 8) {
        divScore = 20;
        positives.push(`Dividend Yield robusto (${val.dividendYield}% a.a.)`);
      } else if (val.dividendYield >= 6) {
        divScore = 16;
        positives.push(`DY acima de 6% (${val.dividendYield}% a.a.)`);
      } else if (val.dividendYield >= 3.5) {
        divScore = 10;
      } else if (val.dividendYield > 0) {
        divScore = 5;
      }
    }

    if (typeof endiv.dividaLiquidaEbitda === 'number') {
      if (endiv.dividaLiquidaEbitda <= 1.5 && endiv.dividaLiquidaEbitda >= 0) {
        debtScore = 14;
        positives.push(`Alavancagem controlada (Dív.Líq/EBITDA ${endiv.dividaLiquidaEbitda}x)`);
      } else if (endiv.dividaLiquidaEbitda < 0 && (rent.margemLiquida == null || rent.margemLiquida > 0)) {
        debtScore = 15;
        positives.push('Caixa líquido positivo');
      } else if (endiv.dividaLiquidaEbitda <= 2.5) {
        debtScore = 10;
      } else if (endiv.dividaLiquidaEbitda <= 3.5) {
        debtScore = 5;
        risks.push(`Alavancagem moderada/alta (${endiv.dividaLiquidaEbitda}x EBITDA)`);
      } else {
        debtScore = 1;
        deteriorationFlags.push(`Endividamento elevado (${endiv.dividaLiquidaEbitda}x EBITDA)`);
      }
    }

    const score = Number(Math.min(100, valScore + profScore + divScore + debtScore + growthScore).toFixed(1));
    const classification =
      score >= 76 && deteriorationFlags.length === 0
        ? 'Oportunidade Forte'
        : score >= 62 && deteriorationFlags.length <= 1
          ? 'Fundamentos Sólidos'
          : score >= 45
            ? 'Neutro / Acompanhar'
            : 'Atenção / Risco Elevado';

    return {
      symbol: sym,
      name: item.name || sym,
      logo: item.logo || `https://icons.brapi.dev/icons/${sym}.svg`,
      sector: item.sector || 'B3',
      sectorRank: 1,
      price: item.price ?? null,
      change: item.change ?? 0,
      score,
      classification,
      breakdown: {
        valuation: valScore,
        profitability: profScore,
        dividend: divScore,
        debt: debtScore,
        growth: growthScore,
      },
      metrics: {
        pl: val.pl ?? null,
        pvp: val.pvp ?? null,
        dy: val.dividendYield ?? null,
        roe: rent.roe ?? null,
        roic: rent.roic ?? null,
        margemLiquida: rent.margemLiquida ?? null,
        dividaLiquidaEbitda: endiv.dividaLiquidaEbitda ?? null,
        crescimentoReceita: null,
        crescimentoLucro: null,
      },
      deteriorationFlags,
      positives,
      risks,
      explanation: `Pontuação de referência ${score}/100 (${classification}) baseada em múltiplos estáticos.`,
      criteria: { pl: val.pl, pvp: val.pvp, roe: rent.roe, dy: val.dividendYield },
      source: 'baseline-fundamental',
      updatedAt: new Date().toISOString(),
    };
  });

  const bySector = new Map();
  for (const item of list) {
    if (!bySector.has(item.sector)) bySector.set(item.sector, []);
    bySector.get(item.sector).push(item);
  }
  for (const items of bySector.values()) {
    items.sort((a, b) => b.score - a.score);
    items.forEach((item, idx) => {
      item.sectorRank = idx + 1;
    });
  }

  list.sort((a, b) => b.score - a.score);
  return list;
}

// GET /api/intelligence/rankings — Python Quant Engine transparent rankings & deterioration alerts
router.get('/rankings', async (req, res) => {
  try {
    const rows = await withTimeout(
      db.allAsync(`
        SELECT q.*, a.name, a.logo, a.price, a.change_pct,
               f.pl, f.pvp, f.dy, f.roe, f.roic, f.margem_liquida,
               f.divida_liquida_ebitda, f.crescimento_receita, f.crescimento_lucro, f.source AS fund_source
        FROM quant_rankings q
        LEFT JOIN assets a ON a.symbol = q.symbol
        LEFT JOIN fundamentals f ON f.symbol = q.symbol
        ORDER BY q.score DESC
      `),
      3000,
      []
    );

    let liveMap = new Map();
    try {
      const liveList = await getFullStockList(150);
      liveMap = new Map(liveList.map((s) => [s.stock.toUpperCase(), s]));
    } catch { }

    let rankings = [];

    if (rows && rows.length > 0) {
      rankings = rows.map((r) => {
        const live = liveMap.get(r.symbol.toUpperCase());
        const st = staticIndicators[r.symbol.toUpperCase()] || {};
        return {
          symbol: r.symbol,
          name: r.name || live?.name || st.name || r.symbol,
          logo: r.logo || live?.logo || `https://icons.brapi.dev/icons/${r.symbol}.svg`,
          sector: r.sector || st.sector || 'B3',
          sectorRank: r.sector_rank,
          price: live?.close ?? r.price ?? st.price ?? null,
          change: live?.change ?? r.change_pct ?? st.change ?? null,
          score: r.score,
          classification: r.classification,
          breakdown: {
            valuation: r.valuation_score,
            profitability: r.profitability_score,
            dividend: r.dividend_score,
            debt: r.debt_score,
            growth: r.growth_score,
          },
          metrics: {
            pl: r.pl,
            pvp: r.pvp,
            dy: r.dy,
            roe: r.roe,
            roic: r.roic,
            margemLiquida: r.margem_liquida,
            dividaLiquidaEbitda: r.divida_liquida_ebitda,
            crescimentoReceita: r.crescimento_receita,
            crescimentoLucro: r.crescimento_lucro,
          },
          deteriorationFlags: parseJson(r.deterioration_flags, []),
          positives: parseJson(r.positives, []),
          risks: parseJson(r.risks, []),
          explanation: r.explanation,
          criteria: parseJson(r.criteria_json, {}),
          source: r.fund_source || 'engine-python',
          updatedAt: r.updated_at,
        };
      });
    } else {
      // Fallback baseline for clean initial deployments until daily engine completes first sync
      rankings = buildFallbackRankings().map((r) => {
        const live = liveMap.get(r.symbol.toUpperCase());
        if (live) {
          if (live.close) r.price = live.close;
          if (typeof live.change === 'number') r.change = live.change;
          if (live.logo) r.logo = live.logo;
          if (live.name) r.name = live.name;
        }
        return r;
      });
    }

    const deteriorationAlerts = rankings.filter((r) => r.deteriorationFlags.length > 0);
    const sectors = [...new Set(rankings.map((r) => r.sector))].sort();

    res.json({
      count: rankings.length,
      sectors,
      updatedAt: rankings[0]?.updatedAt || null,
      disclaimer:
        'Análise quantitativa estritamente informativa baseada em indicadores históricos e cotações públicas. Não constitui recomendação personalizada de compra ou venda nem garantia de rentabilidade.',
      rankings,
      deteriorationAlerts,
    });
  } catch (err) {
    console.error('Error fetching quant rankings:', err.message);
    res.status(500).json({ error: 'Falha ao carregar ranking quantitativo' });
  }
});

// GET /api/intelligence/fii-rankings — Transparent quantitative ranking for B3 FIIs (CVM + live B3)
router.get('/fii-rankings', async (req, res) => {
  try {
    const [liveFiis, dbFiis, dbFunds, selicRow] = await Promise.all([
      withTimeout(getFundsList('fii', 80), 6500, []),
      withTimeout(db.allAsync("SELECT symbol, name, sector, logo, price, change_pct, volume, market_cap FROM assets WHERE asset_type = 'fii'"), 3000, []),
      withTimeout(db.allAsync('SELECT symbol, pvp, dy, patrimonio_liquido, source, reference_date, updated_at FROM fundamentals'), 3000, []),
      withTimeout(db.getAsync("SELECT value FROM macro_indicators WHERE key = 'selic'"), 2500, null),
    ]);

    const selic = selicRow && Number.isFinite(Number(selicRow.value)) ? Number(selicRow.value) : null;
    const fundMap = new Map(dbFunds.map((f) => [String(f.symbol).toUpperCase(), f]));
    const dbAssetMap = new Map(dbFiis.map((a) => [String(a.symbol).toUpperCase(), a]));

    const combinedMap = new Map();
    for (const a of dbFiis) {
      const sym = String(a.symbol).toUpperCase();
      combinedMap.set(sym, {
        symbol: sym,
        name: a.name || sym,
        sector: a.sector || 'Fundos Imobiliários',
        logo: a.logo || `https://icons.brapi.dev/icons/${sym}.svg`,
        price: a.price ?? null,
        change: a.change_pct ?? null,
        volume: a.volume ?? null,
        marketCap: a.market_cap ?? null,
      });
    }
    for (const f of liveFiis) {
      const sym = String(f.symbol).toUpperCase();
      const prev = combinedMap.get(sym) || {};
      combinedMap.set(sym, {
        symbol: sym,
        name: f.name || prev.name || sym,
        sector: prev.sector && prev.sector !== 'Fundos Imobiliários' ? prev.sector : (f.sector || 'Fundos Imobiliários'),
        logo: f.logo || prev.logo || `https://icons.brapi.dev/icons/${sym}.svg`,
        price: f.price ?? prev.price ?? null,
        change: f.change ?? prev.change ?? null,
        volume: f.volume ?? prev.volume ?? null,
        marketCap: f.marketCap ?? prev.marketCap ?? null,
      });
    }

    const rankings = [];
    for (const item of combinedMap.values()) {
      const f = fundMap.get(item.symbol);
      const pvp = f?.pvp ?? null;
      const dy = f?.dy ?? null;
      const netWorth = f?.patrimonio_liquido ?? item.marketCap ?? null;
      if (pvp == null && dy == null && !item.volume) continue;

      const positives = [];
      const risks = [];
      const deteriorationFlags = [];

      // 1. P/VP (max 40)
      let pvpScore = 16;
      if (pvp != null) {
        if (pvp <= 0) {
          pvpScore = 0;
          deteriorationFlags.push(`P/VP inválido (${pvp.toFixed(2)}x)`);
        } else if (pvp <= 0.92) {
          pvpScore = 40;
          positives.push(`Desconto patrimonial relevante (P/VP ${pvp.toFixed(2)}x)`);
        } else if (pvp <= 1.03) {
          pvpScore = 32;
          positives.push(`Próximo ao valor patrimonial (P/VP ${pvp.toFixed(2)}x)`);
        } else if (pvp <= 1.15) {
          pvpScore = 20;
        } else {
          pvpScore = 8;
          risks.push(`Ágio elevado sobre o patrimônio (P/VP ${pvp.toFixed(2)}x)`);
        }
      }

      // 2. Dividend Yield (max 45)
      let dyScore = 15;
      if (dy != null) {
        if (dy >= 11) {
          dyScore = 45;
          positives.push(`Rendimento robusto (${dy.toFixed(2)}% a.a.)`);
        } else if (dy >= 8.5) {
          dyScore = 36;
          positives.push(`DY consistente (${dy.toFixed(2)}% a.a.)`);
        } else if (dy >= 6) {
          dyScore = 22;
        } else if (dy > 0) {
          dyScore = 10;
          risks.push(`DY abaixo da média de FIIs (${dy.toFixed(2)}% a.a.)`);
        } else {
          dyScore = 0;
          deteriorationFlags.push('Sem distribuição recente de rendimentos');
        }
        if (selic != null && dy >= selic * 0.85) {
          positives.push(`Rendimento isento competitivo frente à Selic (${selic.toFixed(2)}%)`);
        }
      }

      // 3. Liquidez & Porte (max 15)
      let liqScore = 8;
      if ((netWorth != null && netWorth >= 500_000_000) || (item.volume != null && item.volume >= 1_000_000)) {
        liqScore = 15;
        positives.push('Boa liquidez / porte patrimonial');
      } else if (item.volume != null && item.volume < 100_000) {
        liqScore = 4;
        risks.push('Liquidez diária reduzida');
      }

      const score = Number(Math.min(100, pvpScore + dyScore + liqScore).toFixed(1));
      const classification =
        pvp == null && dy == null
          ? 'Sem Fundamentos CVM'
          : score >= 76 && deteriorationFlags.length === 0
            ? 'Oportunidade Forte'
            : score >= 60 && deteriorationFlags.length === 0
              ? 'Fundamentos Sólidos'
              : score >= 42
                ? 'Neutro / Acompanhar'
                : 'Atenção / Risco Elevado';

      rankings.push({
        ...item,
        score,
        classification,
        breakdown: { pvp: pvpScore, dy: dyScore, liquidity: liqScore },
        metrics: { pvp, dy, patrimonioLiquido: netWorth, volume: item.volume },
        positives: positives.slice(0, 4),
        risks: risks.slice(0, 4),
        deteriorationFlags,
        source: f?.source || 'B3 ao vivo',
        referenceDate: f?.reference_date || null,
        updatedAt: f?.updated_at || new Date().toISOString(),
      });
    }

    rankings.sort((a, b) => b.score - a.score || (b.metrics.dy ?? -1) - (a.metrics.dy ?? -1));
    const segments = [...new Set(rankings.map((r) => r.sector))].sort();

    res.json({
      count: rankings.length,
      segments,
      selicRef: selic,
      updatedAt: rankings[0]?.updatedAt || new Date().toISOString(),
      disclaimer:
        'Ranking informativo de FIIs baseado em P/VP (40 pts), Dividend Yield oficial CVM (45 pts) e liquidez/porte (15 pts). Não constitui recomendação de compra ou venda.',
      rankings: rankings.slice(0, 60),
    });
  } catch (err) {
    console.error('Error fetching FII quant rankings:', err.message);
    res.status(500).json({ error: 'Falha ao carregar ranking de FIIs' });
  }
});

// GET /api/intelligence/top-picks — Top 10 educational buy recommendations
router.get('/top-picks', async (req, res) => {
  try {
    // Try DB rankings first (with strict timeout); fall back to buildFallbackRankings()
    const [rows, liveList] = await Promise.all([
      withTimeout(
        db.allAsync(`
          SELECT q.*, a.name, a.logo, a.price, a.change_pct,
                 f.pl, f.pvp, f.dy, f.roe, f.roic, f.margem_liquida,
                 f.divida_liquida_ebitda, f.crescimento_receita, f.crescimento_lucro, f.source AS fund_source
          FROM quant_rankings q
          LEFT JOIN assets a ON a.symbol = q.symbol
          LEFT JOIN fundamentals f ON f.symbol = q.symbol
          ORDER BY q.score DESC
          LIMIT 10
        `),
        3000,
        []
      ),
      withTimeout(getFullStockList(150), 6500, []),
    ]);
    const liveMap = new Map(liveList.map((s) => [s.stock.toUpperCase(), s]));

    let picks = [];

    if (rows && rows.length > 0) {
      picks = rows.map((r) => {
        const live = liveMap.get(r.symbol.toUpperCase());
        const st = staticIndicators[r.symbol.toUpperCase()] || {};
        const price = live?.close ?? r.price ?? st.price ?? null;
        const metrics = {
          pl: r.pl ?? st.valuation?.pl ?? null,
          pvp: r.pvp ?? st.valuation?.pvp ?? null,
          dy: r.dy ?? st.valuation?.dividendYield ?? null,
          roe: r.roe ?? st.rentabilidade?.roe ?? null,
          roic: r.roic ?? st.rentabilidade?.roic ?? null,
          margemLiquida: r.margem_liquida ?? st.rentabilidade?.margemLiquida ?? null,
          dividaLiquidaEbitda: r.divida_liquida_ebitda ?? st.endividamento?.dividaLiquidaEbitda ?? null,
        };
        return {
          symbol: r.symbol,
          name: r.name || live?.name || st.name || r.symbol,
          logo: r.logo || live?.logo || `https://icons.brapi.dev/icons/${r.symbol}.svg`,
          sector: r.sector || st.sector || 'B3',
          price,
          change: live?.change ?? r.change_pct ?? st.change ?? null,
          score: r.score,
          metrics,
          projections: buildProjections(price, metrics, st),
          positives: parseJson(r.positives, []),
          risks: parseJson(r.risks, []),
          explanation: r.explanation || 'Análise baseada em fundamentos públicos da CVM e cotações de mercado.',
          learningPoints: buildLearningPoints(r, st),
          source: r.fund_source || 'engine-python',
          updatedAt: r.updated_at,
        };
      });
    } else {
      // Fallback: pick the top 10 from static indicators by score
      picks = buildFallbackRankings().slice(0, 10).map((r) => {
        const live = liveMap.get(r.symbol.toUpperCase());
        if (live) {
          if (live.close) r.price = live.close;
          if (typeof live.change === 'number') r.change = live.change;
          if (live.logo) r.logo = live.logo;
          if (live.name) r.name = live.name;
        }
        const st = staticIndicators[r.symbol.toUpperCase()] || {};
        r.metrics = {
          pl: st.valuation?.pl ?? r.metrics?.pl ?? null,
          pvp: st.valuation?.pvp ?? r.metrics?.pvp ?? null,
          dy: st.valuation?.dividendYield ?? r.metrics?.dy ?? null,
          roe: st.rentabilidade?.roe ?? r.metrics?.roe ?? null,
          roic: st.rentabilidade?.roic ?? r.metrics?.roic ?? null,
          margemLiquida: st.rentabilidade?.margemLiquida ?? r.metrics?.margemLiquida ?? null,
          dividaLiquidaEbitda: st.endividamento?.dividaLiquidaEbitda ?? r.metrics?.dividaLiquidaEbitda ?? null,
        };
        r.learningPoints = buildLearningPoints(r, st);
        r.projections = buildProjections(r.price, r.metrics, st);
        return r;
      });
    }

    res.json({
      count: picks.length,
      updatedAt: picks[0]?.updatedAt || new Date().toISOString(),
      disclaimer:
        'Lista educativa baseada em critérios quantitativos públicos. Não constitui recomendação de investimento.',
      picks,
    });
  } catch (err) {
    console.error('Error fetching top picks:', err.message);
    res.status(500).json({ error: 'Falha ao carregar recomendações de estudo' });
  }
});

function buildLearningPoints(r, st) {
  const points = [];
  const val = st?.valuation || {};
  const rent = st?.rentabilidade || {};
  const endiv = st?.endividamento || {};
  const pl = r.pl ?? val.pl;
  const dy = r.dy ?? val.dividendYield;
  const roe = r.roe ?? rent.roe;
  const divEbitda = r.divida_liquida_ebitda ?? endiv.dividaLiquidaEbitda;

  if (pl && pl > 0 && pl < 12) {
    points.push(`P/L de ${pl}x indica que o mercado precifica poucos anos de lucro — estude o que torna o valuation baixo e se é sustentável.`);
  } else if (pl && pl > 25) {
    points.push(`P/L de ${pl}x é elevado — investigue se o crescimento futuro justifica pagar mais por cada real de lucro.`);
  }
  if (dy && dy >= 6) {
    points.push(`Dividend Yield de ${dy}% mostra pagamento relevante de proventos — compare com a taxa Selic para entender o prêmio de risco.`);
  }
  if (roe && roe >= 15) {
    points.push(`ROE de ${roe}% demonstra eficiência em gerar lucro — analise se é recorrente ou pontual nos últimos 5 anos.`);
  }
  if (divEbitda != null && divEbitda <= 2) {
    points.push(`Dívida Líq./EBITDA de ${divEbitda}x indica endividamento controlado — observe se a empresa tem caixa ou se depende de dívida.`);
  } else if (divEbitda != null && divEbitda > 3.5) {
    points.push(`Dívida Líq./EBITDA de ${divEbitda}x é elevada — estude os riscos de alavancagem e os vencimentos da dívida.`);
  }
  if (points.length === 0) {
    points.push('Estude os balanços oficiais na CVM e compare com empresas do mesmo setor.');
  }
  points.push('Acesse a página do ativo para ver o gráfico histórico, preço justo (Graham/Bazin) e simulador de dividendos.');
  return points;
}

// ─────────────────────────────────────────────────────────────
// Projection engine — deterministic fundamental-based scenarios
// ─────────────────────────────────────────────────────────────

/**
 * Calculates Graham Intrinsic Value: VI = √(22.5 × LPA × VPA)
 * LPA = price / P/L ; VPA = price / P/VP
 */
function calcGraham(price, pl, pvp) {
  if (!price || !pl || pl <= 0 || !pvp || pvp <= 0) return null;
  const lpa = price / pl;
  const vpa = price / pvp;
  const vi = Math.sqrt(22.5 * lpa * vpa);
  return Number(vi.toFixed(2));
}

/**
 * Calculates Bazin Price Ceiling: Preço Teto = (DY% / 100 × price) / 0.06
 */
function calcBazin(price, dy) {
  if (!price || !dy || dy <= 0) return null;
  const annualDiv = (dy / 100) * price;
  return Number((annualDiv / 0.06).toFixed(2));
}

/**
 * Builds 3-scenario projections for 3M / 6M / 1Y horizons.
 *
 * Methodology (fully transparent):
 * 1. Graham Fair Value → target for P/L and P/VP reversion
 * 2. Bazin Fair Value → target for income-based valuation
 * 3. ROE-based equity growth → compounds book value over time
 * 4. DY contribution → total return including dividends
 * 5. Debt risk discount → higher leverage = wider bear range
 *
 * Scenarios:
 * - Bull (otimista): full reversion to fair value + growth premium
 * - Base (neutro):   partial reversion + organic growth only
 * - Bear (pessimista): no reversion + macro/debt risk haircut
 */
function buildProjections(price, metrics, st) {
  if (!price || price <= 0) return null;

  const val = st?.valuation || {};
  const rent = st?.rentabilidade || {};
  const endiv = st?.endividamento || {};

  const pl = metrics?.pl ?? val.pl;
  const pvp = metrics?.pvp ?? val.pvp;
  const dy = metrics?.dy ?? val.dividendYield ?? 0;
  const roe = metrics?.roe ?? rent.roe ?? 0;
  const divEbitda = metrics?.dividaLiquidaEbitda ?? endiv.dividaLiquidaEbitda;

  // 1. Fair values
  const graham = calcGraham(price, pl, pvp);
  const bazin = calcBazin(price, dy);

  // 2. Upside/downside to fair values (keep explicit 0 upside as valid target)
  const grahamUpside = graham != null ? (graham - price) / price : null;
  const bazinUpside = bazin != null ? (bazin - price) / price : null;
  const fairTargets = [grahamUpside, bazinUpside].filter((v) => v !== null);
  const avgFairUpside = fairTargets.length > 0
    ? fairTargets.reduce((a, b) => a + b, 0) / fairTargets.length
    : 0;

  // 3. Organic growth rate from ROE (equity compounds)
  const annualGrowth = roe > 0 ? (roe / 100) * (1 - (dy > 0 ? Math.min(dy / roe, 0.8) : 0.3)) : 0;

  // 4. Dividend contribution to total return
  const annualDivReturn = dy / 100;

  // 5. Risk factor from leverage (exempt financial/banking sector where Net Debt/EBITDA does not apply)
  const sectorLower = String(st?.sector || '').toLowerCase();
  const isFinancialSector = /financeir|banco|seguro|previd|intermedi/.test(sectorLower);
  let debtRisk = 0;
  if (!isFinancialSector && divEbitda != null) {
    if (divEbitda > 4) debtRisk = 0.15;
    else if (divEbitda > 3) debtRisk = 0.10;
    else if (divEbitda > 2.5) debtRisk = 0.05;
  }
  // Negative P/L means company is losing money — extra risk
  const earningsRisk = (pl != null && pl < 0) ? 0.15 : 0;
  const totalRisk = debtRisk + earningsRisk;

  // 6. Build scenarios for each horizon
  const horizons = [
    { label: '3 meses', months: 3 },
    { label: '6 meses', months: 6 },
    { label: '1 ano', months: 12 },
  ];

  const scenarios = horizons.map((h) => {
    const t = h.months / 12; // fraction of year

    // Organic equity growth contribution (compounded)
    const organicGrowth = Math.pow(1 + annualGrowth, t) - 1;
    // Dividend income accumulated (simple, not reinvested)
    const divIncome = annualDivReturn * t;
    // Fair value reversion: assumes partial convergence over time
    // 3M → 20% reversion, 6M → 45%, 1Y → 75%
    const reversionFactor = h.months === 3 ? 0.20 : h.months === 6 ? 0.45 : 0.75;
    const reversionReturn = avgFairUpside * reversionFactor;

    // Bull: full positive reversion (no extra penalty if overvalued) + organic + dividend + momentum
    const rawBull = Math.max(0, reversionReturn) + organicGrowth + divIncome + (organicGrowth * 0.3);
    // Base: half reversion + organic + dividend
    const rawBase = (reversionReturn * 0.5) + organicGrowth + divIncome;
    // Bear: no positive reversion + downside reversion pressure + risk discount + partial dividends
    const rawBear = -totalRisk * t - (avgFairUpside < 0 ? Math.abs(reversionReturn) * 0.75 : 0) + (divIncome * 0.5);

    // Clamp to reasonable bounds (-60% to +120% per period) and guarantee monotonic bull >= base >= bear
    const clamp = (v) => Math.max(-0.60, Math.min(1.20, v));
    const base = clamp(rawBase);
    const bull = Math.max(base, clamp(rawBull));
    const bear = Math.min(base, clamp(rawBear));

    return {
      horizon: h.label,
      months: h.months,
      bull: {
        returnPct: Number((bull * 100).toFixed(1)),
        price: Number((price * (1 + bull)).toFixed(2)),
      },
      base: {
        returnPct: Number((base * 100).toFixed(1)),
        price: Number((price * (1 + base)).toFixed(2)),
      },
      bear: {
        returnPct: Number((bear * 100).toFixed(1)),
        price: Number((price * (1 + bear)).toFixed(2)),
      },
    };
  });

  // Build methodology transparency
  const methods = [];
  if (graham) methods.push(`Graham (VI = √(22,5 × LPA × VPA)) → R$ ${graham.toFixed(2)}`);
  if (bazin) methods.push(`Bazin (Preço Teto = Div. Anual ÷ 6%) → R$ ${bazin.toFixed(2)}`);
  if (roe > 0) methods.push(`Crescimento orgânico via ROE de ${roe}% (retendo ${((1 - (dy > 0 ? Math.min(dy / roe, 0.8) : 0.3)) * 100).toFixed(0)}% dos lucros)`);
  if (dy > 0) methods.push(`Dividendos projetados: ${dy}% a.a.`);
  if (totalRisk > 0) methods.push(`Desconto de risco: ${(totalRisk * 100).toFixed(0)}% a.a. (alavancagem${earningsRisk > 0 ? ' + prejuízo' : ''})`);

  return {
    currentPrice: price,
    fairValue: {
      graham,
      bazin,
      avgUpside: Number((avgFairUpside * 100).toFixed(1)),
    },
    scenarios,
    methodology: methods,
  };
}

// GET /api/intelligence/projections — Fundamental-based price projections
router.get('/projections', async (req, res) => {
  try {
    // Fetch top-ranked assets in parallel with strict timeouts
    const [rows, liveList] = await Promise.all([
      withTimeout(
        db.allAsync(`
          SELECT q.*, a.name, a.logo, a.price, a.change_pct,
                 f.pl, f.pvp, f.dy, f.roe, f.roic, f.margem_liquida,
                 f.divida_liquida_ebitda, f.crescimento_receita, f.crescimento_lucro, f.source AS fund_source
          FROM quant_rankings q
          LEFT JOIN assets a ON a.symbol = q.symbol
          LEFT JOIN fundamentals f ON f.symbol = q.symbol
          ORDER BY q.score DESC
          LIMIT 10
        `),
        3000,
        []
      ),
      withTimeout(getFullStockList(150), 6500, []),
    ]);
    const liveMap = new Map(liveList.map((s) => [s.stock.toUpperCase(), s]));

    let assets = [];

    if (rows && rows.length > 0) {
      assets = rows.map((r) => {
        const live = liveMap.get(r.symbol.toUpperCase());
        const st = staticIndicators[r.symbol.toUpperCase()] || {};
        const price = live?.close ?? r.price ?? st.price ?? null;
        const metrics = {
          pl: r.pl ?? st.valuation?.pl,
          pvp: r.pvp ?? st.valuation?.pvp,
          dy: r.dy ?? st.valuation?.dividendYield,
          roe: r.roe ?? st.rentabilidade?.roe,
          roic: r.roic ?? st.rentabilidade?.roic,
          margemLiquida: r.margem_liquida ?? st.rentabilidade?.margemLiquida,
          dividaLiquidaEbitda: r.divida_liquida_ebitda ?? st.endividamento?.dividaLiquidaEbitda,
        };
        return {
          symbol: r.symbol,
          name: r.name || live?.name || st.name || r.symbol,
          logo: r.logo || live?.logo || `https://icons.brapi.dev/icons/${r.symbol}.svg`,
          sector: r.sector || st.sector || 'B3',
          score: r.score,
          metrics,
          projections: buildProjections(price, metrics, st),
        };
      });
    } else {
      // Fallback from static data
      assets = buildFallbackRankings().slice(0, 10).map((r) => {
        const live = liveMap.get(r.symbol.toUpperCase());
        const st = staticIndicators[r.symbol.toUpperCase()] || {};
        const price = live?.close ?? r.price ?? st.price ?? null;
        const metrics = {
          pl: st.valuation?.pl ?? null,
          pvp: st.valuation?.pvp ?? null,
          dy: st.valuation?.dividendYield ?? null,
          roe: st.rentabilidade?.roe ?? null,
          roic: st.rentabilidade?.roic ?? null,
          margemLiquida: st.rentabilidade?.margemLiquida ?? null,
          dividaLiquidaEbitda: st.endividamento?.dividaLiquidaEbitda ?? null,
        };
        return {
          symbol: r.symbol,
          name: r.name || st.name || r.symbol,
          logo: r.logo || st.logo || `https://icons.brapi.dev/icons/${r.symbol}.svg`,
          sector: r.sector || st.sector || 'B3',
          score: r.score,
          metrics,
          projections: buildProjections(price, metrics, st),
        };
      });
    }

    res.json({
      count: assets.length,
      updatedAt: new Date().toISOString(),
      methodologyOverview: [
        'Preço Justo Graham: VI = √(22,5 × LPA × VPA) — teto conservador para empresas lucrativas.',
        'Preço Teto Bazin: Dividendo Anual ÷ 6% — preço máximo para DY mínimo de 6%.',
        'Crescimento orgânico: ROE × taxa de retenção de lucros, composto no período.',
        'Dividendos: retorno acumulado de proventos projetados no horizonte.',
        'Risco: desconto proporcional ao endividamento (Dív.Líq/EBITDA) e prejuízo operacional.',
        'Cenário otimista: reversão plena ao valor justo + crescimento + dividendos.',
        'Cenário base: reversão parcial + crescimento orgânico + dividendos.',
        'Cenário pessimista: sem reversão positiva + desconto de risco + apenas parte dos dividendos.',
      ],
      disclaimer:
        'Projeções estritamente educativas baseadas em modelos fundamentalistas clássicos (Graham, Bazin) e indicadores públicos. ' +
        'O mercado é influenciado por fatores macroeconômicos, políticos e comportamentais não capturados neste modelo. ' +
        'Rentabilidade passada não garante resultados futuros. Não constitui recomendação de investimento.',
      assets,
    });
  } catch (err) {
    console.error('Error building projections:', err.message);
    res.status(500).json({ error: 'Falha ao calcular projeções' });
  }
});

// GET /api/intelligence/recommendations — Daily bot history & performance tracking
router.get('/recommendations', async (req, res) => {
  try {
    const [rows, liveList] = await Promise.all([
      withTimeout(
        db.allAsync('SELECT * FROM bot_recommendations ORDER BY run_date DESC, score DESC LIMIT 100'),
        3000,
        []
      ),
      withTimeout(getFullStockList(150), 6500, []),
    ]);
    const liveMap = new Map(liveList.map((s) => [s.stock.toUpperCase(), s]));

    const recommendations = rows.map((r) => {
      const livePrice = liveMap.get(r.symbol.toUpperCase())?.close ?? r.current_price;
      const computedReturn =
        livePrice && r.price_at_rec && r.price_at_rec > 0
          ? Number((((livePrice - r.price_at_rec) / r.price_at_rec) * 100).toFixed(2))
          : r.return_pct;

      return {
        id: r.id,
        runDate: r.run_date,
        symbol: r.symbol,
        assetType: r.asset_type,
        score: r.score,
        priceAtRec: r.price_at_rec,
        currentPrice: livePrice,
        returnPct: computedReturn,
        classification: r.classification,
        positives: parseJson(r.positives, []),
        risks: parseJson(r.risks, []),
        summary: r.summary,
        deliveredTelegram: Boolean(r.delivered_telegram),
        evaluatedAt: r.evaluated_at,
      };
    });

    const withReturn = recommendations.filter((r) => typeof r.returnPct === 'number');
    const avgReturnPct =
      withReturn.length > 0
        ? Number((withReturn.reduce((a, b) => a + b.returnPct, 0) / withReturn.length).toFixed(2))
        : null;
    const hitRatePct =
      withReturn.length > 0
        ? Number(((withReturn.filter((r) => r.returnPct > 0).length / withReturn.length) * 100).toFixed(1))
        : null;

    res.json({
      count: recommendations.length,
      performance: {
        evaluatedCount: withReturn.length,
        avgReturnPct,
        hitRatePct,
      },
      disclaimer:
        'Histórico informativo gerado pelo motor quantitativo para fins de estudo e avaliação de critérios. Rentabilidade passada não garante resultados futuros.',
      recommendations,
    });
  } catch (err) {
    console.error('Error fetching bot recommendations:', err.message);
    res.status(500).json({ error: 'Falha ao carregar histórico de sugestões' });
  }
});

// GET /api/intelligence/sector-peers/:symbol — Returns peer tickers from the same sector
router.get('/sector-peers/:symbol', async (req, res) => {
  try {
    const symbol = normalizeTicker(req.params.symbol);
    if (!symbol) return res.status(400).json({ error: 'Ticker inválido' });

    // Look in SQLite assets/quant_rankings first, fallback to staticIndicators
    const targetRow = await withTimeout(
      db.getAsync('SELECT sector FROM assets WHERE symbol = ?', [symbol]),
      2500,
      null
    );
    const targetSector = targetRow?.sector || staticIndicators[symbol]?.sector;

    if (!targetSector) {
      return res.json({ symbol, sector: null, peers: [] });
    }

    const dbPeers = await withTimeout(
      db.allAsync(
        'SELECT symbol, name FROM assets WHERE sector = ? AND symbol != ? ORDER BY COALESCE(market_cap, 0) DESC LIMIT 6',
        [targetSector, symbol]
      ),
      2500,
      []
    );

    const staticPeers = Object.values(staticIndicators)
      .filter((s) => s.sector === targetSector && s.symbol !== symbol)
      .map((s) => ({ symbol: s.symbol, name: s.name }));

    const merged = new Map();
    for (const p of [...dbPeers, ...staticPeers]) {
      if (!merged.has(p.symbol)) merged.set(p.symbol, p);
    }

    res.json({
      symbol,
      sector: targetSector,
      peers: [...merged.values()].slice(0, 6),
    });
  } catch (err) {
    console.error('Error finding sector peers:', err.message);
    res.status(500).json({ error: 'Falha ao buscar pares do setor' });
  }
});

// POST /api/intelligence/run — Safely trigger Python Quant Engine from the Portal UI
router.post('/run', (req, res) => {
  if (String(process.env.READ_ONLY_MODE || '').toLowerCase() === 'true') {
    return res.status(403).json({ error: 'Portal em modo somente leitura' });
  }
  const adminKey = (process.env.ADMIN_API_KEY || '').trim();
  const providedKey =
    req.headers['x-api-key'] ||
    (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7).trim() : '');

  // Production requests must always carry the administrative key. In development,
  // loopback access is allowed for local operation without storing a secret.
  const isLoopback = process.env.NODE_ENV !== 'production' && isLoopbackIp(req.ip || req.socket?.remoteAddress);
  const hasAdminAccess = timingSafeEqualStr(providedKey, adminKey);
  if ((adminKey && !hasAdminAccess) || (!adminKey && !isLoopback)) {
    return res.status(401).json({ error: 'Chave administrativa inválida ou ausente.' });
  }

  if (engineRunning) {
    return res.status(409).json({ error: 'O motor quantitativo já está em execução. Aguarde concluir.' });
  }
  const elapsed = Date.now() - lastEngineRunAt;
  if (elapsed < ENGINE_COOLDOWN_MS) {
    const waitSec = Math.ceil((ENGINE_COOLDOWN_MS - elapsed) / 1000);
    return res.status(429).json({ error: `Aguarde ${waitSec}s antes de executar novamente.` });
  }

  if (process.env.VERCEL === '1') {
    return res.status(503).json({
      error: 'Na Vercel, o motor quantitativo Python roda automaticamente via GitHub Actions (workflow "Daily Quant Engine").',
    });
  }

  const scriptPath = path.resolve(__dirname, '../../../engine/run_daily.py');
  if (!fs.existsSync(scriptPath)) {
    return res.status(503).json({
      error: 'Execução sob demanda indisponível neste container. Em Docker, o serviço dedicado "engine" atualiza os dados automaticamente.',
    });
  }

  const allowPrivilegedFlags = hasAdminAccess || (!adminKey && isLoopback);
  const args = [scriptPath];
  if (req.body?.withCvm === true) args.push('--with-cvm');
  if (allowPrivilegedFlags && req.body?.sendTelegram === true) args.push('--send-telegram');
  if (allowPrivilegedFlags && req.body?.withAi === true) args.push('--with-ai');

  engineRunning = true;
  execFile('python3', args, { timeout: 60000, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
    engineRunning = false;
    lastEngineRunAt = Date.now();
    if (err) {
      const code = err.code === 'ENOENT' ? 503 : 500;
      const msg =
        err.code === 'ENOENT'
          ? 'Python 3 não encontrado neste ambiente. Execute o serviço "engine" separadamente.'
          : 'Falha ao executar a atualização das análises.';
      console.error('Python engine run failed:', err.message, stderr);
      return res.status(code).json({ error: msg });
    }
    res.json({
      status: 'ok',
      ranAt: new Date().toISOString(),
      log: stdout.slice(0, 2000),
    });
  });
});

module.exports = router;

