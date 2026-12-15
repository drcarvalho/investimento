import React from 'react';
import { apiFetch } from '../api';
import { sanitizeTicker } from '../utils/security';
import { showToast } from './Toast';

export default function PortfolioImportPanel({ onImported, onClose }) {
  const [csvText, setCsvText] = React.useState('');
  const [importing, setImporting] = React.useState(false);

  const parsedCsvRows = React.useMemo(() => {
    if (!csvText.trim()) return [];
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out = [];
    for (const line of lines) {
      const sep = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',';
      const cols = line.split(sep).map((c) => c.replace(/^["']|["']$/g, '').trim());
      if (cols.length < 3) continue;
      let foundSym = null;
      let foundIdx = -1;
      for (let i = 0; i < cols.length; i += 1) {
        const candidate = sanitizeTicker(cols[i].replace(/F$/i, ''));
        if (candidate && /^[A-Z]{4}\d{1,2}$/.test(candidate)) {
          foundSym = candidate;
          foundIdx = i;
          break;
        }
      }
      if (!foundSym) continue;
      const numericCols = cols
        .slice(foundIdx + 1)
        .map((c) => {
          const clean = c
            .replace(/R\$/gi, '')
            .replace(/\s/g, '')
            .replace(/\.(?=\d{3}(?:,|\.|$))/g, '')
            .replace(',', '.');
          const n = Number(clean);
          return Number.isFinite(n) && n > 0 ? n : null;
        })
        .filter((n) => n !== null);
      if (numericCols.length < 2) continue;
      const qty = Math.round(numericCols[0]);
      const avg = numericCols[1];
      if (qty > 0 && avg > 0) {
        out.push({ symbol: foundSym, quantity: qty, avg_price: Number(avg.toFixed(4)) });
      }
    }
    return out.slice(0, 50);
  }, [csvText]);

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file, 'utf-8');
  };

  const handleRunImport = async () => {
    if (parsedCsvRows.length === 0) return;
    setImporting(true);
    let ok = 0;
    for (const item of parsedCsvRows) {
      try {
        await apiFetch('/api/investments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
        });
        ok += 1;
      } catch {}
    }
    setImporting(false);
    if (ok > 0) {
      showToast(`${ok} posição(ões) importada(s) para sua carteira.`, 'success');
      setCsvText('');
      onImported();
      onClose();
    } else {
      showToast('Não foi possível importar as posições. Verifique o formato CSV.', 'error');
    }
  };

  return (
    <div className="card pf-import-box no-print">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.65rem' }}>
        <div>
          <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>
            Importar Posições via CSV (B3 ou Planilha)
          </strong>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Envie um arquivo <code>.csv</code> ou cole linhas no formato <code>TICKER;QUANTIDADE;PRECO_MEDIO</code> (ex.: <code>PETR4;100;34,50</code>).
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setCsvText('PETR4;100;34,50\nITUB4;200;31,20\nMXRF11;150;10,15')}
          >
            Usar exemplo
          </button>
          <label
            htmlFor="pf-csv-file"
            tabIndex={0}
            className="btn btn-secondary btn-sm"
            style={{ cursor: 'pointer' }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.currentTarget.control?.click();
              }
            }}
          >
            Escolher arquivo CSV
            <input id="pf-csv-file" type="file" accept=".csv,.txt" onChange={handleImportFile} className="sr-only" />
          </label>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
          >
            Fechar
          </button>
        </div>
      </div>
      <textarea
        className="field-input mono"
        rows={4}
        value={csvText}
        onChange={(e) => setCsvText(e.target.value)}
        aria-label="Conteúdo CSV para importar posições"
        placeholder={'PETR4;100;34,50\nITUB4;200;31,20\nMXRF11;150;10,15'}
        style={{ width: '100%', fontSize: '0.8rem', padding: '0.6rem', marginBottom: '0.75rem' }}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          {parsedCsvRows.length > 0
            ? `${parsedCsvRows.length} linha(s) válida(s) pronta(s) para importar.`
            : 'Nenhuma linha válida detectada ainda.'}
        </span>
        <button
          type="button"
          className="btn btn-primary"
          disabled={importing || parsedCsvRows.length === 0}
          onClick={handleRunImport}
        >
          {importing ? 'Importando...' : `Importar ${parsedCsvRows.length} Ativo(s)`}
        </button>
      </div>
    </div>
  );
}
