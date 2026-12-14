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
