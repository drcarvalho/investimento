# Melhorias aplicadas — Investimento Flash (entrega completa)

Resumo do que foi melhorado sobre o `main` original, em três rodadas. Nada foi
enviado ao GitHub: revise, teste e commite quando quiser.

## 1. Design system, UI/UX e acessibilidade

- Tokens de espaçamento, layout, altura de controles, anel de foco e linhas
  alternadas de tabela; fundo com gradientes radiais sutis nos dois temas.
- Navbar com blur, link ativo mais claro; cards, botões, chips e inputs com
  alturas e acabamento consistentes.
- Tabelas com cabeçalho fixo ao rolar, zebra suave, hover/`focus-within` e
  números tabulares alinhados à direita.
- Estados de carregamento/vazio/erro padronizados; carregamento anunciado
  para leitores de tela.
- Foco de teclado mais visível, alvos de toque de 44px, navegação mobile
  mais confortável, `prefers-reduced-motion` parando o ticker de verdade,
  suporte a `prefers-contrast: more` e `forced-colors` (alto contraste).

## 2. Paleta de cores (benchmark dos sites tops + identidade própria)

Benchmark pesquisado (fontes públicas): **TradingView** (canvas azul-preto/
grafite, alta teal, baixa vermelho-coral, azul só para ação/seleção),
**Bloomberg** (preto/branco, amarelo-assinatura como acento, verde/vermelho
só nos dados, azul de link), **Investing.com** (preto/carvão + laranja-âmbar
de marca, verde/vermelho nas tabelas), **Yahoo Finance** (branco/cinza claro,
roxo de marca, verde/vermelho de mercado), **XP** (quase-preto + amarelo-
dourado), **B3** (azul-marinho + azul-céu), **Nubank** (roxo único) e
**Inter** (laranja único). Padrão comum: canvas neutro (quase-preto no
escuro, branco/cinza pálido no claro), cor reservada para significado
(alta/baixa/ação) e **um** acento próprio reconhecível. Roxo do Nubank,
laranja do Inter e amarelo da XP são identidades deles — não foram copiados;
o que foi transplantado é o sistema, não a marca.

A paleta anterior ao benchmark de template (azul/emerald genéricos) tinha
falhas de contraste (3,68:1 e 3,19:1, abaixo do WCAG AA de 4,5:1). A
identidade final mantém **azul-petróleo + dourado pontual** (família do azul
da B3, acento na lógica Bloomberg/XP/Investing), refinada pelo benchmark:
canvas escuro mais neutro grafite azul-preto, canvas claro cinza neutro,
tinta quase-preta e alta/baixa mais vivas no espírito teal/coral do
TradingView — sempre com contraste AA calculado por script:

| Papel | Claro | Escuro | Contraste (texto s/ canvas–surface) |
|---|---|---|---|
| Canvas / surface | `#F4F6F8` / `#FFFFFF` | `#0A0F14` / `#121A22` | texto primário 16,1–17,9:1 |
| Texto muted/subtle | `#425A68` / `#4A6271` | `#A9BAC6` / `#9DB0BE` | 5,9–8,8:1 |
| Marca (petróleo) | `#0A5C7E` | fundo `#2A9BC4`, texto `#6CC7E8` | texto 6,8–10,1:1; tinta s/ marca 5,8–7,4:1 |
| Alta (verde-azulado) | `#067A5B` | `#2EBD85` | 4,9:1 / 8,0:1 |
| Baixa (vermelho-coral) | `#C23B2A` | `#FF6B5E` | 4,9:1 / 6,9:1 |
| Aviso | `#8F5700` | `#F5B544` | 5,5:1 / 10,6:1 |
| Info | `#2563A8` | `#6CB6E8` | 5,7:1 / 8,7:1 |
| Dourado (acento) | `#8A5A00` | `#F2C14E` | 5,5:1 / 11,5:1 |
| Gráficos 1–5 | petróleo, verde, âmbar, violeta, rosa | versões claras | ≥ 3,3:1 sobre canvas |

- `--brand` (fundo/borda), `--brand-text` (texto) e `--brand-ink` (texto
  sobre a marca) separados; fundos semânticos claros no tema escuro usam
  tinta escura (`--positive-ink` etc.), não branco.
- Alta/baixa sempre com sinal/seta (▲▼), nunca só cor — inclusive no mapa
  de calor, cujo percentual usa texto primário (AA sobre o fundo tingido).
- Cores hardcoded alinhadas aos tokens (heatmap via `color-mix`, logos de
  ativos, toasts, rankings, `theme-color`, manifest, ícone PWA e OG).

## 3. Segurança

- JWT: `exp` válido obrigatório, tolerância de relógio configurável e
  validação de `iss`/`aud` quando `AUTH_JWT_ISSUER`/`AUTH_JWT_AUDIENCE`
  estão definidos (documentado em `backend/.env.example`, com testes).

## 4. Qualidade de código e limpeza do repositório

- ESLint (flat config) no frontend e no backend, scripts `npm run lint` e
  passo de lint no CI. Erros reais corrigidos (imports mortos, função
  morta, `cause` em erros). Restam 6 warnings `exhaustive-deps` conhecidos.
  As regras do React Compiler ficam para uma rodada dedicada.
- Prettier com config mínima (`.prettierrc.json`) e script `format` no
  frontend — sem reformatação em massa.
- Engine Python: Ruff e mypy rodados e limpos (imports, `datetime.UTC`,
  genéricos PEP 695, 4 correções de tipo), com passo no CI.
- `.agents/skills`: removidas 41 skills de tecnologias que o projeto não
  usa (C#, .NET, Go, Rust, Java, PHP, Ruby, Flutter, iOS, Django, FastAPI,
  Next.js, Kubernetes etc.). Mantidas 12 do stack real (React, frontend,
  JavaScript, Node, API, segurança, Python e testes). Critério: skill só
  fica se descreve tecnologia presente no código.

## 5. Documentação e SEO/PWA

- `README.md` atualizado (Node 26, páginas atuais, auth, checklist de
  produção, lint/testes, paleta).
- `CONTEXTO_IA.md` atualizado para a realidade (Node 26, Postgres, auth,
  páginas novas, paleta e regras de contraste, testes/lint atuais).
- Sitemap com `/agenda-dividendos`; `theme-color`, manifest e ícone na
  nova paleta.

## Como rodar e testar

```bash
cd backend && npm ci && npm run lint && npm test && npm run dev   # porta 4000
cd frontend && npm ci && npm run lint && npm test && npm run build && npm run dev  # porta 3000
python3 -m unittest discover -s engine/tests -v
ruff check engine && mypy engine   # opcional: pip install ruff mypy
# ou tudo via Docker:
docker compose up --build
```

Validação desta entrega: backend 46/46, frontend 11/11 + build Vite ok,
engine Python 18/18, ESLint 0 erros (6 warnings), Ruff e mypy limpos.
O E2E Playwright continua rodando no CI.

## Depende de você

1. **Licença** do repositório (não foi escolhida por você).
2. **Autor dos commits**: hoje está "Your Name" — ajuste `git config
   user.name`/`user.email` antes do próximo commit.
3. **Variáveis de produção**: em portal público, ative
   `REQUIRE_USER_AUTH=true` (com Supabase/JWKS) ou `WRITE_API_KEY` /
   `READ_ONLY_MODE`, e defina `ADMIN_API_KEY` forte. Veja
   `backend/.env.example`.
4. Revisar o visual nos dois temas e commitar/push quando aprovar.
