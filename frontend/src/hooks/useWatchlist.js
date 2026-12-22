import React from 'react';
import { showToast } from '../components/Toast';
import { sanitizeTicker } from '../utils/security';
import { apiFetch } from '../api';

const STORAGE_KEY = 'investanalytics_watchlist_v1';
const SYNCED_KEY = 'investanalytics_watchlist_synced_v1';
let defaultWatchlistId = null;
let syncPromise = null;
let serverSynced = false;

function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.map(sanitizeTicker).filter(Boolean))].slice(0, 50);
  } catch {
    return [];
  }
}

function writeStored(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {}
}

function symbolsOf(list) {
  const raw = list?.symbols || (list?.items || []).map((i) => i?.symbol || i);
  return [...new Set((raw || []).map(sanitizeTicker).filter(Boolean))].slice(0, 50);
}

/**
 * Favorito único: a estrela é a lista principal do servidor
 * (GET /api/watchlists). O localStorage é só cache/fallback gracioso
 * quando a API ou a autenticação estão indisponíveis.
 */
function syncWithServerWatchlist() {
  if (syncPromise) return syncPromise;
  syncPromise = apiFetch('/api/watchlists', { skipAuthPrompt: true })
    .then(async (data) => {
      const lists = Array.isArray(data) ? data : data?.watchlists || [];
      if (!Array.isArray(lists) || lists.length === 0) return;
      const primary = lists.find((l) => l.isDefault || l.is_default) || lists[0];
      if (!primary?.id) return;
      defaultWatchlistId = primary.id;

      let serverSyms = symbolsOf(primary);
      const localSyms = readStored();
      let alreadySynced = false;
      try {
        alreadySynced = Boolean(localStorage.getItem(SYNCED_KEY));
      } catch {}

      if (!alreadySynced) {
        // Primeira sincronização: migra favoritos locais antigos para o servidor.
        const missing = localSyms.filter((s) => !serverSyms.includes(s));
        for (const sym of missing.slice(0, 15)) {
          try {
            await apiFetch(`/api/watchlists/${primary.id}/items`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ symbol: sym }),
              skipAuthPrompt: true,
            });
            serverSyms = [...serverSyms, sym];
          } catch {}
        }
        try {
          localStorage.setItem(SYNCED_KEY, '1');
        } catch {}
      }

      // Servidor é a fonte da verdade (remoções em outro lugar propagam).
      serverSynced = true;
      if (serverSyms.length !== localSyms.length || serverSyms.some((s, i) => s !== localSyms[i])) {
        writeStored(serverSyms);
        window.dispatchEvent(new Event('watchlist-updated'));
      }
    })
    .catch(() => {
      // API/auth indisponível: segue com o cache local, sem travar a tela.
      serverSynced = false;
    })
    .finally(() => {
      setTimeout(() => {
        syncPromise = null;
      }, 15000);
    });
  return syncPromise;
}

export function useWatchlist() {
  const [watchlist, setWatchlist] = React.useState(readStored);

  React.useEffect(() => {
    const onSync = () => setWatchlist(readStored());
    const onAuthUpdated = () => {
      syncPromise = null;
      defaultWatchlistId = null;
      serverSynced = false;
      syncWithServerWatchlist();
    };
    syncWithServerWatchlist();
    window.addEventListener('watchlist-updated', onSync);
    window.addEventListener('storage', onSync);
    window.addEventListener('auth-updated', onAuthUpdated);
    return () => {
      window.removeEventListener('watchlist-updated', onSync);
      window.removeEventListener('storage', onSync);
      window.removeEventListener('auth-updated', onAuthUpdated);
    };
  }, []);

  const toggle = React.useCallback((symbol) => {
    const sym = sanitizeTicker(symbol);
    if (!sym) return;
    const current = readStored();
    const exists = current.includes(sym);
    const next = exists ? current.filter((s) => s !== sym) : [...current, sym].slice(0, 50);
    writeStored(next);
    setWatchlist(next);
    window.dispatchEvent(new Event('watchlist-updated'));
    showToast(
      exists ? `${sym} removida dos favoritos` : `${sym} adicionada aos favoritos`,
      exists ? 'info' : 'success'
    );

    if (defaultWatchlistId != null) {
      const endpoint = exists
        ? `/api/watchlists/${defaultWatchlistId}/items/${encodeURIComponent(sym)}`
        : `/api/watchlists/${defaultWatchlistId}/items`;
      apiFetch(endpoint, {
        method: exists ? 'DELETE' : 'POST',
        ...(exists
          ? {}
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbol: sym }) }),
        skipAuthPrompt: true,
      }).catch((err) => {
        if (err?.status === 402 || err?.status === 403) {
          // Limite do plano: desfaz o otimismo e convida para Planos.
          writeStored(current);
          setWatchlist(current);
          window.dispatchEvent(new Event('watchlist-updated'));
          showToast(
            err.message || 'Limite de favoritos do plano atingido. Veja a página de Planos.',
            'error'
          );
        }
        // Outras falhas: mantém o cache local; a próxima sincronização reconcilia.
      });
    }
  }, []);

  const isStarred = React.useCallback(
    (symbol) => {
      const sym = sanitizeTicker(symbol);
      return Boolean(sym && watchlist.includes(sym));
    },
    [watchlist]
  );

  return { watchlist, toggle, isStarred, serverSynced };
}
