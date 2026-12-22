const { normalizeTicker } = require('../utils/validation');

// Parser tolerante de CSV de carteira (B3/CEI e corretoras, PT/EN).
// Detecta separador ; ou ,, cabeçalhos variados e números pt-BR (1.234,56).
// Linhas inválidas são ignoradas e coletadas em errors — nada é inventado:
// sem coluna de preço médio reconhecível, a importação não prossegue.

const MAX_ROWS = 1000;

const HEADER_ALIASES = {
  symbol: [
    'ativo', 'ticker', 'codigo', 'codigo de negociacao', 'cod negociacao', 'papel',
    'produto', 'asset', 'symbol', 'codigo do ativo', 'instrumento',
  ],
  quantity: [
    'quantidade', 'qtd', 'qtde', 'quant', 'quantity', 'quantidade total', 'saldo em quantidade',
  ],
  avgPrice: [
    'preco medio', 'preco medio de compra', 'preco medio compra', 'valor medio',
    'custo medio', 'preco unitario', 'preco', 'valor', 'avg price', 'average price',
    'price', 'preco de aquisicao', 'custo unitario',
  ],
};

function normalizeHeader(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/["']/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Divide uma linha CSV respeitando aspas duplas.
function splitCsvLine(line, separator) {
  const cells = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === separator) {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells.map((c) => c.trim());
}

function detectSeparator(headerLine) {
  const counts = { ';': 0, ',': 0, '\t': 0 };
  let inQuotes = false;
  for (const ch of headerLine) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && ch in counts) counts[ch] += 1;
  }
  if (counts[';'] >= counts[','] && counts[';'] >= counts['\t'] && counts[';'] > 0) return ';';
  if (counts['\t'] > counts[',']) return '\t';
  return ',';
}

// Número pt-BR ou EN: "1.234,56" -> 1234.56; "R$ 38,50" -> 38.5;
// "1,234.56" -> 1234.56; "100" -> 100; "1.234" (milhar) -> 1234.
function parseLocalizedNumber(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  let text = raw.replace(/R\$/gi, '').replace(/\s/g, '').trim();
  if (!text) return null;
  const negative = text.startsWith('-') || /^\(.*\)$/.test(text);
  text = text.replace(/[()+-]/g, '');
  if (!/^[\d.,]+$/.test(text)) return null;

  const hasComma = text.includes(',');
  const hasDot = text.includes('.');
  if (hasComma && hasDot) {
    // O último separador é o decimal.
    if (text.lastIndexOf(',') > text.lastIndexOf('.')) {
      text = text.replace(/\./g, '').replace(',', '.');
    } else {
      text = text.replace(/,/g, '');
    }
  } else if (hasComma) {
    text = text.replace(',', '.');
  } else if (hasDot && /^\d{1,3}(\.\d{3})+$/.test(text)) {
    text = text.replace(/\./g, '');
  }
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

// Extrai o ticker de células como "PETR4 - PETROBRAS PN" ou "PETR4F" (fracionário).
function extractSymbol(raw) {
  if (typeof raw !== 'string') return null;
  const upper = raw.toUpperCase().trim();
  const direct = normalizeTicker(upper);
  if (direct) return stripFractional(direct);
  const match = upper.match(/[A-Z]{4}\d{1,2}F?\b/) || upper.match(/[A-Z0-9]{4,7}/);
  if (!match) return null;
  const normalized = normalizeTicker(match[0]);
  return normalized ? stripFractional(normalized) : null;
}

function stripFractional(symbol) {
  const match = symbol.match(/^([A-Z]{4}\d{1,2})F$/);
  return match ? match[1] : symbol;
}

function mapHeaders(headerCells) {
  const normalized = headerCells.map(normalizeHeader);
  const columns = {};
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const index = normalized.findIndex((h) => aliases.includes(h));
    if (index >= 0) columns[field] = index;
  }
  // "valor" genérico só vale como preço se não houver coluna melhor e se
  // não for claramente um total (valor total/atualizado não é preço médio).
  if (columns.avgPrice !== undefined) {
    const header = normalized[columns.avgPrice];
    if (/total|atualizado|atual|mercado|posicao/.test(header)) delete columns.avgPrice;
  }
  return columns;
}

function validateRow(symbol, quantity, avgPrice) {
  if (!symbol) return 'Ticker inválido ou ausente';
  if (quantity === null || !Number.isInteger(quantity) || quantity <= 0 || quantity > 1e8) {
    return 'Quantidade deve ser um número inteiro positivo';
  }
  if (avgPrice === null || avgPrice <= 0 || avgPrice > 1e7) {
    return 'Preço médio deve ser um número positivo';
  }
  return null;
}

function parsePortfolioCsv(csv) {
  const errors = [];
  const rows = [];
  if (typeof csv !== 'string' || !csv.trim()) {
    return {
      rows,
      errors: [{ line: 0, message: 'CSV vazio ou inválido' }],
      summary: { total: 0, valid: 0, invalid: 0 },
    };
  }

  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/);
  const headerIndex = lines.findIndex((l) => l.trim().length > 0);
  const separator = detectSeparator(lines[headerIndex]);
  const headerCells = splitCsvLine(lines[headerIndex], separator);
  const columns = mapHeaders(headerCells);

  const dataLines = [];
  for (let i = headerIndex + 1; i < lines.length; i += 1) {
    if (lines[i].trim()) dataLines.push({ line: i + 1, text: lines[i] });
  }

  const missing = ['symbol', 'quantity', 'avgPrice'].filter((f) => columns[f] === undefined);
  if (missing.length > 0) {
    const labels = { symbol: 'ativo/ticker', quantity: 'quantidade', avgPrice: 'preço médio' };
    errors.push({
      line: headerIndex + 1,
      message: `Cabeçalho não reconhecido: faltou coluna de ${missing.map((m) => labels[m]).join(', ')}. Cabeçalhos encontrados: ${headerCells.join(' | ')}`,
    });
    return {
      rows,
      errors,
      summary: { total: dataLines.length, valid: 0, invalid: dataLines.length },
    };
  }

  for (const { line, text } of dataLines.slice(0, MAX_ROWS)) {
    const cells = splitCsvLine(text, separator);
    const symbol = extractSymbol(cells[columns.symbol] || '');
    const quantityRaw = parseLocalizedNumber(cells[columns.quantity] || '');
    const quantity = quantityRaw !== null && Number.isInteger(quantityRaw) ? quantityRaw : null;
    const avgPriceRaw = parseLocalizedNumber(cells[columns.avgPrice] || '');
    const avgPrice = avgPriceRaw !== null ? Number(avgPriceRaw.toFixed(4)) : null;
    const problem = validateRow(symbol, quantity, avgPrice);
    if (problem) {
      errors.push({ line, message: problem });
    } else {
      rows.push({ symbol, quantity, avgPrice });
    }
  }
  if (dataLines.length > MAX_ROWS) {
    errors.push({ line: 0, message: `Limite de ${MAX_ROWS} linhas por importação excedido; linhas extras ignoradas` });
  }

  return {
    rows,
    errors,
    summary: {
      total: dataLines.length,
      valid: rows.length,
      invalid: dataLines.length - rows.length,
    },
  };
}

// Valida linhas já estruturadas (confirm). Aceita avgPrice ou avg_price.
function normalizeImportRows(input) {
  const valid = [];
  let invalid = 0;
  if (!Array.isArray(input)) return { valid, invalid: 0 };
  for (const item of input.slice(0, MAX_ROWS)) {
    const symbol = extractSymbol(typeof item?.symbol === 'string' ? item.symbol : '');
    const quantityRaw = parseLocalizedNumber(item?.quantity);
    const quantity = quantityRaw !== null && Number.isInteger(quantityRaw) ? quantityRaw : null;
    const avgRaw = parseLocalizedNumber(item?.avgPrice ?? item?.avg_price);
    const avgPrice = avgRaw !== null ? Number(avgRaw.toFixed(4)) : null;
    if (validateRow(symbol, quantity, avgPrice)) {
      invalid += 1;
    } else {
      valid.push({ symbol, quantity, avgPrice });
    }
  }
  if (input.length > MAX_ROWS) invalid += input.length - MAX_ROWS;
  return { valid, invalid };
}

module.exports = {
  MAX_ROWS,
  parsePortfolioCsv,
  normalizeImportRows,
  parseLocalizedNumber,
  extractSymbol,
};
