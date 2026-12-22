# Melhorias aplicadas — Investimento Flash (entrega completa)

Resumo do que foi melhorado sobre o `main` original, em duas rodadas. Nada foi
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

## 2. Nova paleta de cores (identidade própria)

A paleta anterior era o azul/emerald genérico de template (Tailwind
`#2563eb`/`#3B82F6`/`#10B981`) e tinha falhas de contraste: branco sobre o
azul do tema escuro dava 3,68:1 e o dourado claro sobre branco, 3,19:1
(ambos abaixo do WCAG AA de 4,5:1 para texto).

Nova identidade **azul-petróleo profundo + dourado pontual**, em
`frontend/src/styles/tokens.css`, com contraste calculado por script:

| Papel | Claro | Escuro | Contraste (texto) |
|---|---|---|---|
| Canvas / surface | `#EDF2F4` / `#FFFFFF` | `#07151D` / `#0E2230` | texto primário 14,2–17,2:1 |
| Texto muted/subtle | `#3F5B69` / `#46626F` | `#AEC3CC` / `#9FB6C1` | 5,8–10,1:1 |
| Marca (petróleo) | `#0B5E75` | fundo `#2E9BB8`, texto `#63C7E0` | 7,3:1 / 5,0–8,4:1 |
| Alta (verde-azulado) | `#076B4E` | `#35C48D` | 6,5:1 / 7,3:1 |
| Baixa (vermelho-alaranjado) | `#B83A22` | `#FF7A66` | 5,7:1 / 6,4:1 |
| Aviso | `#8F5700` | `#F5B544` | 6,0:1 / 9,0:1 |
| Info | `#2F5D8A` | `#6CB6E8` | 6,9:1 / 7,4:1 |
| Dourado (acento) | `#8A5A00` | `#E8B84B` | 5,9:1 / 8,8:1 |
| Gráficos 1–5 | petróleo, verde, âmbar, violeta, rosa | versões claras | ≥ 3,2:1 sobre canvas |

- `--brand` (fundo/borda), `--brand-text` (texto) e `--brand-ink` (texto
  sobre a marca) separados; fundos semânticos claros no tema escuro usam
  tinta escura (`--positive-ink` etc.), não branco.
- Alta/baixa sempre com sinal/seta (▲▼), nunca só cor — inclusive no mapa
  de calor, cujo percentual agora usa texto primário (AA sobre o fundo
  tingido) em vez de verde/vermelho sobre verde/vermelho.
- Cores hardcoded migradas para tokens (heatmap via `color-mix`, logos de
  ativos, cards de indicadores com acento superior, toasts, rankings,
  ícone PWA e imagem OG alinhados à paleta).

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
