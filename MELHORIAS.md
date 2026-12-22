# Melhorias aplicadas — Investimento Flash (entrega v4)

Documento da entrega v4: o produto foi enxugado e preparado para uso
comercial honesto, em quatro fases. Nada foi enviado ao GitHub nesta rodada:
revise, teste e commite quando quiser.

> Posicionamento: ferramenta **educacional e informativa** de acompanhamento
> do mercado brasileiro. Não é recomendação de investimento, não promete
> rentabilidade e não substitui um profissional habilitado. Cotações podem
> ter atraso conforme a fonte; a tela indica fonte e frescor do dado.

## Fase 1 — Interface enxuta

- Navegação principal reduzida a **4 seções**: **Hoje** (mercado do dia,
  macro, destaques), **Explorar** (ações, FIIs, ETFs, busca, comparador),
  **Inteligência** (ranking quantitativo transparente, metodologia,
  agenda de dividendos) e **Carteira** (posições, listas, teses, alertas,
  importação).
- **Rotas antigas redirecionam** para a seção equivalente — links salvos
  continuam funcionando, sem páginas duplicadas no menu.
- **Onboarding enxuto**: poucos passos, dispensável, sem bloquear o uso.
- **Frescor e fonte do dado** exibidos nas telas (de onde veio e quando foi
  atualizado); dado indisponível continua sendo `—`, nunca inventado.
- **Favorito único**: um só gesto/conceito de favorito em todo o produto,
  sem mecanismos paralelos concorrentes.
- Mantidos: temas claro/escuro com contraste WCAG AA, busca rápida
  (`Ctrl+K` ou `/`), PWA e layout responsivo.

**Como usar:** navegue pelas 4 seções; favoritos e listas ficam na Carteira;
ao abrir uma tela, confira o selo de fonte/frescor antes de interpretar um
número como "de agora".

## Fase 2 — Confiança e ação

- **Alertas pessoais** com CRUD completo, definidos **pelos critérios do
  próprio usuário**: preço-alvo, variação percentual, dividendo/provento e
  deterioração de score. O sistema apenas avisa quando o critério que você
  definiu é atingido — ele não recomenda comprar ou vender.
- **Importação de carteira por CSV** (formatos B3/CEI e corretoras) com
  **prévia antes de confirmar**: você revisa o que será importado e só então
  grava. Nada é importado silenciosamente.
- **LGPD básico**: exportar os próprios dados e apagar a conta/dados pela
  área da conta.
- **Termos de Uso e Política de Privacidade** publicados como **minuta** —
  texto inicial para revisão jurídica, **não** documento final aprovado.

**Como usar:** em Carteira → Alertas, crie/edite/desative/exclua alertas;
em Carteira → Importar, envie o CSV, confira a prévia e confirme; em Conta,
exporte ou apague seus dados quando quiser.

## Fase 3 — Bot e alertas (Telegram)

- **Vínculo por código de uso único**: o site gera um código temporário;
  você o envia ao bot no Telegram e a conta fica vinculada. Sem código,
  ninguém vincula a sua conta.
- **Preferências** do bot por usuário (o que receber e o que silenciar) e
  **webhook de comandos** para interagir com o bot pelo Telegram.
- **Modo degradado sem token**: sem credencial do Telegram, o site funciona
  normalmente e o recurso aparece como indisponível/não configurado — sem
  erro para o usuário e sem fingir envio.

**Como usar:** em Conta/Alertas, gere o código de vínculo, abra o bot no
Telegram, envie o código, ajuste as preferências e pronto. Para desvincular,
use a opção correspondente na conta.

### O que precisa de credencial para ligar (Telegram)

Variáveis de ambiente (nunca no código nem no Git):

```env
TELEGRAM_BOT_TOKEN=        # token do bot criado no BotFather
TELEGRAM_BOT_USERNAME=     # @usuario do bot (sem segredo; usado nos links)
TELEGRAM_WEBHOOK_SECRET=   # segredo aleatório que valida o webhook
```

Passo a passo:

1. No Telegram, fale com **@BotFather**, envie `/newbot`, escolha nome e um
   username terminado em `bot`. Ele devolve o **token** — guarde-o como
   segredo (gerenciador de segredos da hospedagem, não em arquivo versionado).
2. Defina as três variáveis acima no ambiente do backend e reinicie o serviço.
3. Registre o webhook apontando para o endpoint do backend em HTTPS,
   incluindo o mesmo `TELEGRAM_WEBHOOK_SECRET` como `secret_token` (confirme
   o caminho exato em `/api/openapi.json`):

   ```bash
   curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
     -d "url=https://SEU-DOMINIO/api/bot/webhook" \
     -d "secret_token=<TELEGRAM_WEBHOOK_SECRET>"
   ```

4. Teste: gere um código de vínculo no site, envie ao bot e confirme que a
   conta aparece como vinculada. Se o token vazar, revogue-o no BotFather
   (`/revoke`) e gere outro.

> O relatório diário antigo para um chat fixo (`TELEGRAM_CHAT_ID`) é
> separado do vínculo pessoal; o recurso novo é por usuário.

## Fase 4 — Comercial e escala

- **Planos Free e Pro** com limites aplicados no backend (não só escondidos
  na tela):

  | Recurso | Free | Pro |
  |---|---|---|
  | Alertas ativos | 3 | 50 |
  | Favoritos | 10 | 200 |
  | Listas | 1 | 20 |

  Preços **não** são definidos neste documento — defina-os comercialmente
  antes de vender qualquer plano.
- **Pagamento por abstração configurável via ambiente**, sem acoplar o
  produto a um provedor específico no código.
- **Modo demonstração rotulado**: com `BILLING_DEMO_MODE` ativo, o fluxo de
  assinatura é simulado, aparece identificado como demonstração e **nunca
  cobra** ninguém.

### O que precisa de credencial para ligar (pagamento)

```env
PAYMENT_PROVIDER=          # identificador do provedor escolhido
PAYMENT_CHECKOUT_URL=      # URL de checkout do provedor
PAYMENT_WEBHOOK_SECRET=    # segredo que valida os avisos do provedor
BILLING_DEMO_MODE=         # true = demonstração rotulada, sem cobrança
```

Para cobrar de verdade: contrate o provedor, preencha as três primeiras
variáveis, cadastre no provedor o webhook do backend (confirme o caminho em
`/api/openapi.json`, sob `/api/billing/*`) com o mesmo segredo, e só então
desative `BILLING_DEMO_MODE`. Teste o ciclo completo (assinar, renovar,
cancelar, pagamento recusado) em ambiente de testes do provedor antes de
abrir ao público.

## Como rodar e testar

```bash
cd backend && npm ci && npm run lint && npm test && npm run dev    # porta 4000
cd frontend && npm ci && npm run lint && npm test && npm run build && npm run dev  # porta 3000
python3 -m unittest discover -s engine/tests -v
ruff check engine && mypy engine   # opcional: pip install ruff mypy
# ou tudo via Docker:
docker compose up --build
```

## Pendências do Daniel (decisões que o código não toma por você)

1. **Revisão jurídica/CVM**: recomendação personalizada de investimento é
   atividade regulada. Mantenha o posicionamento **educacional/informativo**
   (alertas são critérios do usuário, ranking é metodologia transparente) e
   valide textos, telas e marketing com advogado especializado antes de
   cobrar. **Termos e Privacidade são minuta** para essa revisão.
2. **Licença comercial de dados**: a brapi proíbe redistribuição comercial
   sem acordo — antes de vender assinaturas, feche a licença/acordo com a
   fonte ou troque para uma fonte licenciada; considere também o **atraso
   de cotação** e deixe-o claro ao usuário (já indicado nas telas).
3. **Licença do código** do repositório (ainda não escolhida).
4. **Autor dos commits**: ajuste `git config user.name`/`user.email` antes
   do próximo commit.
5. **Variáveis de produção**: em portal público, ative
   `REQUIRE_USER_AUTH=true` (com Supabase/JWKS) ou `WRITE_API_KEY` /
   `READ_ONLY_MODE`, e defina `ADMIN_API_KEY` forte. Veja
   `backend/.env.example`.
6. **Revisão visual** nos temas claro e escuro, nas 4 seções e no celular,
   antes de commitar/publicar.

## Validação da entrega v4 (rodada definitiva)

- Backend: lint limpo; **53/53 testes** (inclui alertas, vínculo/comandos Telegram sem token, entitlements/checkout demo/webhook de pagamento, parser CSV pt-BR, exportar/apagar dados com isolamento por usuário).
- Frontend: lint 0 erros (3 warnings pré-existentes de `exhaustive-deps`); **11/11 testes**; build de produção ok.
- Engine Python: **18/18 testes**.
- Smoke de integração real (backend local com banco temporário): health, criar alerta, status/código do bot, status/checkout de planos em demonstração, prévia de importação CSV e exportação de dados responderam conforme o contrato.

### Limitações honestas desta entrega

- A avaliação de alertas é sob demanda (`POST /api/alerts/evaluate`); ainda não há agendador/cron enviando resumo diário automático — as preferências de horário/resumo ficam salvas para quando o agendador entrar.
- Postgres não foi exercitado ao vivo neste ambiente (sem instância); o schema novo está espelhado e idempotente em SQLite e Postgres, e os testes rodaram em SQLite.
- Envio real ao Telegram e cobrança real dependem das credenciais/variáveis acima; sem elas, tudo degrada honestamente (nada finge enviar ou cobrar).
- A página de planos não exibe preço porque nenhum preço foi definido — definir preço é decisão comercial do Daniel.
- Não houve verificação visual em navegador neste ambiente; revisar temas claro/escuro e mobile ao abrir.
