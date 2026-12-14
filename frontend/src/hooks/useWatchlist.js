import React from 'react';
import { showToast } from '../components/Toast';
import { sanitizeTicker } from '../utils/security';
import { apiFetch } from '../api';

const STORAGE_KEY = 'investanalytics_watchlist_v1';
let defaultWatchlistId = null;
let syncPromise = null;

function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // Schema validation: keep only valid unique B3 tickers (max 50)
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

function syncWithServerWatchlist() {
  if (syncPromise) return syncPromise;
  syncPromise = apiFetch('/api/watchlists', { skipAuthPrompt: true })
    .then(async (lists) => {
      if (!Array.isArray(lists) || lists.length === 0) return;
      const primary = lists.find((l) => l.isDefault) || lists[0];
      if (!primary?.id) return;
      defaultWatchlistId = primary.id;

      const serverSyms = (primary.symbols || []).map(sanitizeTicker).filter(Boolean);
      const localSyms = readStored();
      const missingOnServer = localSyms.filter((s) => !serverSyms.includes(s));

      // Push local favorites into the server default list on first sync
      for (const sym of missingOnServer.slice(0, 15)) {
        await apiFetch(`/api/watchlists/${primary.id}/items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbol: sym }),
          skipAuthPrompt: true,
        }).catch(() => {});
      }

      const merged = [...new Set([...localSyms, ...serverSyms])].slice(0, 50);
      if (merged.length !== localSyms.length || merged.some((s, i) => s !== localSyms[i])) {
        writeStored(merged);
        window.dispatchEvent(new Event('watchlist-updated'));
      }
    })
    .catch(() => {})
    .finally(() => {
      // Allow re-sync on auth changes or later mounts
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
        ...(exists ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ symbol: sym }) }),
        skipAuthPrompt: true,
      }).catch(() => {});
    }
  }, []);

  const isStarred = React.useCallback(
    (symbol) => {
      const sym = sanitizeTicker(symbol);
      return Boolean(sym && watchlist.includes(sym));
    },
    [watchlist]
  );

  return { watchlist, toggle, isStarred };
}
