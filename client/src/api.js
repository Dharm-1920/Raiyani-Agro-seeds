import axios from 'axios';
import { registerProductTranslations } from './language.jsx';
const api = axios.create({ baseURL: '/api', withCredentials: true });

// Free hosting sleeps when nobody visits. The first request then waits while the server wakes up.
// Anyone can listen for "slow" (a request has waited 3 seconds) to show a friendly message.
const SLOW_AFTER_MS = 3000;
let pending = 0, slowTimer = null, slow = false;
const wakeListeners = new Set();
const announce = value => { if (slow !== value) { slow = value; wakeListeners.forEach(listener => listener(value)); } };
export const onServerSlow = listener => { wakeListeners.add(listener); listener(slow); return () => wakeListeners.delete(listener); };
const started = () => { pending++; if (!slowTimer && !slow) slowTimer = setTimeout(() => { slowTimer = null; if (pending > 0) announce(true); }, SLOW_AFTER_MS); };
const finished = () => { pending = Math.max(0, pending - 1); if (!pending) { clearTimeout(slowTimer); slowTimer = null; announce(false); } };

api.interceptors.request.use(config => { if (!config.__counted) { config.__counted = true; started(); } return config; });
// While the server is waking, Render may answer 502/503/504 or drop the connection: quietly retry reads a few times.
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
api.interceptors.response.use(response => { finished(); registerProductTranslations(response.data); return response; }, async error => {
  const config = error.config;
  const status = error.response?.status;
  const retryable = config && (config.method || 'get').toLowerCase() === 'get' && (!error.response || [502, 503, 504].includes(status)) && !axios.isCancel(error);
  if (retryable && (config.__retries || 0) < 3) {
    config.__retries = (config.__retries || 0) + 1;
    announce(true);
    await wait(1500 * 2 ** (config.__retries - 1));
    return api.request(config);
  }
  finished();
  throw error;
});
export const errMsg = (e) => e?.response?.data?.message || e.message || 'Something went wrong';
export default api;
