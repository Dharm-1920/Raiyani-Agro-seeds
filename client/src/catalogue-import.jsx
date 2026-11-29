// Admin → Products: one button that adds the shop's prepared product list (with photos, categories, stock 10).
// Shown only while some of those products are not in the shop yet.
import { useEffect, useState } from 'react';
import api, { errMsg } from './api';
import { tr } from './language.jsx';
import Icon from './icons';

export default function CatalogueImport({ onDone }) {
  const [info, setInfo] = useState(null), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
  const load = () => api.get('/admin/catalogue-import').then(r => setInfo(r.data)).catch(() => setInfo(null));
  useEffect(() => { load(); }, []);
  const run = async () => {
    setBusy(true); setError(''); setMessage('');
    try { const { data } = await api.post('/admin/catalogue-import'); setMessage(tr('{n} products added to your shop.').replace('{n}', data.added)); onDone?.(); }
    catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); load(); }
  };
  if (message) return <p className="ok" role="status">{message}</p>;
  if (!info?.missing) return null;
  return <section className="admin-panel catalogue-import">
    <div><strong><Icon name="box" size={18} /> {tr('{n} products from your list are ready to add').replace('{n}', info.missing)}</strong>
      <p className="muted">{tr('With photos, categories and stock 10. Products already in your shop are skipped.')}</p>
      <details><summary>{tr('See the list')}</summary><p className="muted">{info.names.join(', ')}</p></details></div>
    {error && <p className="err" role="alert">{tr(error)}</p>}
    <button type="button" disabled={busy} onClick={run}><Icon name="check" size={16} />{tr(busy ? 'Adding products… (about a minute)' : 'Add these products')}</button>
  </section>;
}
