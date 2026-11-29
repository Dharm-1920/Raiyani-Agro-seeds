// Enquiry cart: customers collect several products (no prices, no sign-in needed) and send
// the whole list to the shop in one WhatsApp message. The list is kept in this browser only.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from './api';
import { useAuth } from './context';
import { productText, tr } from './language.jsx';
import { SHOP } from './config';
import Icon from './icons';
import { QuantityControl, animateCartAdd } from './purchase.jsx';
import { haptic } from './interactions.jsx';
import './enquiry.css';

const KEY = 'ras-enquiry-cart';
const MAX_QTY = 10000;
const listeners = new Set();
const read = () => { try { const items = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(items) ? items : []; } catch { return []; } };
let items = read();
const write = next => {
  items = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Storage may be disabled; the list still works for this visit. */ }
  listeners.forEach(listener => listener());
};
const subscribe = listener => {
  listeners.add(listener);
  // Keeps several open tabs in step.
  const sync = event => { if (event.key === KEY) { items = read(); listener(); } };
  window.addEventListener('storage', sync);
  return () => { listeners.delete(listener); window.removeEventListener('storage', sync); };
};
// Customers can ask for at most what is in stock (older saved carts without a stock figure use MAX_QTY;
// the server checks real stock again when the enquiry is sent).
export const stockLimit = stock => Number.isFinite(Number(stock)) && stock !== null && stock !== undefined ? Math.max(0, Math.min(MAX_QTY, Math.floor(Number(stock)))) : MAX_QTY;
const clampQty = (qty, stock) => Math.max(1, Math.min(stockLimit(stock), Math.trunc(Number(qty) || 1)));

export const enquiryCart = {
  add: (p, qty = 1) => write(items.some(i => i.id === p._id)
    ? items.map(i => i.id === p._id ? { ...i, stock: p.stock, qty: clampQty(i.qty + qty, p.stock) } : i)
    : [...items, { id: p._id, name: p.name, nameGu: p.nameGu || '', category: p.category || '', categoryGu: p.categoryGu || '', image: p.images?.[0] || '', stock: p.stock, qty: clampQty(qty, p.stock) }]),
  setQty: (id, qty) => write(items.map(i => i.id === id ? { ...i, qty: clampQty(qty, i.stock) } : i)),
  // After sending, the server reports current stock; shrink any line that is now above it.
  updateStock: stockById => write(items.map(i => stockById[i.id] === undefined ? i : { ...i, stock: stockById[i.id], qty: clampQty(i.qty, stockById[i.id]) })),
  remove: id => write(items.filter(i => i.id !== id)),
  clear: () => write([]),
};
export function useEnquiryCart() {
  const list = useSyncExternalStore(subscribe, () => items, () => items);
  return { items: list, count: list.reduce((sum, i) => sum + i.qty, 0), ...enquiryCart };
}

/** Quantity + "Add to cart" for one product on its card or product page. */
export function EnquiryAdd({ product, compact = false }) {
  const { items: list } = useEnquiryCart();
  const [qty, setQty] = useState(1), [added, setAdded] = useState(0);
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(0), 2400);
    return () => clearTimeout(timer);
  }, [added]);
  const stock = stockLimit(product.stock);
  const inCart = list.find(i => i.id === product._id)?.qty || 0;
  const remaining = Math.max(0, stock - inCart);
  const quantity = Math.max(1, Math.min(qty, remaining || 1));
  return <div className={`product-purchase${compact ? ' compact' : ''}`}>
    <QuantityControl value={quantity} max={Math.max(1, remaining)} disabled={!remaining} onChange={setQty} name={productText(product)} />
    <div className="purchase-buttons">
      <button type="button" className={`purchase-add${added ? ' is-added' : ''}`} disabled={!remaining} onClick={event => {
        enquiryCart.add(product, quantity);
        setAdded(value => value + 1);
        setQty(1);
        animateCartAdd(event.currentTarget, quantity);
        haptic(15);
        // Shows the "Added to cart · View cart" message (CartToast in interactions.jsx).
        window.dispatchEvent(new CustomEvent('ras:cart-added', { detail: { name: productText(product), image: product.images?.[0], quantity } }));
      }}><Icon name={added ? 'check' : 'bag'} size={18} />{tr(added ? 'Added to cart' : 'Add to cart')}</button>
    </div>
    {inCart > 0 && <span className="purchase-feedback" role="status">{tr(remaining ? 'In your cart: {cart} · {left} more available' : 'All available stock is in your cart.').replace('{cart}', inCart).replace('{left}', remaining)}</span>}
  </div>;
}

const NAME_KEY = 'ras-enquiry-contact';
const savedContact = () => { try { return JSON.parse(localStorage.getItem(NAME_KEY) || '{}'); } catch { return {}; } };

const STATUS_LABEL = { pending: 'Waiting for approval', approved: 'Approved', rejected: 'Not approved' };
const STATUS_TONE = { pending: 'placed', approved: 'delivered', rejected: 'cancelled' };
/** Customer's own enquiries with their status (shown on the My orders page). */
export function MyEnquiries() {
  const { user } = useAuth();
  const [list, setList] = useState(null), [error, setError] = useState('');
  useEffect(() => { api.get('/enquiries/mine').then(r => setList(r.data)).catch(e => setError(errMsg(e))); }, []);
  if (error) return <p className="err" role="alert">{tr(error)}</p>;
  if (!list?.length) return null;
  return <section className="my-enquiries" aria-labelledby="my-enquiries-title">
    <div className="my-enquiries-head"><h2 id="my-enquiries-title">{tr('My enquiries')}</h2>{user?.customerCode && <span className="tag">{tr('Customer ID')}: {user.customerCode}</span>}</div>
    {list.map(e => <article className="my-enquiry" key={e._id}>
      <div className="my-enquiry-top"><b>{e.code}</b><span className={'tag ' + STATUS_TONE[e.status]}>{tr(STATUS_LABEL[e.status])}</span><small className="muted">{new Date(e.createdAt).toLocaleDateString('en-IN')}</small></div>
      <ul>{e.items.map((item, k) => <li key={k}>{productText(item)} × {item.qty}</li>)}</ul>
      {e.note && <p className="muted">{tr('Shop note')}: {e.note}</p>}
      {e.status === 'pending' && <a className="text-link" href={whatsappHref(enquiryMessage(e))} target="_blank" rel="noreferrer">{tr('Send again on WhatsApp')} ↗</a>}
    </article>)}
  </section>;
}

/** WhatsApp text for a saved enquiry: enquiry number and customer ID first so the shop can find it at once. */
export function enquiryMessage(enquiry) {
  const rows = enquiry.items.map((item, index) => `${index + 1}. ${item.name}${item.category ? ` (${item.category})` : ''} – ${tr('Qty')}: ${item.qty}`);
  return [
    `🙏 ${tr('Hello')} ${SHOP.name},`,
    tr('I have sent an enquiry from your website.'),
    '',
    `🧾 ${tr('Enquiry no.')}: ${enquiry.code}`,
    `🆔 ${tr('Customer ID')}: ${enquiry.customerCode}`,
    `👤 ${tr('Name')}: ${enquiry.name}`,
    enquiry.phone ? `📞 ${tr('Phone')}: ${enquiry.phone}` : null,
    enquiry.place ? `📍 ${tr('Village / city')}: ${enquiry.place}` : null,
    '',
    `🛒 ${tr('Products')}:`,
    ...rows,
    '',
    tr('Please share the price and availability. Thank you!'),
  ].filter(line => line !== null).join('\n');
}
export const whatsappHref = text => `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(text)}`;

/** The /cart page: review the list, then send it as an enquiry (saved for the shop) and on WhatsApp. */
export function EnquiryCartPage() {
  const { items: list, setQty, remove, clear } = useEnquiryCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [contact, setContact] = useState(() => ({ name: '', place: '', ...savedContact() }));
  const [sending, setSending] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(null);
  const change = (key, value) => setContact(current => {
    const next = { ...current, [key]: value };
    try { localStorage.setItem(NAME_KEY, JSON.stringify(next)); } catch { /* Optional convenience only. */ }
    return next;
  });
  const send = async () => {
    if (!user) return navigate('/login', { state: { from: '/cart' } });
    setError(''); setSending(true);
    // Open the WhatsApp tab now (inside the tap) so browsers do not block it; it is pointed at the message once saved.
    let tab = null;
    try { tab = window.open('', '_blank'); } catch { tab = null; }
    try {
      const { data } = await api.post('/enquiries', { items: list.map(i => ({ productId: i.id, qty: i.qty })), name: contact.name.trim() || user.name, place: contact.place.trim() });
      const href = whatsappHref(enquiryMessage(data));
      if (tab && !tab.closed) tab.location.href = href;
      setSent({ ...data, href, opened: Boolean(tab && !tab.closed) });
      clear();
    } catch (e) {
      try { tab?.close(); } catch { /* ignore */ }
      if (e.response?.data?.stock) enquiryCart.updateStock(e.response.data.stock);
      setError(errMsg(e));
    } finally { setSending(false); }
  };
  if (sent) return <div className="empty-state cart-empty enquiry-sent"><Icon name="check" size={40} /><h2>{tr('Enquiry sent')} · {sent.code}</h2><p>{tr('The shop can see your enquiry now. You will get a notification when it is approved. Your customer ID is')} <b>{sent.customerCode}</b>.</p><a className="btn enquiry-send" href={sent.href} target="_blank" rel="noreferrer"><Icon name="phone" size={18} />{tr(sent.opened ? 'Open WhatsApp again' : 'Send on WhatsApp')}</a><Link className="text-link" to="/orders">{tr('See my enquiries')} →</Link></div>;
  if (!list.length) return <div className="empty-state cart-empty"><Icon name="bag" size={40} /><h2>{tr('Your cart is empty')}</h2><p>{tr('Add the products you need, then send us the full list on WhatsApp. We will reply with prices and availability.')}</p><Link className="btn" to="/shop">{tr('Browse products')}<Icon name="arrow" size={18} /></Link></div>;
  const count = list.reduce((sum, i) => sum + i.qty, 0);
  const sendLabel = user ? (sending ? 'Sending…' : 'Send enquiry') : 'Sign in to send enquiry';
  return <><div className="cart-page">
    <section className="cart-items"><div className="cart-title"><h1>{tr('Your cart')}</h1><p className="muted">{tr('Send this list on WhatsApp and we will reply with prices and availability.')}</p></div>
      {list.map(i => <article className="cart-line" key={i.id}>
        <Link to={'/product/' + i.id} className="cart-thumb" tabIndex={-1} aria-hidden="true">{i.image ? <img src={i.image} alt="" loading="lazy" /> : <Icon name="leaf" size={28} />}</Link>
        <div className="cart-line-info"><Link to={'/product/' + i.id} className="cart-item-name">{productText(i)}</Link>{i.category && <span className="muted">{productText(i, 'category')}</span>}</div>
        <div className="enquiry-qty"><QuantityControl value={i.qty} max={Math.max(1, stockLimit(i.stock))} onChange={qty => setQty(i.id, qty)} name={productText(i)} />{i.stock !== undefined && <small className="muted">{tr('Available')}: {stockLimit(i.stock)}</small>}</div>
        <span className="cart-line-total" aria-hidden="true" />
        <button type="button" className="cart-remove" onClick={() => remove(i.id)} aria-label={`${tr('Remove')} ${productText(i)}`} title={tr('Remove')}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg></button>
      </article>)}
      <div className="enquiry-cart-actions"><Link className="text-link cart-continue" to="/shop">← {tr('Continue shopping')}</Link><button type="button" className="link danger" onClick={() => { if (confirm(tr('Remove all products from your cart?'))) clear(); }}>{tr('Clear cart')}</button></div>
    </section>
    <aside className="cart-summary" aria-label={tr('Send enquiry')}><h2>{tr('Send enquiry')}</h2>
      <p><span>{tr('Products')}</span><span>{list.length}</span></p>
      <p><span>{tr('Total quantity')}</span><span>{count}</span></p>
      {user?.customerCode && <p><span>{tr('Customer ID')}</span><b>{user.customerCode}</b></p>}
      <label className="enquiry-field">{tr('Your name')}<input value={contact.name} maxLength={80} autoComplete="name" placeholder={user?.name || ''} onChange={event => change('name', event.target.value)} /></label>
      <label className="enquiry-field">{tr('Village / city (optional)')}<input value={contact.place} maxLength={80} onChange={event => change('place', event.target.value)} /></label>
      {error && <p className="err" role="alert">{tr(error)}</p>}
      <button type="button" className="btn enquiry-send" disabled={sending} onClick={send}><Icon name={user ? 'phone' : 'user'} size={18} />{tr(sendLabel)}</button>
      <small><Icon name="check" size={14} />{tr('Saved for the shop and sent on WhatsApp')}</small>
      <small><Icon name="pin" size={14} />{tr('Your local Gondal shop')}</small>
    </aside>
  </div>
  <div className="fx-buybar"><div className="fx-buybar-total"><small>{tr('Products')}</small><b>{list.length}</b></div><button type="button" className="btn fx-place" disabled={sending} onClick={send}>{tr(sendLabel)}<Icon name="arrow" size={18} /></button></div>
  </>;
}
