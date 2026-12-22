/**
 * OpenAPI 3.1 Specification for Investimento Flash REST API.
 * Served at GET /api/openapi.json without external runtime dependencies.
 */
function buildOpenApiSpec(serverUrl = '') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Investimento Flash API',
      version: '1.0.0',
      description:
        'API REST para cotações da B3, indicadores fundamentalistas, ranking quantitativo, macroeconomia (BCB SGS), comunicados CVM e gestão de carteira.',
    },
    servers: serverUrl ? [{ url: serverUrl }] : [{ url: '/' }],
    tags: [
      { name: 'System', description: 'Saúde, métricas e autenticação' },
      { name: 'Market', description: 'Mercado B3, macroeconomia e buscas' },
      { name: 'Fundamentals', description: 'Indicadores, histórico e proventos' },
      { name: 'Intelligence', description: 'Ranking quantitativo, projeções e radar' },
      { name: 'Portfolio', description: 'Carteira, movimentações, listas e notas de tese' },
      { name: 'Alerts', description: 'Alertas definidos pelo próprio usuário' },
      { name: 'Bot', description: 'Bot Telegram: vínculo, preferências e webhook' },
      { name: 'Billing', description: 'Plano, limites, checkout e webhook de pagamento' },
      { name: 'Account', description: 'Perfil, exportação e exclusão de dados (LGPD)' },
      { name: 'Import', description: 'Importação de carteira via CSV (B3/CEI e corretoras)' },
    ],
    paths: {
      '/api/health': {
        get: {
          tags: ['System'],
          summary: 'Health check da API e do banco de dados',
          responses: { 200: { description: 'Serviço operacional' }, 503: { description: 'Banco degradado' } },
        },
      },
      '/api/auth/status': {
        get: {
          tags: ['System'],
          summary: 'Status de autenticação multi-usuário',
          responses: { 200: { description: 'Estado de autenticação atual' } },
        },
      },
      '/api/market': {
        get: {
          tags: ['Market'],
          summary: 'Resumo do pregão B3, setores e mapa de calor',
          responses: { 200: { description: 'Dados agregados de mercado' } },
        },
      },
      '/api/macro': {
        get: {
          tags: ['Market'],
          summary: 'Indicadores macroeconômicos oficiais (Banco Central SGS)',
          responses: { 200: { description: 'Lista de indicadores macro (Selic, IPCA, PTAX)' } },
        },
      },
      '/api/search': {
        get: {
          tags: ['Market'],
          summary: 'Busca rápida de ativos por ticker, empresa ou setor',
          parameters: [{ name: 'q', in: 'query', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Lista de ativos correspondentes' } },
        },
      },
      '/api/indicators': {
        get: {
          tags: ['Fundamentals'],
          summary: 'Screening de ações da B3 com filtros e paginação opcional',
          parameters: [
            { name: 'q', in: 'query', schema: { type: 'string' } },
            { name: 'sector', in: 'query', schema: { type: 'string' } },
            { name: 'minDy', in: 'query', schema: { type: 'number' } },
            { name: 'maxPl', in: 'query', schema: { type: 'number' } },
            { name: 'minRoe', in: 'query', schema: { type: 'number' } },
            { name: 'maxPvp', in: 'query', schema: { type: 'number' } },
            { name: 'viability', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0 } },
          ],
          responses: { 200: { description: 'Ações filtradas com múltiplos e viabilidade' } },
        },
      },
      '/api/indicators/{symbol}': {
        get: {
          tags: ['Fundamentals'],
          summary: 'Ficha fundamentalista completa de um ativo',
          parameters: [{ name: 'symbol', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Dados fundamentalistas e preço justo' }, 400: { description: 'Ticker inválido' } },
        },
      },
      '/api/assets': {
        get: {
          tags: ['Fundamentals'],
          summary: 'Listagem de ações, FIIs ou ETFs da B3',
          parameters: [{ name: 'type', in: 'query', schema: { type: 'string', enum: ['stock', 'fii', 'etf'] } }],
          responses: { 200: { description: 'Lista de ativos por classe' } },
        },
      },
      '/api/intelligence/rankings': {
        get: {
          tags: ['Intelligence'],
          summary: 'Ranking quantitativo de ações (5 pilares) e alertas de deterioração',
          parameters: [
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0 } },
          ],
          responses: { 200: { description: 'Rankings e alertas' } },
        },
      },
      '/api/intelligence/projections': {
        get: {
          tags: ['Intelligence'],
          summary: 'Projeções fundamentalistas de preço em 3M, 6M e 1A',
          responses: { 200: { description: 'Cenários pessimista, base e otimista' } },
        },
      },
      '/api/investments/summary': {
        get: {
          tags: ['Portfolio'],
          summary: 'Resumo consolidado da carteira com cotações e alocação por setor/classe',
          responses: { 200: { description: 'Posições e métricas consolidadas' }, 401: { description: 'Autenticação necessária' } },
        },
      },
      '/api/investments/transactions': {
        get: {
          tags: ['Portfolio'],
          summary: 'Histórico de compras, vendas e dividendos registrados',
          responses: { 200: { description: 'Lista de movimentações' } },
        },
        post: {
          tags: ['Portfolio'],
          summary: 'Registrar movimentação (BUY, SELL, DIVIDEND) atualizando a posição consolidada',
          responses: { 201: { description: 'Movimentação registrada' }, 400: { description: 'Dados inválidos' } },
        },
      },
      '/api/watchlists': {
        get: {
          tags: ['Portfolio'],
          summary: 'Listas de acompanhamento do usuário',
          responses: { 200: { description: 'Listas e tickers salvos' } },
        },
        post: {
          tags: ['Portfolio'],
          summary: 'Criar nova lista de acompanhamento',
          responses: { 201: { description: 'Lista criada' } },
        },
      },
      '/api/alerts': {
        get: {
          tags: ['Alerts'],
          summary: 'Listar alertas do usuário',
          responses: { 200: { description: 'Lista de alertas' } },
        },
        post: {
          tags: ['Alerts'],
          summary: 'Criar alerta (price_above, price_below, change_pct, dividend, score_drop)',
          responses: {
            201: { description: 'Alerta criado' },
            400: { description: 'Ticker, tipo ou threshold inválido' },
            402: { description: 'Limite de alertas do plano atingido (code: plan_limit)' },
          },
        },
      },
      '/api/alerts/{id}': {
        patch: {
          tags: ['Alerts'],
          summary: 'Ativar/pausar alerta ou ajustar threshold',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { 200: { description: 'Alerta atualizado' }, 404: { description: 'Alerta não encontrado' } },
        },
        delete: {
          tags: ['Alerts'],
          summary: 'Remover alerta',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { 200: { description: 'Alerta removido' }, 404: { description: 'Alerta não encontrado' } },
        },
      },
      '/api/alerts/history': {
        get: {
          tags: ['Alerts'],
          summary: 'Histórico (auditoria) de disparos de alertas',
          responses: { 200: { description: 'Eventos de disparo com delivered honesto' } },
        },
      },
      '/api/alerts/evaluate': {
        post: {
          tags: ['Alerts'],
          summary: 'Avaliar alertas ativos com dados já persistidos (preço one-shot, demais com cooldown de 24h)',
          responses: { 200: { description: '{ evaluated, triggered }' } },
        },
      },
      '/api/bot/status': {
        get: {
          tags: ['Bot'],
          summary: 'Status do vínculo com o Telegram e preferências',
          responses: { 200: { description: '{ linked, telegramConfigured, botUsername, preferences }' } },
        },
      },
      '/api/bot/link-code': {
        post: {
          tags: ['Bot'],
          summary: 'Gerar código de vínculo de uso único (expira em 15 min, guardado como hash)',
          responses: { 201: { description: '{ code, expiresAt, instructions }' } },
        },
      },
      '/api/bot/preferences': {
        put: {
          tags: ['Bot'],
          summary: 'Atualizar preferências do bot (alertas, resumo diário, proventos, silêncio, horário)',
          responses: { 200: { description: 'Preferências salvas' }, 400: { description: 'Preferência inválida' } },
        },
      },
      '/api/bot/link': {
        delete: {
          tags: ['Bot'],
          summary: 'Desvincular o chat do Telegram',
          responses: { 200: { description: '{ linked: false }' } },
        },
      },
      '/api/bot/webhook': {
        post: {
          tags: ['Bot'],
          summary: 'Webhook do Telegram (/start CODIGO, /alertas, /carteira, /parar); sem token responde degradado com delivered:false',
          responses: { 200: { description: '{ ok, delivered, reply }' }, 401: { description: 'Secret do webhook inválido' } },
        },
      },
      '/api/billing/status': {
        get: {
          tags: ['Billing'],
          summary: 'Plano atual, limites e uso (alerts, favorites, lists)',
          responses: { 200: { description: '{ plan, limits, usage, paymentConfigured, demoMode }' } },
        },
      },
      '/api/billing/checkout': {
        post: {
          tags: ['Billing'],
          summary: 'Iniciar checkout do Pro; sem provedor configurado é demonstração e não ativa plano',
          responses: { 200: { description: '{ url, demo }' }, 400: { description: 'Plano inválido' } },
        },
      },
      '/api/billing/webhook': {
        post: {
          tags: ['Billing'],
          summary: 'Webhook do provedor (HMAC-SHA256 em x-payment-signature); sem segredo recusa com 503',
          responses: {
            200: { description: 'Evento processado' },
            401: { description: 'Assinatura inválida' },
            503: { description: 'Webhook não configurado' },
          },
        },
      },
      '/api/account/profile': {
        get: {
          tags: ['Account'],
          summary: 'Perfil de investidor e objetivo declarados',
          responses: { 200: { description: '{ profile, goal }' } },
        },
        put: {
          tags: ['Account'],
          summary: 'Salvar perfil e objetivo',
          responses: { 200: { description: 'Perfil salvo' } },
        },
      },
      '/api/account/export': {
        get: {
          tags: ['Account'],
          summary: 'Exportar todos os dados do usuário (LGPD), sem segredos',
          responses: { 200: { description: 'JSON com carteira, notas, listas, alertas, perfil, plano e preferências do bot' } },
        },
      },
      '/api/account/data': {
        delete: {
          tags: ['Account'],
          summary: 'Apagar os dados do usuário (exige { confirm: "APAGAR" })',
          responses: { 200: { description: 'Contagens por tabela apagada' }, 400: { description: 'Confirmação ausente' } },
        },
      },
      '/api/import/portfolio/preview': {
        post: {
          tags: ['Import'],
          summary: 'Pré-visualizar importação de CSV de carteira (B3/CEI e corretoras, pt-BR)',
          responses: { 200: { description: '{ rows, errors, summary }' } },
        },
      },
      '/api/import/portfolio/confirm': {
        post: {
          tags: ['Import'],
          summary: 'Confirmar importação sem duplicar posição idêntica',
          responses: { 200: { description: '{ imported, skipped }' } },
        },
      },
      '/api/notes/{symbol}': {
        get: {
          tags: ['Portfolio'],
          summary: 'Ler tese de estudo e checklist de um ativo',
          parameters: [{ name: 'symbol', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Anotação de estudo' } },
        },
        put: {
          tags: ['Portfolio'],
          summary: 'Salvar ou atualizar tese de estudo de um ativo',
          parameters: [{ name: 'symbol', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { description: 'Anotação salva' } },
        },
      },
    },
  };
}

module.exports = { buildOpenApiSpec };
