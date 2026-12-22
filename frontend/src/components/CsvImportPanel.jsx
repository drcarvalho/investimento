import React from 'react';
import { apiFetch } from '../api';
import { fmtBrl } from '../utils/format';
import { ErrorBanner, EmptyState } from './ui/StateBlocks';
import { showToast } from './Toast';

/**
 * Importação CSV via API: arquivo → prévia (preview) → confirmação.
 * A importação manual existente continua disponível ao lado.
 */
export default function CsvImportPanel({ onImported }) {
  const [csv, setCsv] = React.useState('');
  const [fileName, setFileName] = React.useState('');
  const [preview, setPreview] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [confirming, setConfirming] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [result, setResult] = React.useState(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setPreview(null);
    setResult(null);
    setError(null);
    try {
      const text = await file.text();
      setCsv(text);
    } catch {
      setError('Não foi possível ler o arquivo selecionado.');
    }
  };

  const handlePreview = async () => {
    if (!csv.trim()) {
      setError('Selecione um arquivo CSV ou cole o conteúdo para gerar a prévia.');
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await apiFetch('/api/import/portfolio/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv }),
      });
      setPreview(res);
    } catch (err) {
      setPreview(null);
      setError(err.message || 'Não foi possível gerar a prévia da importação agora.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    const rows = preview?.rows || [];
    if (rows.length === 0) return;
    setConfirming(true);
    setError(null);
    try {
      const res = await apiFetch('/api/import/portfolio/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      });
      setResult(res);
      setPreview(null);
      setCsv('');
      setFileName('');
      showToast(
        `${res?.imported ?? rows.length} posição(ões) importada(s) para sua carteira.`,
        'success'
      );
      onImported?.();
    } catch (err) {
      setError(err.message || 'Não foi possível confirmar a importação agora.');
    } finally {
      setConfirming(false);
    }
  };

  const summaryEntries =
    preview?.summary && typeof preview.summary === 'object'
      ? Object.entries(preview.summary).filter(
          ([, v]) => typeof v === 'number' || typeof v === 'string'
        )
      : [];

  return (
    <section className="card" style={{ padding: '1.15rem 1.25rem', marginBottom: '1.25rem' }} aria-label="Importar carteira por CSV">
      <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
        Importar carteira por CSV
      </strong>
      <p style={{ margin: '0.3rem 0 0.9rem', fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
        Envie um CSV com colunas de ativo, quantidade e preço médio (ex.:{' '}
        <span className="mono">PETR4;100;34,50</span>). Você confere a prévia antes de
        confirmar — nada é salvo sem a sua confirmação.
      </p>

      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
          Selecionar arquivo CSV
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            onChange={handleFile}
            style={{ display: 'none' }}
            aria-label="Selecionar arquivo CSV da carteira"
          />
        </label>
        {fileName && <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{fileName}</span>}
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handlePreview}
          disabled={loading || !csv.trim()}
        >
          {loading ? 'Gerando prévia...' : 'Gerar prévia'}
        </button>
      </div>

      <details style={{ marginTop: '0.8rem' }}>
        <summary style={{ fontSize: '0.8rem', color: 'var(--brand-text)', cursor: 'pointer', fontWeight: 600 }}>
          Ou colar o conteúdo do CSV
        </summary>
        <textarea
          className="field-input mono"
          rows={5}
          value={csv}
          onChange={(e) => {
            setCsv(e.target.value);
            setPreview(null);
          }}
          placeholder={'ativo;quantidade;preco_medio\nPETR4;100;34,50'}
          aria-label="Conteúdo CSV da carteira"
          style={{ marginTop: '0.5rem', width: '100%', resize: 'vertical' }}
        />
      </details>

      <div style={{ marginTop: '0.8rem' }}>
        <ErrorBanner message={error} onRetry={csv.trim() ? handlePreview : null} />
      </div>

      {result && (
        <p role="status" style={{ fontSize: '0.85rem', color: 'var(--positive)', fontWeight: 600 }}>
          Importação concluída: {result.imported ?? 0} importada(s)
          {result.skipped ? `, ${result.skipped} ignorada(s)` : ''}.
        </p>
      )}

      {preview && (
        <div style={{ marginTop: '0.6rem' }}>
          {summaryEntries.length > 0 && (
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {summaryEntries.map(([k, v]) => `${k}: ${v}`).join(' · ')}
            </p>
          )}
          {(preview.errors || []).length > 0 && (
            <div role="alert" style={{ fontSize: '0.8rem', color: 'var(--negative)', marginBottom: '0.6rem' }}>
              <strong>Linhas com problema (não serão importadas):</strong>
              <ul style={{ margin: '0.3rem 0 0', paddingLeft: '1.1rem' }}>
                {preview.errors.slice(0, 10).map((err, i) => (
                  <li key={i}>{typeof err === 'string' ? err : err.message || JSON.stringify(err)}</li>
                ))}
              </ul>
            </div>
          )}
          {(preview.rows || []).length === 0 ? (
            <EmptyState
              title="Nenhuma posição reconhecida"
              description="Confira se o arquivo tem ativo, quantidade e preço médio por linha e tente de novo."
            />
          ) : (
            <>
              <div className="desktop-table-wrap" style={{ overflowX: 'auto' }}>
                <table className="data-table compact" style={{ minWidth: 420 }}>
                  <thead>
                    <tr>
                      <th>Ativo</th>
                      <th style={{ textAlign: 'right' }}>Quantidade</th>
                      <th style={{ textAlign: 'right' }}>Preço médio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row, i) => (
                      <tr key={`${row.symbol}-${i}`}>
                        <td><strong className="mono">{row.symbol}</strong></td>
                        <td className="num" style={{ textAlign: 'right' }}>{row.quantity}</td>
                        <td className="num" style={{ textAlign: 'right' }}>
                          {typeof row.avgPrice === 'number' ? fmtBrl(row.avgPrice) : row.avgPrice}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.9rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleConfirm} disabled={confirming}>
                  {confirming ? 'Importando...' : `Confirmar importação (${preview.rows.length})`}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPreview(null)}>
                  Cancelar
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
