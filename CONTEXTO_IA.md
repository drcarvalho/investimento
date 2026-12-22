# CONTEXTO_IA — Portal de Inteligência Financeira (Investimento Flash)

> **Como usar este documento em outra IA:** Anexe ou cole este arquivo no início da conversa e adicione ao final o que deseja construir, corrigir ou evoluir. Ele contém a arquitetura exata, regras de negócio, schema do banco, endpoints, decisões de segurança e padrões visuais já implementados.

---

## 0. Prompt Inicial Recomendado (copie e cole junto com este arquivo)

```text
Você vai atuar como Arquiteto de Software e Desenvolvedor Sênior no projeto Investimento Flash descrito no documento CONTEXTO_IA.md abaixo.

REGRAS OBRIGATÓRIAS:
1. NÃO comece do zero — evolua o código existente preservando todas as rotas, tabelas (SQLite local / Postgres em produção) e funcionalidades atuais.
2. Custo zero prioritário: não introduza serviços pagos sem minha autorização explícita.
3. NUNCA invente dados financeiros (cotações, histórico, dividendos ou indicadores). Se um dado não estiver disponível, retorne `null` na API e exiba `—` na interface com mensagem transparente.
4. Nunca exponha chaves/tokens no código-fonte ou na URL/logs; use apenas variáveis de ambiente (.env).
5. Mantenha os textos da interface em português claro e profissional (UX Writing sem jargão técnico como "SQLite", "engine/run_daily.py" ou "brapi-live").
6. Caso use IA generativa, prefira o modelo `gemini-2.5-flash` apenas para explicar resultados já calculados pelo motor determinístico.
7. Ao final de qualquer alteração, execute lint (ESLint/Ruff/mypy), todos os testes (backend, frontend e engine Python) e o build do frontend.

Minha solicitação agora é: [DESCREVA AQUI SUA TAREFA]
```

---

## 1. Visão Geral do Projeto

O **Investimento Flash** é uma plataforma web gratuita de inteligência financeira focada no mercado brasileiro (**B3**), composta por 3 camadas integradas por banco **SQLite (modo WAL) no uso local** ou **PostgreSQL (Supabase/Neon) em produção**:

1. **Frontend (`frontend/`)**: SPA em **React 18 + React Router 7 + Vite 7**, tema claro/escuro, PWA, busca rápida (`Ctrl+K` / `/`), gráficos SVG sem dependências pesadas e acessibilidade WCAG AA. Páginas: Mercado (`/`), Ações, FIIs/ETFs, detalhe do ativo, Comparar, Inteligência, Recomendações, Projeções, Carteira, Agenda de Dividendos, Estudos, Busca e Metodologia.
2. **Backend (`backend/`)**: API REST em **Node.js 26 + Express 4**, `fetch` nativo, SQLite local (`sqlite3` v6) ou Postgres (`pg`) via `DATABASE_URL`/`POSTGRES_URL`, cache (memória ou Upstash opcional), autenticação multiusuário opcional (Supabase HS256 ou JWKS Neon/RS256/ES256/EdDSA), headers/CORS/rate limiting e telemetria estruturada.
3. **Motor Quantitativo & Bot Diário (`engine/`)**: Pipeline em **Python 3.12 puro (apenas biblioteca padrão — zero `pip install`)** que coleta dados públicos (Banco Central, CVM, brapi.dev), calcula scores auditáveis de 0–100, detecta deterioração financeira, envia relatórios formatados ao Telegram e avalia historicamente o desempenho das sugestões.

---

## 2. Stack Tecnológica & Versões Atuais

| Camada | Tecnologias |
|---|---|
| **Frontend** | React `18.2`, React Router DOM `7.18+`, Vite `7.3+`, design tokens em `styles/tokens.css` + `theme.css` + `editorial.css`, ESLint + Prettier, Nginx Unprivileged `1.27-alpine` |
| **Backend** | Node.js `26` (`engines: 26.x`), Express `4.19+`, `cors`, `sqlite3` `6.0+` (local) / `pg` (Postgres), `fetch` & `node:test` nativos, ESLint |
| **Motor / Bot** | Python `3.12` (stdlib pura no uso local; `psycopg` opcional p/ Supabase), Ruff + mypy configurados no `pyproject.toml` e no CI |
| **Infra / CI** | Docker Compose, Vercel (`vercel.json`), GitHub Actions: `ci.yml` (lint + testes + build + E2E Playwright) e `daily-engine.yml` (seg–sex 18:30 BRT) |
| **IA Opcional** | Google Gemini API (`gemini-2.5-flash`) via header `x-goog-api-key` |

---

## 3. Estrutura de Pastas e Arquivos

```text
investimento/
├── README.md                              # Documentação geral de uso e arquitetura
├── CONTEXTO_IA.md                         # Este documento de contexto para IA
├── docker-compose.yml                     # Orquestração (backend:4000, frontend:3000->8080, engine)
├── .github/workflows/ci.yml               # CI: testes backend, frontend + build, Python engine (permissions: contents: read)
│
├── backend/
│   ├── Dockerfile                         # Node 26 Alpine, non-root (UID 1000 `node`), healthcheck
│   ├── .env.example                       # Modelo de variáveis opcionais (nunca commitar `.env`)
│   ├── package.json
│   ├── data.db                            # Banco SQLite compartilhado (modo WAL)
│   ├── src/
│   │   ├── index.js                       # Entrypoint HTTP + graceful shutdown
│   │   ├── app.js                         # Express app, trust proxy, rate limiters, /api/health, /api/metrics
│   │   ├── models/db.js                   # Conexão SQLite WAL, schema completo, índices e helpers async
│   │   ├── middleware/
│   │   │   ├── security.js                # Loader .env, headers de segurança, CORS allowlist, rate limiter
│   │   │   └── observability.js           # Logs JSON estruturados, X-Request-Id, métricas HTTP
│   │   ├── utils/validation.js            # normalizeTicker, sanitizeSearchQuery, validateNotePayload
│   │   ├── data/indicators-static.json    # Base fundamentalista de referência (20 empresas B3)
│   │   ├── services/
│   │   │   ├── brapi.js                   # Integração brapi.dev (cotações, FIIs, ETFs, histórico, cache)
│   │   │   ├── bcb.js                     # Banco Central SGS (Selic, IPCA 12m/mensal, Dólar PTAX)
│   │   │   └── bolsai.js                  # Integração opcional gratuita Bolsai
│   │   └── routes/
│   │       ├── market.js                  # Resumo de mercado e termômetro B3
│   │       ├── indicators.js              # Screening, detalhe do ativo, histórico real, Graham/Bazin, viabilidade
│   │       ├── rankings.js                # Rankings por DY, ROE, P/L, viabilidade
│   │       ├── search.js                  # Busca rápida de ativos
│   │       ├── assets.js                  # /api/macro, /api/assets (stock/fii/etf), /api/assets/:symbol/dividends
│   │       ├── intelligence.js            # /rankings, /recommendations, /sector-peers/:symbol, POST /run
│   │       ├── watchlists.js              # CRUD de múltiplas listas de acompanhamento
│   │       ├── notes.js                   # CRUD do Caderno de Tese (preço-alvo, riscos, checklist)
│   │       └── investments.js             # GET /api/investments (tabela legada preservada)
│   └── tests/                            # api, auth (JWT), projections, validation (node:test)
│
├── frontend/
│   ├── Dockerfile                         # Build Vite + nginxinc/nginx-unprivileged:1.27-alpine (porta 8080)
│   ├── nginx.conf                         # Proxy /api/, timeout 70s p/ /api/intelligence/run, CSP produção, SPA fallback
│   ├── index.html
│   ├── package.json
│   ├── vite.config.ts
│   ├── src/
│   │   ├── main.jsx
│   │   ├── App.jsx                        # Router, lazy loading, Navbar, skip-link WCAG, tema claro/escuro
│   │   ├── api.js                         # Wrapper fetch com timeout e tratamento de erros
│   │   ├── styles/                       # tokens.css (paleta/contraste) + theme.css + editorial.css
│   │   ├── utils/security.js              # safeHttpUrl, sanitizeTicker, escapeCsvCell (anti-CSV injection)
│   │   ├── hooks/
│   │   │   ├── useWatchlist.js            # Favoritos rápidos sincronizados
│   │   │   └── useRecentStocks.js         # Histórico recente de visualização
│   │   ├── components/
│   │   │   ├── CommandPalette.jsx         # Busca global (Ctrl+K ou `/`)
│   │   │   ├── MacroBar.jsx               # Grid executivo de 4 KPIs macroeconômicos (BCB)
│   │   │   ├── MarketHeatmap.jsx          # Mapa visual de altas/baixas B3
│   │   │   ├── PriceChart.jsx             # Gráfico interativo SVG de cotações reais
│   │   │   ├── RadarChart.jsx             # Gráfico radar fundamentalista comparativo
│   │   │   ├── DividendsPanel.jsx         # Gráfico anual + tabela de proventos reais
│   │   │   ├── StudyTools.jsx             # Simulador de dividendos/juros compostos + Caderno de Tese
│   │   │   ├── Rankings.jsx               # Blocos de ranking na Home
│   │   │   ├── IndicatorCard.jsx          # Card de indicador com tooltip educativo
│   │   │   ├── ViabilityBadge.jsx         # Selo visual de saúde fundamentalista
│   │   │   ├── StockLogo.jsx              # Logo com fallback tipográfico seguro
│   │   │   ├── Toast.jsx                  # Notificações acessíveis (role="status", aria-live="polite")
│   │   │   ├── ErrorBoundary.jsx
│   │   │   └── Icons.jsx                  # Biblioteca própria de ícones SVG
│   │   └── pages/                        # Home, Screener, Assets, StockDetail, Compare, Intelligence,
│   │                                     # Recomendacoes, Projecoes, Portfolio, DividendAgenda, Studies, Search, Sobre
│   └── tests/                            # format, marketHours, portfolioSimulator, security + e2e/smoke (Playwright)
│
└── engine/
    ├── Dockerfile                         # Python 3.12 Alpine, non-root UID 1000 (`botuser`), umask 002, loop 24h
    ├── db.py                              # Conexão SQLite WAL + schema idempotente
    ├── run_daily.py                       # Orquestrador CLI (--with-cvm, --send-telegram, --with-ai, --top N)
    ├── analyzer.py                        # Motor quantitativo (score 0-100, ranking setorial, alertas de deterioração)
    ├── ai_explainer.py                    # Resumo opcional com Gemini 2.5 Flash (header x-goog-api-key, grounded)
    ├── collectors/
    │   ├── bcb_collector.py               # Coleta Selic, IPCA 12m, IPCA mensal e Dólar PTAX (SGS)
    │   ├── market_collector.py            # Coleta ações, FIIs, ETFs e dividendos reais via brapi.dev
    │   ├── cvm_fii_collector.py           # Coleta Informe Mensal CVM de FIIs (P/VP e DY reais de FIIs líquidos)
    │   └── cvm_collector.py               # Coleta demonstrativos anuais CVM (DFP) via CSV/ZIP aberto
    ├── bot/
    │   ├── daily_bot.py                   # Gera relatório HTML escapado, salva histórico e envia no Telegram
    │   └── evaluator.py                   # Avalia retorno % e taxa de acerto das recomendações passadas
    └── tests/test_engine.py               # Motor: scoring, pipeline, HTML escape, ISIN->FII, CVM, alertas
```

---

## 4. Banco de Dados (SQLite local / PostgreSQL em produção)

Local: `backend/data.db` com `PRAGMA journal_mode = WAL`, `busy_timeout = 5000` e `foreign_keys = ON`. Produção: Postgres (Supabase/Neon) via `DATABASE_URL`/`POSTGRES_URL`; o backend cria o schema de forma idempotente (`backend/src/models/db.js`) e `supabase/schema.sql` + `supabase/rls-multiusuario.sql` documentam o schema/RLS. Tabelas de usuário (`investments`, `stock_notes`, `watchlists`, `portfolio_snapshots`, `portfolio_transactions`) têm `user_id` (padrão `'default'` no modo pessoal).

### Tabelas Existentes (todas devem manter compatibilidade retroativa)
1. **`investments`**: `id, user_id, symbol, quantity, avg_price, current_price`
2. **`stock_notes`**: `(user_id, symbol) PK, thesis, risks, target_price, checklist (JSON), updated_at`
3. **`assets`**: `symbol (PK), name, asset_type ('stock'|'fii'|'etf'), sector, subsector, cnpj, logo, price, change_pct, volume, market_cap, source, updated_at`
4. **`fundamentals`**: `symbol (PK), pl, pvp, ev_ebitda, dy, roe, roa, roic, margem_liquida, margem_ebitda, divida_liquida, divida_liquida_ebitda, divida_liquida_pl, crescimento_receita, crescimento_lucro, receita_liquida, lucro_liquido, patrimonio_liquido, source, reference_date, updated_at`
5. **`price_history`**: `(symbol, date) PK, open, high, low, close, volume, source`
6. **`dividends`**: `(symbol, pay_date, type) PK, amount, source`
7. **`macro_indicators`**: `key (PK), name, value, unit, ref_date, source, updated_at`
8. **`watchlists`**: `id (PK), user_id, name, created_at`, único por `(user_id, name)`
9. **`watchlist_items`**: `(watchlist_id, symbol) PK, added_at` *(FK cascade)*
10. **`quant_rankings`**: `symbol (PK), score, classification, sector, sector_rank, valuation_score, profitability_score, dividend_score, debt_score, growth_score, deterioration_flags, positives, risks, explanation, criteria_json, updated_at`
11. **`bot_recommendations`**: `id (PK), run_date, symbol, asset_type, score, price_at_rec, classification, positives, risks, summary, delivered_telegram, current_price, return_pct, evaluated_at`

12. **`corporate_events`**: comunicados CVM IPE por ativo/data/categoria.
13. **`fundamentals_history`**: demonstrativos anuais CVM por `(symbol, fiscal_year)`.
14. **`portfolio_snapshots`** / **`portfolio_transactions`**: curva patrimonial e transações da carteira por usuário.

### Índices Analíticos Ativos
- `idx_assets_type_sector` em `assets(asset_type, sector)`
- `idx_bot_recs_date_score` em `bot_recommendations(run_date DESC, score DESC)`
- `idx_dividends_symbol_date` em `dividends(symbol, pay_date DESC)`
- `idx_quant_rankings_score` em `quant_rankings(score DESC)`

---

## 5. API REST (Backend — Porta `4000`)

### Endpoints Principais
- **Saúde e Telemetria**:
  - `GET /api/health` — status do processo e do banco.
  - `GET /api/auth/status` — estado da autenticação multiusuário e usuário atual.
  - `GET /api/openapi.json` — especificação OpenAPI da API.
  - `GET /api/metrics` — métricas HTTP + taxa de acerto do cache (protegido por `METRICS_TOKEN` ou restrito a loopback em produção).
- **Mercado & Ativos**:
  - `GET /api/market` — resumo do mercado e termômetro B3.
  - `GET /api/macro` — Selic, IPCA 12m, IPCA mensal e Dólar PTAX (Banco Central SGS).
  - `GET /api/assets?type=stock|fii|etf&q=` — listagem unificada mesclada com fundamentos persistidos (incluindo P/VP e DY reais de FIIs da CVM).
  - `GET /api/assets/:symbol/dividends` — histórico real de proventos + resumo anual (com busca sob demanda e persistência assíncrona segura).
  - `GET /api/search?q=` — busca de ativos.
- **Indicadores & Comparação**:
  - `GET /api/indicators` — lista de ações com indicadores, Preço Justo (Graham/Bazin) e score de viabilidade.
  - `GET /api/indicators/:symbol` — dossiê fundamentalista completo de um ativo.
  - `GET /api/indicators/:symbol/history?range=1mo|3mo|6mo|1y` — série histórica **real** (nunca gera curva sintética).
  - `GET /api/rankings` — rankings temáticos.
- **Inteligência Quantitativa & Bot**:
  - `GET /api/intelligence/rankings` — ranking quantitativo transparente + alertas de deterioração.
  - `GET /api/intelligence/recommendations` — histórico do bot diário + retorno % e taxa de acerto.
  - `GET /api/intelligence/sector-peers/:symbol` — empresas pares do mesmo setor.
  - `POST /api/intelligence/run` — dispara `engine/run_daily.py` sob demanda (rate limit `6/min`, cooldown `30s`, exige `ADMIN_API_KEY` em produção; em desenvolvimento aceita apenas loopback sem chave; flags privilegiadas seguem a mesma política; fallback limpo `503` em Docker).
- **Estudos, Listas & Carteira**:
  - `GET / PUT /api/notes/:symbol` e `GET /api/notes` — Caderno de Tese.
  - `GET / POST / DELETE /api/watchlists` e `POST / DELETE /api/watchlists/:id/items/:symbol` — Listas de acompanhamento.
  - `GET / POST / PUT / DELETE /api/investments` e `GET /api/investments/summary` — CRUD completo da **Minha Carteira** (`/carteira`) com consolidação automática de preço médio ponderado, alocação por setor e dividendos estimados (100% retrocompatível com a tabela `investments`).

---

## 6. Segurança, Fontes Gratuitas & Variáveis de Ambiente

### Controles de Segurança já Implementados
- **Backend**: `x-powered-by` desabilitado, headers (`nosniff`, `DENY`, `Permissions-Policy`, `CORP`, `HSTS` em prod), `trust proxy = 1` em prod, CORS allowlist (em dev permite qualquer porta `localhost`/`127.0.0.1`; bloqueia origens externas com `403`), limite de payload `32KB`, validação estrita de ticker B3 (`normalizeTicker`), rate limiters separados para leitura (`180/min`), escrita (`40/min`) e execução do motor (`6/min`).
- **Frontend**: `safeHttpUrl` (bloqueia `javascript:`/`data:`), `escapeCsvCell` (protege contra CSV Formula Injection), CSP estrita no Nginx de produção (`script-src 'self'`), zero `dangerouslySetInnerHTML`.
- **Autenticação**: JWT com `exp` válido obrigatório, tolerância de relógio configurável e validação de `iss`/`aud` quando `AUTH_JWT_ISSUER`/`AUTH_JWT_AUDIENCE` estão definidos. Em portal público, ative `REQUIRE_USER_AUTH=true` (com provedor configurado) ou `WRITE_API_KEY`/`READ_ONLY_MODE`, senão carteira/teses/listas ficam abertas.
- **Motor Python**: Gemini key via header `x-goog-api-key` (nunca na URL), Telegram com `parse_mode: "HTML"` e `html.escape()`, logs sem vazamento de segredos.
- **Docker**: containers `backend`, `frontend` e `engine` todos **non-root**; `backend` e `engine` alinhados no UID `1000`.

### Variáveis de Ambiente Opcionais (`backend/.env`)
Todas são opcionais para consulta do portal. Em produção, `ADMIN_API_KEY` é necessária apenas para disparar atualizações quantitativas remotamente:
```env
PORT=4000
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
# BRAPI_TOKEN=          # Gratuito em brapi.dev (sem token, histórico/dividendos gratuitos funcionam p/ PETR4, VALE3, ITUB4, MGLU3)
# BOLSAI_API_KEY=       # Gratuito (200 req/dia)
# TELEGRAM_BOT_TOKEN=   # Bot via @BotFather (gratuito)
# TELEGRAM_CHAT_ID=     # ID do chat/canal Telegram
# GEMINI_API_KEY=       # Opcional p/ resumo executivo via gemini-2.5-flash
# ADMIN_API_KEY=        # Obrigatória em produção para POST /api/intelligence/run
# METRICS_TOKEN=        # Proteção opcional p/ GET /api/metrics
# DATABASE_URL=         # Postgres em produção (ou POSTGRES_URL da Vercel); sem ele, SQLite local
# SUPABASE_JWT_SECRET=  # Auth multiusuário (HS256) — ou AUTH_JWKS_URL (Neon/JWKS)
# REQUIRE_USER_AUTH=    # true exige login em carteira/teses/listas
# AUTH_JWT_ISSUER=      # Opcional: valida iss do JWT (lista separada por vírgula)
# AUTH_JWT_AUDIENCE=    # Opcional: valida aud do JWT
# WRITE_API_KEY=        # Alternativa simples p/ proteger escrita em portal público
# READ_ONLY_MODE=       # true bloqueia toda escrita
```

---

## 7. Como Rodar e Validar Localmente

### Execução Local (Desenvolvimento)
```bash
# 1. Atualizar base de dados com o motor Python (opcional na 1ª vez; backend/data.db já está populado)
python3 engine/run_daily.py

# 2. Backend (Terminal 1 — porta 4000)
cd backend && npm install && npm run dev

# 3. Frontend (Terminal 2 — porta 3000 ou 3001)
cd frontend && npm install && npm run dev
```

### Execução via Docker Compose
```bash
docker compose up --build
# Frontend: http://localhost:3000 | Backend API: http://localhost:4000
```

### Suíte Completa de Testes (Estado Validado Atual)
```bash
cd backend && npm run lint && npm test
cd frontend && npm run lint && npm test && npm run build
ruff check engine && mypy engine
python3 -m unittest discover -s engine/tests -v
```

---

## 8. Padrões de UI/UX & UX Writing (Seguir em Novas Telas)
- **Paleta (benchmark TradingView/Bloomberg/Investing/Yahoo/XP/B3/Nubank/Inter: canvas neutro quase-preto no escuro e cinza pálido no claro, cor só para significado, um acento próprio; identidade petróleo + dourado, sem copiar hue de marca alheia)**: marca azul-petróleo (`--brand` fundo/borda, `--brand-text` texto, `--brand-ink` texto sobre a marca), dourado (`--gold`) só como acento pontual ("Flash", favoritos, rankings), alta verde-azulada (`--positive`) e baixa vermelho-alaranjada (`--negative`), sempre acompanhadas de sinal/seta (▲▼), nunca só cor. Fundos semânticos claros no tema escuro usam tinta escura (`--positive-ink` etc.), não branco. Tokens em `frontend/src/styles/tokens.css`, com contraste WCAG AA (>= 4.5:1) nos pares de texto dos dois temas — ao mudar uma cor, recalcule o contraste. Séries de gráfico: `--chart-1..5` (petróleo, verde, âmbar, violeta, rosa). Não hardcodar hex em componente: usar tokens (ou `color-mix` com token).
- **Valores ausentes**: sempre exibir `—` (travessão), nunca `N/D`, `-` ou `NaN`.
- **Cabeçalho de página**: usar `<span className="page-eyebrow">...</span>` acima do `<h1>`.
- **Sem jargão de infraestrutura** na UI (ex.: dizer *"Base Fundamentalista"* / *"B3 ao vivo"* / *"Atualizar Análises"* em vez de `static-baseline`, `SQLite` ou `Motor Python`).
- **KPI Strip**: páginas analíticas usam faixa de cards executivos com `borderTop: '3px solid ...'` e números com classe `.num` (`tabular-nums`).
- **Acessibilidade**: botões só com ícone devem ter `aria-label`; abas usam `role="tablist"` / `role="tab"` / `role="tabpanel"` com navegação por setas.

---

## 9. Próximas Evoluções Sugeridas (Backlog)
1. **Coleta CVM DFP automática semanal**: agendar `--with-cvm` no container `engine`/workflow e exibir data de atualização por fonte na tela `/inteligencia`.
2. **Exportação de Relatório PDF / Impressão limpa (`@media print`)**: ficha fundamentalista imprimível no detalhe do ativo e no comparador.
3. **Regras do React Compiler no ESLint** (`set-state-in-effect` etc.): hoje desativadas de propósito; adotar em rodada dedicada.
4. **Licença e autor dos commits**: definir licença do repositório e corrigir o autor "Your Name" no git config.

