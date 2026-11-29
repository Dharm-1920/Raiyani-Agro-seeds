// Admin: enquiry carts sent by customers. Search by customer ID (RAS-1001), enquiry no. (ENQ-12),
// name, phone or product. Approve with an agreed price for each product (the customer can then pay that
// amount by UPI or cash on delivery), or reject. The customer is notified either way.
import { useEffect, useState } from 'react';
import api, { errMsg } from './api';
import { productText, tr } from './language.jsx';
import Icon from './icons';
import './admin-enquiries.css';

const FILTERS = [['pending', 'Waiting'], ['approved', 'Approved'], ['ordered', 'Ordered'], ['rejected', 'Rejected'], ['', 'All']];
const LABEL = { pending: 'Waiting', approved: 'Approved – waiting for payment', ordered: 'Ordered', rejected: 'Rejected' };
const TONE = { pending: 'placed', approved: 'confirmed', ordered: 'delivered', rejected: 'cancelled' };
const digits = phone => String(phone || '').replace(/[^\d]/g, '');
const rupees = value => '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** Price form shown inside a waiting enquiry when the admin presses Approve. */
function QuoteForm({ enquiry, busy, onCancel, onApprove }) {
  const [prices, setPrices] = useState(() => Object.fromEntries(enquiry.items.map(item => [String(item.product), item.price ? String(item.price) : ''])));
  const [deliveryFee, setDeliveryFee] = useState(''), [note, setNote] = useState('');
  const itemsTotal = enquiry.items.reduce((sum, item) => sum + (Number(prices[String(item.product)]) || 0) * item.qty, 0);
  const total = itemsTotal + (Number(deliveryFee) || 0);
  const ready = enquiry.items.every(item => Number(prices[String(item.product)]) > 0);
  return <form className="enquiry-quote" onSubmit={event => { event.preventDefault(); if (ready) onApprove({ prices, deliveryFee: deliveryFee || 0, note }); }}>
    <strong>{tr('Set the price for this customer')}</strong>
    {enquiry.items.map(item => <label key={String(item.product)} className="enquiry-quote-line">
      <span>{productText(item)} <small>× {item.qty}</small></span>
      <span className="enquiry-quote-input"><i>₹</i><input type="number" inputMode="decimal" min="0.01" step="0.01" required placeholder={tr('Rate')} aria-label={`${tr('Rate per unit')} – ${item.name}`} value={prices[String(item.product)]} onChange={e => setPrices(current => ({ ...current, [String(item.product)]: e.target.value }))} /></span>
      <b>{rupees((Number(prices[String(item.product)]) || 0) * item.qty)}</b>
    </label>)}
    <label className="enquiry-quote-line"><span>{tr('Delivery charge')} <small>({tr('optional')})</small></span><span className="enquiry-quote-input"><i>₹</i><input type="number" inputMode="decimal" min="0" step="0.01" placeholder="0" value={deliveryFee} onChange={e => setDeliveryFee(e.target.value)} /></span><b>{rupees(deliveryFee)}</b></label>
    <label className="enquiry-quote-note">{tr('Note for the customer (optional)')}<input maxLength={500} placeholder={tr('e.g. pickup day or offer')} value={note} onChange={e => setNote(e.target.value)} /></label>
    <p className="enquiry-quote-total"><span>{tr('Total to pay')}</span><b>{rupees(total)}</b></p>
    <div className="enquiry-actions"><button type="submit" disabled={busy || !ready}><Icon name="check" size={16} />{tr('Approve & send price')}</button><button type="button" className="secondary" disabled={busy} onClick={onCancel}>{tr('Cancel')}</button></div>
  </form>;
}

export default function AdminEnquiries({ onChange }) {
  const [status, setStatus] = useState('pending'), [query, setQuery] = useState(''), [term, setTerm] = useState('');
  const [list, setList] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(''), [quoting, setQuoting] = useState('');
  // Wait for typing to pause before searching.
  useEffect(() => { const timer = setTimeout(() => setTerm(query.trim()), 300); return () => clearTimeout(timer); }, [query]);
  const load = async () => {
    setError('');
    try { setList((await api.get('/admin/enquiries', { params: { status, q: term } })).data); }
    catch (e) { setError(errMsg(e)); setList([]); }
  };
  useEffect(() => { load(); }, [status, term]);
  const send = async (enquiry, body) => {
    setBusy(enquiry._id); setError('');
    try { await api.put(`/admin/enquiries/${enquiry._id}/decision`, body); setQuoting(''); await load(); onChange?.(); }
    catch (e) { setError(errMsg(e)); }
    finally { setBusy(''); }
  };
  const reject = enquiry => {
    const note = prompt(tr('Reason for the customer (optional), e.g. out of stock:'), '');
    if (note !== null) send(enquiry, { status: 'rejected', note });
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
        <ul className="enquiry-items">{e.items.map((item, k) => <li key={k}>{item.image ? <img src={item.image} alt="" loading="lazy" /> : <span className="enquiry-item-dot"><Icon name="leaf" size={16} /></span>}<span>{productText(item)}<small>{tr(item.category)}{item.price > 0 && <> · {rupees(item.price)} {tr('each')}</>}</small></span><b>× {item.qty}</b></li>)}</ul>
        {e.total > 0 && <p className="enquiry-quote-total"><span>{tr('Total')}{e.deliveryFee > 0 && <small> ({tr('incl. delivery')} {rupees(e.deliveryFee)})</small>}</span><b>{rupees(e.total)}</b></p>}
        {e.order && e.status === 'ordered' && <p className="muted enquiry-note">{tr('Order')} #{String(e.order).slice(-8).toUpperCase()} — {tr('see Customer orders below for payment and delivery.')}</p>}
        {(e.phone || e.email) && <div className="admin-contact">{e.phone && <><a href={'tel:' + e.phone}><Icon name="phone" size={14} />{tr('Call')}</a><a href={'https://wa.me/' + digits(e.phone)} target="_blank" rel="noreferrer">{tr('WhatsApp')} ↗</a></>}{!e.phone && e.email && <a href={'mailto:' + e.email}>{e.email}</a>}</div>}
        {e.note && <p className="muted enquiry-note">{tr('Note')}: {e.note}</p>}
        {e.status === 'pending' && (quoting === e._id
          ? <QuoteForm enquiry={e} busy={busy === e._id} onCancel={() => setQuoting('')} onApprove={quote => send(e, { status: 'approved', ...quote })} />
          : <div className="enquiry-actions"><button type="button" disabled={busy === e._id} onClick={() => setQuoting(e._id)}><Icon name="check" size={16} />{tr('Approve')}</button><button type="button" className="secondary danger" disabled={busy === e._id} onClick={() => reject(e)}><Icon name="close" size={16} />{tr('Reject')}</button></div>)}
      </article>)}</div>}
  </section>;
}
