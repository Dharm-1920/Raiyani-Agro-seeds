// Admin: enquiry carts sent by customers. Search by customer ID (RAS-1001), enquiry no. (ENQ-12),
// name, phone or product, then approve or reject. The customer is notified either way.
import { useEffect, useState } from 'react';
import api, { errMsg } from './api';
import { productText, tr } from './language.jsx';
import Icon from './icons';
import './admin-enquiries.css';

const FILTERS = [['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']];
const LABEL = { pending: 'Waiting', approved: 'Approved', rejected: 'Rejected' };
const TONE = { pending: 'placed', approved: 'delivered', rejected: 'cancelled' };
const digits = phone => String(phone || '').replace(/[^\d]/g, '');

export default function AdminEnquiries({ onChange }) {
  const [status, setStatus] = useState('pending'), [query, setQuery] = useState(''), [term, setTerm] = useState('');
  const [list, setList] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState('');
  // Wait for typing to pause before searching.
  useEffect(() => { const timer = setTimeout(() => setTerm(query.trim()), 300); return () => clearTimeout(timer); }, [query]);
  const load = async () => {
    setError('');
    try { setList((await api.get('/admin/enquiries', { params: { status, q: term } })).data); }
    catch (e) { setError(errMsg(e)); setList([]); }
  };
  useEffect(() => { load(); }, [status, term]);
  const decide = async (enquiry, decision) => {
    const note = decision === 'rejected'
      ? prompt(tr('Reason for the customer (optional), e.g. out of stock:'), '')
      : prompt(tr('Note for the customer (optional), e.g. price or pickup day:'), '');
    if (note === null) return;
    setBusy(enquiry._id); setError('');
    try { await api.put(`/admin/enquiries/${enquiry._id}/decision`, { status: decision, note }); await load(); onChange?.(); }
    catch (e) { setError(errMsg(e)); }
    finally { setBusy(''); }
  };
  return <section className="admin-panel admin-enquiries">
    <div className="admin-section-title"><h3>{tr('Customer enquiries')}{list && status === 'pending' && list.length > 0 && <span className="mini-badge">{list.length}</span>}</h3>
      <input type="search" aria-label={tr('Search enquiries')} placeholder={tr('Customer ID (RAS-1001), ENQ no., name or phone…')} value={query} onChange={e => setQuery(e.target.value)} /></div>
    <div className="admin-chips" role="group" aria-label={tr('Filter enquiries')}>{FILTERS.map(([value, label]) => <button type="button" key={value || 'all'} aria-pressed={status === value} onClick={() => setStatus(value)}>{tr(label)}</button>)}</div>
    {error && <p className="err" role="alert">{tr(error)}</p>}
    {list === null ? <p className="muted" role="status">{tr('Loading…')}</p> : !list.length ? <p className="muted">{tr(term ? 'No enquiries match your search.' : status === 'pending' ? 'No enquiries are waiting. Well done.' : 'No enquiries here yet.')}</p> :
      <div className="enquiry-cards">{list.map(e => <article className={'enquiry-card is-' + e.status} key={e._id}>
        <header><div><b>{e.code}</b><span className="enquiry-customer-id">{e.customerCode}</span></div><span className={'tag ' + TONE[e.status]}>{tr(LABEL[e.status])}</span></header>
        <p className="enquiry-who"><b>{e.name}</b>{e.place && <> · {e.place}</>}<small>{new Date(e.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small></p>
        <ul className="enquiry-items">{e.items.map((item, k) => <li key={k}>{item.image ? <img src={item.image} alt="" loading="lazy" /> : <span className="enquiry-item-dot"><Icon name="leaf" size={16} /></span>}<span>{productText(item)}<small>{tr(item.category)}</small></span><b>× {item.qty}</b></li>)}</ul>
        {(e.phone || e.email) && <div className="admin-contact">{e.phone && <><a href={'tel:' + e.phone}><Icon name="phone" size={14} />{tr('Call')}</a><a href={'https://wa.me/' + digits(e.phone)} target="_blank" rel="noreferrer">{tr('WhatsApp')} ↗</a></>}{!e.phone && e.email && <a href={'mailto:' + e.email}>{e.email}</a>}</div>}
        {e.note && <p className="muted enquiry-note">{tr('Note')}: {e.note}</p>}
        {e.status === 'pending' && <div className="enquiry-actions"><button type="button" disabled={busy === e._id} onClick={() => decide(e, 'approved')}><Icon name="check" size={16} />{tr('Approve')}</button><button type="button" className="secondary danger" disabled={busy === e._id} onClick={() => decide(e, 'rejected')}><Icon name="close" size={16} />{tr('Reject')}</button></div>}
      </article>)}</div>}
  </section>;
}
