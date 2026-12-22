# Investimento Flash — Portal de Inteligência Financeira (B3)

Plataforma de inteligência financeira e acompanhamento do mercado brasileiro
(**Ações, FIIs, ETFs e Macroeconomia**), com interface enxuta em 4 seções,
alertas pessoais, bot no Telegram e planos Free/Pro.

> Conteúdo estritamente informativo e educacional: **não constitui
> recomendação de investimento** e não promete rentabilidade. Cotações podem
> ter atraso conforme a fonte — as telas indicam fonte e frescor do dado.
> Dado indisponível é exibido como `—` (nunca inventado).

## Navegação (4 seções)

- **Hoje**: painel macro oficial do **Banco Central (Selic, IPCA 12m, IPCA
  mensal, Dólar PTAX)**, termômetro da B3, mapa de calor, destaques e
  rankings do dia.
- **Explorar**: screening de ações (P/L, P/VP, DY, ROE, setor, viabilidade),
  FIIs e ETFs, detalhe do ativo (gráfico histórico real, indicadores com
  tooltips educativos, Preço Justo Graham & Bazin, simuladores) e comparador
  de até 5 ativos com pares do setor.
- **Inteligência**: ranking quantitativo transparente em 5 pilares (motor
  próprio em Python), alertas de deterioração, agenda de dividendos,
  histórico do bot diário com avaliação posterior e metodologia.
- **Carteira**: posições e preço médio, transações, alocação, evolução
  patrimonial, listas/favoritos, caderno de tese, **alertas pessoais** e
  **importação por CSV**.

Rotas antigas redirecionam para a seção equivalente. Há ainda onboarding
enxuto, busca rápida (`Ctrl+K` ou `/`), temas claro/escuro, PWA e layout
responsivo.

## Recursos

- **Alertas pessoais**: preço, variação, dividendo e deterioração de score,
  criados e gerenciados pelo usuário (CRUD). O alerta dispara pelo critério
  que você definiu — não é recomendação de compra ou venda.
- **Bot no Telegram**: vínculo da conta por **código de uso único**,
  preferências por usuário e comandos via webhook. Sem token configurado, o
  recurso fica indisponível e o restante do site funciona normalmente.
- **Planos Free/Pro** com limites aplicados no backend:

  | Recurso | Free | Pro |
  |---|---|---|
  | Alertas ativos | 3 | 50 |
  | Favoritos | 10 | 200 |
  | Listas | 1 | 20 |

  Pagamento por provedor configurável via ambiente, com **modo
  demonstração rotulado** que nunca cobra.
- **Importação de carteira CSV** (B3/CEI e corretoras) com prévia para
  revisão antes de confirmar.
- **LGPD básico**: exportar os próprios dados e apagar conta/dados; Termos
  de Uso e Política de Privacidade disponíveis como **minuta** para revisão
  jurídica.
- **Autenticação multiusuário (opcional)**: login com isolamento de
  carteira, teses, listas e alertas por usuário (Supabase Auth HS256 ou
  JWKS/Neon Auth).

## Fontes de Dados

| Fonte | Uso no Projeto | Chave Necessária |
|---|---|---|
| **Banco Central (SGS)** | Meta Selic (`432`), IPCA 12m (`13522`), IPCA mensal (`433`), Dólar PTAX (`10813`) | Não (ODbL, livre) |
| **CVM Dados Abertos** | Balanços oficiais anuais **DFP** (DRE / Patrimônio Líquido) via `engine/collectors/cvm_collector.py` | Não (ODbL, livre) |
| **brapi.dev** | Cotações e listagens de Ações, FIIs e ETFs + 4 ativos completos sem token | Opcional (`BRAPI_TOKEN`) |
| **bolsai.com** *(opcional)* | Enriquecimento complementar de fundamentos (200 req/dia free, cache 24h) | Opcional (`BOLSAI_API_KEY`) |
| **Telegram Bot API** *(opcional)* | Bot pessoal (vínculo, alertas, comandos) e relatório diário | Opcional (ver variáveis abaixo) |

> Uso comercial: verifique a licença de cada fonte antes de vender
> assinaturas — a brapi, por exemplo, exige acordo para redistribuição
> comercial. Cotações podem ter atraso.

## Como Rodar Localmente

### 1. Instalar dependências (Node 26 e Python 3.12+)
```bash
cd backend && npm install
cd ../frontend && npm install
```
*(O motor em Python usa apenas a biblioteca padrão do Python 3.12 — zero `pip install` necessário!)*

### 2. Configurar variáveis de ambiente (opcional)
```bash
cp backend/.env.example backend/.env
```

Principais variáveis (todas opcionais para consultar o portal localmente):

```env
# Dados
# BRAPI_TOKEN=               # cotações brapi.dev além do plano sem token
# BOLSAI_API_KEY=            # fundamentos complementares (opcional)
# DATABASE_URL=              # Postgres em produção; sem ele, SQLite local

# Autenticação e proteção de escrita
# REQUIRE_USER_AUTH=         # true exige login nas áreas do usuário
# SUPABASE_JWT_SECRET=       # auth HS256 — ou AUTH_JWKS_URL (Neon/JWKS)
# WRITE_API_KEY=             # alternativa simples p/ proteger escrita
# READ_ONLY_MODE=            # true bloqueia toda escrita
# ADMIN_API_KEY=             # disparo remoto do motor quantitativo

# Telegram (bot pessoal)
# TELEGRAM_BOT_TOKEN=        # token do bot criado no @BotFather
# TELEGRAM_BOT_USERNAME=     # @usuario do bot
# TELEGRAM_WEBHOOK_SECRET=   # segredo que valida o webhook

# Pagamento (planos Free/Pro)
# PAYMENT_PROVIDER=          # provedor escolhido
# PAYMENT_CHECKOUT_URL=      # URL de checkout do provedor
# PAYMENT_WEBHOOK_SECRET=    # segredo que valida os avisos do provedor
# BILLING_DEMO_MODE=         # true = demonstração rotulada, nunca cobra
```

Detalhes de como criar o bot e registrar webhooks: veja `MELHORIAS.md`.

### 3. Executar o Motor Quantitativo & Bot Diário (Python)
```bash
python3 engine/run_daily.py                # coleta BCB + brapi e calcula o ranking
python3 engine/run_daily.py --with-cvm     # + DFP oficial da CVM
python3 engine/run_daily.py --send-telegram  # + relatório diário no Telegram
```

### 4. Iniciar Backend e Frontend
```bash
cd backend && npm run dev    # Terminal 1 — porta 4000
cd frontend && npm run dev   # Terminal 2 — porta 3000
```

### Ou via Docker Compose
```bash
docker compose up --build
```

## Executar Todos os Testes

```bash
cd backend && npm run lint && npm test
cd frontend && npm run lint && npm test && npm run build
ruff check engine && mypy engine  # opcional, requer pip install ruff==0.17.8 mypy==2.5.0
python3 -m unittest discover -s engine/tests -v
```

Os mesmos testes (mais o smoke E2E com Playwright) rodam no CI a cada
push/pull request.

## Checklist de produção (enxuto)

- [ ] `REQUIRE_USER_AUTH=true` com provedor de auth configurado (ou
      `WRITE_API_KEY`/`READ_ONLY_MODE` em portal somente leitura) — sem isso,
      dados do usuário padrão ficam acessíveis a qualquer visitante.
- [ ] `ADMIN_API_KEY` forte; segredos só no gerenciador da hospedagem,
      nunca no Git.
- [ ] Postgres via `DATABASE_URL` e backup definido.
- [ ] Telegram: token/username/secret definidos e webhook registrado em
      HTTPS (se for usar o bot).
- [ ] Pagamento: provedor e webhook configurados; `BILLING_DEMO_MODE`
      desligado somente quando for cobrar de verdade.
- [ ] Licença comercial das fontes de dados e revisão jurídica (Termos/
      Privacidade são minuta) antes de vender planos.
- [ ] Revisão visual nos temas claro/escuro e no celular.

## Endpoints da API (principais)

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/api/macro` / `/api/market` / `/api/rankings` | Macro BCB, termômetro/mapa de calor e rankings do pregão |
| `GET` | `/api/v2/quotes?symbols=PETR4,VALE3` | Cotações de até 20 tickers |
| `GET` | `/api/assets?type=fii\|etf\|stock` | Listagem unificada de FIIs, ETFs e Ações |
| `GET` | `/api/indicators` / `/api/indicators/:symbol` | Screening e análise detalhada do ativo |
| `GET` | `/api/intelligence/rankings` | Ranking quantitativo + deterioração |
| `GET/POST/PUT/DELETE` | `/api/alerts` | Alertas pessoais do usuário |
| `GET/POST` | `/api/bot/*` | Vínculo Telegram, preferências e webhook |
| `GET/POST` | `/api/billing/*` | Plano atual, checkout e webhook de pagamento |
| `GET/POST/DELETE` | `/api/account/*` | Exportar/apagar dados (LGPD) |
| `POST` | `/api/import/portfolio/*` | Importação CSV com prévia e confirmação |
| `GET/POST/DELETE` | `/api/watchlists` | Listas de acompanhamento |
| `GET` | `/api/health` / `/api/openapi.json` | Saúde do serviço e especificação da API |

## Arquitetura

- **Frontend** (`frontend/`): React 18 + React Router 7 + Vite 7, design
  system próprio em `frontend/src/styles/`, temas claro/escuro, paleta
  azul-petróleo + dourado sobre canvas neutro com contraste WCAG AA.
- **Backend** (`backend/`): Express 4 em Node 26; SQLite local e PostgreSQL
  (Supabase/Neon) em produção, com isolamento por `user_id` e limites de
  plano aplicados no servidor.
- **Motor quantitativo** (`engine/`): Python 3.12 (biblioteca padrão) que
  coleta BCB/CVM/brapi, calcula rankings e roda diariamente via GitHub
  Actions.
- **Deploy**: Vercel (`vercel.json`) ou Docker Compose (containers
  non-root). CI roda lint, testes de backend/frontend/engine e E2E.
