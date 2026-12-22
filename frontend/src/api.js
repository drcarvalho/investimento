export const API_BASE =
  import.meta.env.VITE_API_URL !== undefined
    ? import.meta.env.VITE_API_URL
    : '';

// Coalesce identical concurrent GET requests and keep a bounded short-lived SWR cache
const inFlightGets = new Map();
const clientCache = new Map();
const MAX_CLIENT_CACHE = 60;
const DEFAULT_CACHE_TTL_MS = 45 * 1000;

const CACHEABLE_PREFIXES = [
  '/api/market',
  '/api/macro',
  '/api/indicators',
  '/api/rankings',
  '/api/assets',
  '/api/intelligence/',
  '/api/dividends/',
  '/api/search',
];

function isCacheableGet(path) {
  return CACHEABLE_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export function invalidateApiCache(prefix = '') {
  if (!prefix) {
    clientCache.clear();
    return;
  }
  for (const key of clientCache.keys()) {
    if (key.includes(prefix)) {
      clientCache.delete(key);
    }
  }
}

function getCachedResponse(url, ttlMs = DEFAULT_CACHE_TTL_MS) {
  const entry = clientCache.get(url);
  if (!entry) return null;
  if (Date.now() - entry.timestamp >= ttlMs) {
    clientCache.delete(url);
    return null;
  }
  return entry.data;
}

function setCachedResponse(url, data) {
  if (clientCache.size >= MAX_CLIENT_CACHE) {
    const oldestKey = clientCache.keys().next().value;
    if (oldestKey !== undefined) clientCache.delete(oldestKey);
  }
  clientCache.set(url, { data, timestamp: Date.now() });
}

function raceWithSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(new DOMException('The operation was aborted.', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

async function performFetch(url, path, options) {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs || 15000);

  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timeoutId);
      controller.abort();
    } else {
      options.signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }

  try {
    const { timeoutMs, bypassCache, cacheTtlMs, skipAuthPrompt, ...fetchOpts } = options;
    const headers = new Headers(fetchOpts.headers || {});
    if (!headers.has('Accept')) headers.set('Accept', 'application/json');
    if (!headers.has('Authorization')) {
      try {
        const token = localStorage.getItem('investanalytics_auth_token');
        if (token) headers.set('Authorization', `Bearer ${token}`);
      } catch {}
    }
    const res = await fetch(url, {
      ...fetchOpts,
      signal: controller.signal,
      headers,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        typeof data.error === 'string'
          ? data.error
          : (data.error?.message || data.message || `Erro HTTP ${res.status}`);
      if (res.status === 401 && !skipAuthPrompt && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth-required', { detail: { path, message: msg } }));
      }
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  } catch (err) {
    if (timedOut) {
      throw new Error('Tempo limite excedido ao consultar o servidor. Tente novamente em instantes.', { cause: err });
    }
    if (err?.name === 'TypeError') {
      throw new Error('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.', { cause: err });
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function apiFetch(path, options = {}) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE}${normalizedPath}`;
  const method = (options.method || 'GET').toUpperCase();
  const canCoalesce = method === 'GET' && !options.headers && !options.body;
  const canCache = canCoalesce && !options.bypassCache && isCacheableGet(normalizedPath);

  if (method !== 'GET' && method !== 'HEAD') {
    const domainPrefix = normalizedPath.split('/').slice(0, 3).join('/');
    invalidateApiCache(domainPrefix);
  }

  if (canCache) {
    const hit = getCachedResponse(url, options.cacheTtlMs);
    if (hit !== null) {
      return hit;
    }
  }

  if (canCoalesce) {
    const existing = inFlightGets.get(url);
    if (existing) {
      return raceWithSignal(existing, options.signal);
    }
    // Shared fetch runs without caller's AbortSignal so one unmounting component never cancels another consumer
    const { signal, ...sharedOpts } = options;
    const sharedPromise = performFetch(url, normalizedPath, sharedOpts)
      .then((data) => {
        if (canCache) setCachedResponse(url, data);
        return data;
      })
      .finally(() => {
        inFlightGets.delete(url);
      });
    inFlightGets.set(url, sharedPromise);
    return raceWithSignal(sharedPromise, signal);
  }

  return performFetch(url, normalizedPath, options);
}
