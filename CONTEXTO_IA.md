# CONTEXTO_IA — Portal de Inteligência Financeira (Investimento Flash)

> **Como usar este documento em outra IA:** Anexe ou cole este arquivo no início da conversa e adicione ao final o que deseja construir, corrigir ou evoluir. Ele contém a arquitetura, regras de negócio, schema do banco, endpoints, decisões de segurança e padrões visuais implementados até a entrega v4.

---

## 0. Prompt Inicial Recomendado (copie e cole junto com este arquivo)

```text
Você vai atuar como Arquiteto de Software e Desenvolvedor Sênior no projeto Investimento Flash descrito no documento CONTEXTO_IA.md abaixo.

REGRAS OBRIGATÓRIAS:
1. NÃO comece do zero — evolua o código existente preservando rotas (inclusive os redirecionamentos das rotas antigas), tabelas (SQLite local / Postgres em produção) e funcionalidades atuais.
2. Interface enxuta: a navegação principal tem só 4 seções (Hoje, Explorar, Inteligência, Carteira). Não crie novas seções de menu sem justificativa forte; funcionalidades novas entram dentro de uma seção existente.
3. NUNCA invente dados financeiros (cotações, histórico, dividendos ou indicadores). Se um dado não estiver disponível, retorne `null` na API e exiba `—` na interface, sempre com fonte e frescor do dado quando houver.
4. Posicionamento educacional/informativo: nunca prometa rentabilidade, nunca apresente alerta, ranking ou score como recomendação personalizada de compra/venda. Alertas disparam pelos critérios definidos pelo próprio usuário.
5. Nunca exponha chaves/tokens no código-fonte ou na URL/logs; use apenas variáveis de ambiente (.env). Sem credencial (Telegram/pagamento), o recurso entra em modo degradado/demonstração rotulado — nunca finge funcionar nem cobra.
6. Mantenha os textos da interface em português claro e profissional (UX Writing sem jargão técnico como "SQLite", "engine/run_daily.py" ou "brapi-live").
7. Caso use IA generativa, prefira o modelo `gemini-2.5-flash` apenas para explicar resultados já calculados pelo motor determinístico.
8. Ao final de qualquer alteração, execute lint (ESLint/Ruff/mypy), todos os testes (backend, frontend e engine Python) e o build do frontend.

Minha solicitação agora é: [DESCREVA AQUI SUA TAREFA]
```

---

## 1. Visão Geral do Projeto

O **Investimento Flash** é uma plataforma web de inteligência financeira focada no mercado brasileiro (**B3**), com planos **Free/Pro**, composta por 3 camadas integradas por banco **SQLite (modo WAL) no uso local** ou **PostgreSQL (Supabase/Neon) em produção**:

1. **Frontend (`frontend/`)**: SPA em **React 18 + React Router 7 + Vite 7**, tema claro/escuro, PWA, busca rápida (`Ctrl+K` / `/`), gráficos SVG sem dependências pesadas e acessibilidade WCAG AA. Navegação enxuta em **4 seções** (ver §3); rotas antigas redirecionam.
2. **Backend (`backend/`)**: API REST em **Node.js 26 + Express 4**, `fetch` nativo, SQLite local (`sqlite3` v6) ou Postgres (`pg`) via `DATABASE_URL`/`POSTGRES_URL`, cache (memória ou Upstash opcional), autenticação multiusuário opcional (Supabase HS256 ou JWKS Neon/RS256/ES256/EdDSA), headers/CORS/rate limiting, telemetria estruturada, alertas pessoais, vínculo Telegram, planos/pagamento por abstração configurável e LGPD básico.
3. **Motor Quantitativo & Bot Diário (`engine/`)**: Pipeline em **Python 3.12 puro (apenas biblioteca padrão — zero `pip install`)** que coleta dados públicos (Banco Central, CVM, brapi.dev), calcula scores auditáveis de 0–100, detecta deterioração financeira, envia relatórios formatados ao Telegram e avalia historicamente o desempenho das sugestões.

**Posicionamento (regra de produto):** ferramenta educacional/informativa. Recomendação personalizada é atividade regulada (CVM); o produto não promete rentabilidade, alertas são critérios do usuário e o ranking é metodologia transparente. Termos/Privacidade são **minuta** para revisão jurídica.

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

## 3. Estrutura, Seções e Rotas

### 3.1 Navegação principal (4 seções — não expandir sem justificativa)

| Seção | Conteúdo |
|---|---|
| **Hoje** | Mercado do dia: macro BCB, termômetro B3, mapa de calor, destaques e rankings |
| **Explorar** | Screening de ações, FIIs/ETFs, detalhe do ativo, comparador, busca |
| **Inteligência** | Ranking quantitativo, deterioração, agenda de dividendos, histórico do bot, metodologia |
| **Carteira** | Posições/transações, listas/favoritos, caderno de tese, alertas pessoais, importação CSV, conta/plano |

- **Rotas antigas redirecionam** para a seção/tela equivalente (ex.: antigas páginas soltas de ações, comparar, projeções, estudos, agenda e recomendações). Ao criar rota nova, ela vive dentro de uma seção; ao aposentar uma, deixe redirecionamento.
- **Onboarding enxuto**: poucos passos, dispensável, nunca bloqueia o uso.
- **Favorito único**: um único conceito/gesto de favorito em todo o produto (não criar mecanismos paralelos).
- **Frescor/fonte do dado**: telas com dado de mercado exibem fonte e quando foi atualizado; cotação pode ter atraso e isso deve estar visível, não escondido.

### 3.2 Estrutura de pastas (resumo)

```text
investimento/
├── README.md / CONTEXTO_IA.md / MELHORIAS.md
├── docker-compose.yml / vercel.json / api/index.js (entrypoint serverless legado)
├── .github/workflows/                # ci.yml, daily-engine.yml
├── supabase/                         # schema.sql, rls-multiusuario.sql (opcional)
├── backend/
│   ├── .env.example
│   ├── data.db                            # SQLite compartilhado (WAL)
│   ├── src/
│   │   ├── index.js / app.js              # entrypoint, Express, rate limit, health/metrics
│   │   ├── models/db.js                   # schema idempotente (SQLite/Postgres)
│   │   ├── middleware/                    # security.js, observability.js, auth.js
│   │   ├── utils/validation.js
│   │   ├── services/                      # brapi, bcb, bolsai, alerts, telegram, billing, importCsv, cacheStore
│   │   └── routes/                        # market, indicators, rankings, search, assets,
│   │                                      # intelligence, watchlists, notes, investments,
│   │                                      # alerts, bot, billing, account, import
│   └── tests/                             # node:test
├── frontend/
│   ├── nginx.conf                         # proxy /api/, CSP produção, SPA fallback
│   └── src/
│       ├── App.jsx                        # router (4 seções + redirects), tema, skip-link
│       ├── api.js
│       ├── styles/                        # tokens.css + theme.css + editorial.css
│       ├── components/                    # CommandPalette, MarketHeatmap,
│       │                                  # PriceChart, RadarChart, DividendsPanel, etc.
│       └── pages/                         # telas das 4 seções + detalhe do ativo + conta
└── engine/
    ├── run_daily.py                       # orquestrador CLI
    ├── analyzer.py                        # score 0-100, ranking, deterioração
    ├── collectors/                        # bcb, market (brapi), cvm, cvm_fii, cvm_events
    ├── bot/                               # daily_bot.py, evaluator.py, target_alerts.py
    └── tests/test_engine.py
```

---

## 4. Banco de Dados (SQLite local / PostgreSQL em produção)

Local: `backend/data.db` com `PRAGMA journal_mode = WAL`, `busy_timeout = 5000` e `foreign_keys = ON`. Produção: Postgres (Supabase/Neon) via `DATABASE_URL`/`POSTGRES_URL`; o backend cria o schema de forma idempotente (`backend/src/models/db.js`). Tabelas de usuário têm `user_id` (padrão `'default'` no modo pessoal).

### Tabelas existentes (manter compatibilidade retroativa)
1. **`investments`**: `id, user_id, symbol, quantity, avg_price, current_price`
2. **`stock_notes`**: `(user_id, symbol) PK, thesis, risks, target_price, checklist (JSON), updated_at`
3. **`assets`**: `symbol (PK), name, asset_type ('stock'|'fii'|'etf'), sector, subsector, cnpj, logo, price, change_pct, volume, market_cap, source, updated_at`
4. **`fundamentals`**: indicadores fundamentalistas por `symbol (PK)` + `source, reference_date, updated_at`
5. **`price_history`**: `(symbol, date) PK, open, high, low, close, volume, source`
6. **`dividends`**: `(symbol, pay_date, type) PK, amount, source`
7. **`macro_indicators`**: `key (PK), name, value, unit, ref_date, source, updated_at`
8. **`watchlists`** / **`watchlist_items`**: listas por usuário e seus itens (FK cascade)
9. **`quant_rankings`**: score 0–100, 5 pilares, flags de deterioração, explicação
10. **`bot_recommendations`**: histórico do bot diário + avaliação de retorno posterior
11. **`corporate_events`**: comunicados CVM IPE por ativo/data/categoria
12. **`fundamentals_history`**: demonstrativos anuais CVM por `(symbol, fiscal_year)`
13. **`portfolio_snapshots`** / **`portfolio_transactions`**: curva patrimonial e transações por usuário

### Tabelas novas (v4)
14. **`user_alerts`**: alertas pessoais por usuário — tipo (`price` | `change_pct` | `dividend` | `score_deterioration`), símbolo, critério/valor definido pelo usuário, ativo/inativo, timestamps. Limite por plano aplicado na criação (ver §6).
15. **`alert_events`**: disparos de alertas (qual alerta, quando, valor observado, canal de entrega) — histórico/auditoria, sem re-disparo duplicado do mesmo evento.
16. **`telegram_links`**: vínculo usuário ↔ chat do Telegram + preferências de notificação.
17. **`telegram_link_codes`**: códigos de vínculo de **uso único** e curta validade (consumidos/expirados não reutilizáveis).
18. **`user_subscriptions`**: plano do usuário (`free` | `pro`), status e dados do provedor de pagamento (sem dados de cartão — isso fica no provedor).
19. **`user_profiles`**: perfil/preferências da conta (incl. estado do onboarding).

---

## 5. API REST (Backend — Porta `4000`)

### Mercado, ativos e inteligência (existentes)
- `GET /api/health`, `GET /api/auth/status`, `GET /api/openapi.json`, `GET /api/metrics` (protegido)
- `GET /api/market`, `GET /api/macro` (BCB SGS), `GET /api/assets?type=stock|fii|etf&q=`, `GET /api/assets/:symbol/dividends`, `GET /api/search?q=`
- `GET /api/indicators`, `GET /api/indicators/:symbol`, `GET /api/indicators/:symbol/history?range=1d|5d|1mo|3mo|6mo|1y|5y` (série **real**, nunca sintética; período inválido retorna 400), `GET /api/rankings`
- `GET /api/intelligence/rankings`, `GET /api/intelligence/recommendations`, `GET /api/intelligence/sector-peers/:symbol`
- `POST /api/intelligence/run` — dispara o motor (rate limit, cooldown, `ADMIN_API_KEY` em produção; loopback em dev)
- `GET/PUT /api/notes/:symbol`, `GET/POST/DELETE /api/watchlists` (+ itens), CRUD `/api/investments` e `GET /api/investments/summary`

### Novos (v4)
- **Alertas**: `GET/POST /api/alerts`, `PUT/DELETE /api/alerts/:id` — CRUD dos alertas pessoais; criação valida o limite do plano e retorna erro claro ao exceder.
- **Bot Telegram**: sob `/api/bot/*` — gerar código de vínculo, consultar vínculo, salvar preferências, desvincular e o **webhook** de comandos (validado por `TELEGRAM_WEBHOOK_SECRET`).
- **Planos/pagamento**: sob `/api/billing/*` — plano/limites atuais, início de checkout e **webhook** do provedor (validado por `PAYMENT_WEBHOOK_SECRET`).
- **Conta/LGPD**: sob `/api/account/*` — exportar os dados do usuário e apagar conta/dados.
- **Importação**: sob `/api/import/portfolio/*` — enviar CSV (B3/CEI/corretoras), receber **prévia** do que será importado e confirmar; nada grava sem confirmação.

> Caminhos e payloads exatos: a fonte da verdade é `GET /api/openapi.json`. Não documente endpoint novo sem registrá-lo lá.

---

## 6. Regras de Negócio (v4)

- **Limites por plano** (aplicados no backend, nunca só na UI): **Free** = 3 alertas **ativos** (pausados não contam; reativar confere o limite e pode retornar 402), 10 favoritos, 1 lista; **Pro** = 50 alertas ativos, 200 favoritos, 20 listas. Ao exceder, erro claro indicando o limite — sem apagar dados existentes em downgrade sem aviso.
- **Alertas são critérios do usuário**: tipos preço/variação/dividendo/deterioração de score; o sistema avisa que o critério foi atingido, sem linguagem de recomendação ("compre/venda") e sem promessa de resultado.
- **Telegram em modo degradado**: sem `TELEGRAM_BOT_TOKEN`, vínculo/envio ficam indisponíveis com mensagem honesta; o restante do produto funciona. Código de vínculo é de uso único e expira.
- **Pagamento em demonstração nunca cobra**: com `BILLING_DEMO_MODE` ativo, o fluxo é simulado e **rotulado como demonstração** na UI e nas respostas; cobrança real só com provedor configurado (`PAYMENT_PROVIDER`/`PAYMENT_CHECKOUT_URL`/`PAYMENT_WEBHOOK_SECRET`) e demo desligado.
- **Preços de assinatura não estão definidos neste documento** — não invente valores em código, UI ou docs; limites sim, preço só quando o Daniel definir.
- **Importação CSV**: sempre prévia + confirmação; arquivo inválido não altera a carteira.
- **LGPD**: exportação contém os dados do próprio usuário; exclusão apaga os dados pessoais e desvincula o Telegram. Termos/Privacidade são minuta até revisão jurídica.
- **Dados**: nunca inventar; `null` na API, `—` na UI, com fonte/frescor. Licença comercial da brapi exige acordo para redistribuição — não assumir uso comercial liberado.

---

## 7. Segurança & Variáveis de Ambiente

### Controles já implementados
- **Backend**: `x-powered-by` desabilitado, headers de segurança, `trust proxy = 1` em prod, CORS allowlist, limite de payload `32KB`, validação estrita de ticker, rate limiters separados (leitura/escrita/motor).
- **Frontend**: `safeHttpUrl`, `escapeCsvCell` (anti CSV injection), CSP estrita no Nginx, zero `dangerouslySetInnerHTML`.
- **Autenticação**: JWT com `exp` obrigatório e validação de `iss`/`aud` quando configurados. Em portal público, `REQUIRE_USER_AUTH=true` ou `WRITE_API_KEY`/`READ_ONLY_MODE`.
- **Webhooks** (Telegram e pagamento): validar sempre o segredo configurado; rejeitar sem segredo válido em produção.
- **Motor Python**: Gemini key via header, Telegram com `html.escape()`, logs sem segredos.
- **Docker**: containers non-root.

### Variáveis de ambiente (`backend/.env` — ver `.env.example`)
```env
PORT=4000
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
# BRAPI_TOKEN=               # cotações brapi.dev
# BOLSAI_API_KEY=            # fundamentos complementares (opcional)
# GEMINI_API_KEY=            # resumo opcional via gemini-2.5-flash
# DATABASE_URL=              # Postgres em produção; sem ele, SQLite local
# SUPABASE_JWT_SECRET=       # auth HS256 — ou AUTH_JWKS_URL (Neon/JWKS)
# REQUIRE_USER_AUTH=         # true exige login nas áreas do usuário
# AUTH_JWT_ISSUER= / AUTH_JWT_AUDIENCE=
# WRITE_API_KEY= / READ_ONLY_MODE= / ADMIN_API_KEY= / METRICS_TOKEN=
# TELEGRAM_BOT_TOKEN=        # bot pessoal (BotFather)
# TELEGRAM_BOT_USERNAME=     # @usuario do bot
# TELEGRAM_WEBHOOK_SECRET=   # valida o webhook do Telegram
# TELEGRAM_CHAT_ID=          # apenas relatório diário antigo (chat fixo)
# PAYMENT_PROVIDER=          # provedor de pagamento escolhido
# PAYMENT_CHECKOUT_URL=      # URL de checkout do provedor
# PAYMENT_WEBHOOK_SECRET=    # valida os avisos do provedor
# BILLING_DEMO_MODE=         # true = demonstração rotulada, nunca cobra
```

---

## 8. Como Rodar e Validar Localmente

```bash
python3 engine/run_daily.py                 # opcional na 1ª vez
cd backend && npm install && npm run dev    # porta 4000
cd frontend && npm install && npm run dev   # porta 3000
# ou: docker compose up --build
```

Suíte completa:
```bash
cd backend && npm run lint && npm test
cd frontend && npm run lint && npm test && npm run build
ruff check engine && mypy engine
python3 -m unittest discover -s engine/tests -v
```

---

## 9. Padrões de UI/UX & UX Writing

- **Enxuto por padrão**: 4 seções, favorito único, onboarding curto e dispensável. Funcionalidade nova entra numa seção existente; não criar tela/menu novo por reflexo.
- **Frescor do dado**: exibir fonte e atualização junto ao dado de mercado; atraso de cotação visível.
- **Paleta**: canvas neutro (quase-preto no escuro, cinza pálido no claro), marca azul-petróleo (`--brand`/`--brand-text`/`--brand-ink`), dourado (`--gold`) só como acento pontual, alta verde-azulada (`--positive`) e baixa vermelho-alaranjada (`--negative`) sempre com sinal/seta (▲▼), nunca só cor. Tokens em `frontend/src/styles/tokens.css`, contraste WCAG AA nos dois temas — ao mudar cor, recalcule o contraste. Não hardcodar hex em componente.
- **Valores ausentes**: sempre `—`, nunca `N/D`, `-` ou `NaN`.
- **Cabeçalho de página**: `<span className="page-eyebrow">...</span>` acima do `<h1>`.
- **Sem jargão de infraestrutura** na UI e **sem linguagem de recomendação/promessa** (nada de "compre agora", "rentabilidade garantida" ou superlativos de marketing).
- **Acessibilidade**: botões só com ícone têm `aria-label`; abas com `role="tablist"`/`tab`/`tabpanel` e navegação por setas; foco visível; `prefers-reduced-motion`.

---

## 10. Pendências e Backlog

**Depende do Daniel:** revisão jurídica/CVM e dos Termos/Privacidade (minuta), licença comercial de dados (brapi), licença do código, autor dos commits, variáveis de produção (`REQUIRE_USER_AUTH`/`WRITE_API_KEY`/`ADMIN_API_KEY`), preços dos planos, revisão visual claro/escuro. Detalhes em `MELHORIAS.md`.

**Backlog técnico sugerido:**
1. Coleta CVM DFP automática semanal e data de atualização por fonte na Inteligência.
2. Exportação de relatório PDF / impressão limpa (`@media print`).
3. Regras do React Compiler no ESLint, em rodada dedicada.
