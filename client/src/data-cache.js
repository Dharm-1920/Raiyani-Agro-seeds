// Small "stale-while-revalidate" cache for public data (product lists, categories, blog posts).
// A page that was seen before shows instantly from memory/sessionStorage, then quietly refreshes
// (anything older than 10 seconds is re-checked, so new blog posts and prices appear straight away).
// Identical requests made at the same time share one network call.
import { useEffect, useRef, useState } from 'react';
import api from './api';

const memory = new Map(); // key -> { at, data }
const inflight = new Map(); // key -> Promise
const FRESH_MS = 10000, STORE_PREFIX = 'ras-cache:';
const keyOf = (url, params) => url + (params ? '?' + new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null)).toString() : '');
function stored(key) {
  if (memory.has(key)) return memory.get(key);
  try { const raw = sessionStorage.getItem(STORE_PREFIX + key); if (raw) { const entry = JSON.parse(raw); memory.set(key, entry); return entry; } } catch { /* Storage may be off. */ }
  return null;
}
function remember(key, data) {
  const entry = { at: Date.now(), data };
  memory.set(key, entry);
  try { sessionStorage.setItem(STORE_PREFIX + key, JSON.stringify(entry)); } catch { /* Full or disabled: memory still works. */ }
}
export function fetchCached(url, params) {
  const key = keyOf(url, params);
  if (inflight.has(key)) return inflight.get(key);
  const request = api.get(url, { params }).then(response => { remember(key, response.data); return response.data; }).finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}
/** Warms the cache, e.g. when a link is about to be tapped. Errors are ignored. */
export const prefetch = (url, params) => { const entry = stored(keyOf(url, params)); if (!entry || Date.now() - entry.at > FRESH_MS) fetchCached(url, params).catch(() => {}); };
export function clearCache(prefix = '') {
  [...memory.keys()].filter(key => key.startsWith(prefix)).forEach(key => memory.delete(key));
  try { Object.keys(sessionStorage).filter(key => key.startsWith(STORE_PREFIX + prefix)).forEach(key => sessionStorage.removeItem(key)); } catch { /* ignore */ }
}

/** { data, error, loading, refreshing } for GET url?params. `loading` is true only when nothing is cached yet. */
export function useCachedGet(url, params, { enabled = true } = {}) {
  const key = url ? keyOf(url, params) : '';
  const cached = key ? stored(key) : null;
  const [state, setState] = useState(() => ({ key, data: cached?.data, error: '' }));
  const current = useRef(key);
  current.current = key;
  // A different query: show its cached copy (if any) straight away.
  const view = state.key === key ? state : { key, data: cached?.data, error: '' };
  useEffect(() => {
    if (!key || !enabled) return;
    const entry = stored(key);
    if (entry) setState(s => s.key === key && s.data === entry.data ? s : { key, data: entry.data, error: '' });
    if (entry && Date.now() - entry.at < FRESH_MS) return;
    let alive = true;
    fetchCached(url, params).then(data => { if (alive && current.current === key) setState({ key, data, error: '' }); })
      .catch(error => { if (alive && current.current === key) setState(s => ({ key, data: s.key === key ? s.data : undefined, error: error?.response?.data?.message || 'Could not load. Please check your internet and try again.' })); });
    return () => { alive = false; };
    // params are captured in key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  const retry = () => { memory.delete(key); setState({ key, data: view.data, error: '' }); fetchCached(url, params).then(data => { if (current.current === key) setState({ key, data, error: '' }); }).catch(() => setState(s => ({ ...s, error: 'Could not load. Please check your internet and try again.' }))); };
  return { data: view.data, error: view.error, loading: view.data === undefined && !view.error, retry };
}
