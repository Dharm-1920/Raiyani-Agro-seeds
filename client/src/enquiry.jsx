// Enquiry cart: customers collect several products (no prices, no sign-in needed) and send
// the whole list to the shop in one WhatsApp message. The list is kept in this browser only.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { errMsg } from './api';
import { useAuth } from './context';
import { productText, tr, useLanguage } from './language.jsx';
import { SHOP } from './config';
import Icon from './icons';
import { QuantityControl, animateCartAdd } from './purchase.jsx';
import { haptic } from './interactions.jsx';
import './enquiry.css';
import { payOnline } from './razorpay.js';
import { AskPriceButton, discountPercent, hasPrice, packText } from './price.jsx';
/** Message shown after an enquiry becomes an order. */
export const orderedMessage = (method, paid, problem) => problem ? problem
  : method === 'online' ? (paid ? 'Payment received. Thank you! Your order is confirmed.' : 'Order placed. Payment not finished yet – pay it from Pending payments.')
  : method === 'upi' ? 'Order placed. Scan the QR to pay.' : 'Order placed. Pay when you receive it.';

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

// Price details kept with each cart line (only filled in when the shop shows that product's price online).
const priceInfo = p => ({ price: p.priceVisible && p.price > 0 ? p.price : undefined, mrp: p.priceVisible ? p.mrp : undefined, priceVisible: Boolean(p.priceVisible && p.price > 0), packSize: p.packSize || '', unit: p.unit || '', unitGu: p.unitGu || '' });
export const enquiryCart = {
  add: (p, qty = 1) => write(items.some(i => i.id === p._id)
    ? items.map(i => i.id === p._id ? { ...i, ...priceInfo(p), stock: p.stock, qty: clampQty(i.qty + qty, p.stock) } : i)
    : [...items, { id: p._id, name: p.name, nameGu: p.nameGu || '', category: p.category || '', categoryGu: p.categoryGu || '', image: p.images?.[0] || '', ...priceInfo(p), stock: p.stock, qty: clampQty(qty, p.stock) }]),
  setQty: (id, qty) => write(items.map(i => i.id === id ? { ...i, qty: clampQty(qty, i.stock) } : i)),
  // After sending, the server reports current stock; shrink any line that is now above it.
  updateStock: stockById => write(items.map(i => stockById[i.id] === undefined ? i : { ...i, stock: stockById[i.id], qty: clampQty(i.qty, stockById[i.id]) })),
  // Latest price, pack size and stock from the shop (prices can change after a product was added).
  refresh: products => {
    const byId = new Map(products.map(p => [p._id, p]));
    const next = items.map(i => { const p = byId.get(i.id); return p ? { ...i, name: p.name, nameGu: p.nameGu || i.nameGu, ...priceInfo(p), stock: p.stock } : i; });
    if (JSON.stringify(next) !== JSON.stringify(items)) write(next);
  },
  remove: id => write(items.filter(i => i.id !== id)),
  clear: () => write([]),
};
export function useEnquiryCart() {
  const list = useSyncExternalStore(subscribe, () => items, () => items);
  return { items: list, count: list.reduce((sum, i) => sum + i.qty, 0), ...enquiryCart };
}

/** Quantity + "Add to cart" for one product on its card or product page. */
export function EnquiryAdd({ product, compact = false, qty: sharedQty, setQty: setSharedQty }) {
  const { items: list } = useEnquiryCart();
  // The product page shares the quantity with its "Price on request" WhatsApp button.
  const [ownQty, setOwnQty] = useState(1), [added, setAdded] = useState(0);
  const qty = sharedQty ?? ownQty, setQty = setSharedQty || setOwnQty;
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(0), 2400);
    return () => clearTimeout(timer);
  }, [added]);
  const stock = stockLimit(product.stock);
  const inCart = list.find(i => i.id === product._id)?.qty || 0;
  const remaining = Math.max(0, stock - inCart);
  const quantity = Math.max(1, Math.min(qty, remaining || 1));
  // Product cards show just "Add to cart" (one at a time); the product page and the cart have the quantity control.
  return <div className={`product-purchase${compact ? ' compact' : ''}`}>
    {!compact && <QuantityControl value={quantity} max={Math.max(1, remaining)} disabled={!remaining} onChange={setQty} name={productText(product)} />}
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

const STATUS_LABEL = { pending: 'Waiting for approval', approved: 'Approved – ready to pay', rejected: 'Not approved', ordered: 'Ordered' };
const STATUS_TONE = { pending: 'placed', approved: 'confirmed', rejected: 'cancelled', ordered: 'delivered' };
const rupees = value => '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

/** Delivery details + UPI / cash on delivery for an approved enquiry. Creates a normal order at the agreed price. */
export function PayEnquiry({ enquiry, onOrdered, onCancel }) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const [shipping, setShipping] = useState({ name: user?.name || enquiry.name || '', phone: user?.phone || enquiry.phone || '', address: user?.address || enquiry.place || '' });
  const [options, setOptions] = useState(null), [method, setMethod] = useState('cod'), [busy, setBusy] = useState(false), [error, setError] = useState('');
  // Online (Razorpay, confirmed automatically) is preferred when set up; the manual UPI QR is then not offered.
  useEffect(() => { api.get('/payments/options').then(r => { setOptions(r.data); if (r.data.online) setMethod('online'); else if (r.data.upi) setMethod('upi'); }).catch(() => setOptions({ upi: false })); }, []);
  const change = key => event => setShipping(current => ({ ...current, [key]: event.target.value }));
  const submit = async event => {
    event.preventDefault();
    setBusy(true); setError('');
    let order;
    try {
      const { data } = await api.post(`/enquiries/${enquiry._id}/order`, { accountId: user?.id, shipping: { name: shipping.name.trim(), phone: shipping.phone.trim(), address: shipping.address.trim() }, paymentMethod: method, invoiceLanguage: language === 'gu' ? 'gu' : 'en' });
      order = data.order;
      if (method !== 'online') return onOrdered(order, method, false);
      const result = await payOnline(order._id, data.razorpay);
      onOrdered(result.order || order, method, result.paid);
    } catch (e) {
      // The order exists even if the payment window failed; it can be paid later from Pending payments.
      if (order) return onOrdered(order, method, false, errMsg(e));
      setError(errMsg(e)); setBusy(false);
    }
  };
  return <form className="pay-enquiry" onSubmit={submit}>
    <strong>{tr('Delivery details')}</strong>
    <label>{tr('Name')}<input required maxLength={120} autoComplete="name" value={shipping.name} onChange={change('name')} /></label>
    <label>{tr('Phone')}<input required type="tel" inputMode="tel" maxLength={20} autoComplete="tel" value={shipping.phone} onChange={change('phone')} /></label>
    <label>{tr('Address')}<textarea required rows={2} maxLength={500} autoComplete="street-address" value={shipping.address} onChange={change('address')} /></label>
    <fieldset className="pay-enquiry-methods"><legend>{tr('Payment')}</legend>
      {options?.online && <label className={method === 'online' ? 'is-on' : ''}><input type="radio" name={'pay-' + enquiry._id} value="online" checked={method === 'online'} onChange={() => setMethod('online')} /><span><b>{tr('Pay online')}</b><small>{tr('UPI, card or net banking · confirmed instantly')}</small></span></label>}
      {options?.upi && !options?.online &&<label className={method === 'upi' ? 'is-on' : ''}><input type="radio" name={'pay-' + enquiry._id} value="upi" checked={method === 'upi'} onChange={() => setMethod('upi')} /><span><b>{tr('UPI QR')}</b><small>{tr('Pay now with any UPI app')}</small></span></label>}
      <label className={method === 'cod' ? 'is-on' : ''}><input type="radio" name={'pay-' + enquiry._id} value="cod" checked={method === 'cod'} onChange={() => setMethod('cod')} /><span><b>{tr('Cash on delivery')}</b><small>{tr('Pay when you receive it')}</small></span></label>
    </fieldset>
    {error && <p className="err" role="alert">{tr(error)}</p>}
    <div className="pay-enquiry-actions"><button type="submit" className="btn" disabled={busy || !options}>{tr(busy ? 'Placing order…' : method === 'cod' ? 'Place order' : 'Pay')} {rupees(enquiry.total)}</button><button type="button" className="secondary" disabled={busy} onClick={onCancel}>{tr('Cancel')}</button></div>
  </form>;
}

/** Customer's own enquiries with their status (shown on the My orders page). Approved ones can be paid here. */
export function MyEnquiries({ onOrdered }) {
  const { user } = useAuth();
  const [list, setList] = useState(null), [error, setError] = useState(''), [paying, setPaying] = useState('');
  const load = () => api.get('/enquiries/mine').then(r => setList(r.data)).catch(e => setError(errMsg(e)));
  useEffect(() => { load(); }, []);
  if (error) return <p className="err" role="alert">{tr(error)}</p>;
  if (!list?.length) return null;
  return <section className="my-enquiries" aria-labelledby="my-enquiries-title">
    <div className="my-enquiries-head"><h2 id="my-enquiries-title">{tr('My enquiries')}</h2>{user?.customerCode && <span className="tag">{tr('Customer ID')}: {user.customerCode}</span>}</div>
    {list.map(e => <article className={'my-enquiry is-' + e.status} key={e._id}>
      <div className="my-enquiry-top"><b>{e.code}</b><span className={'tag ' + STATUS_TONE[e.status]}>{tr(STATUS_LABEL[e.status])}</span><small className="muted">{new Date(e.createdAt).toLocaleDateString('en-IN')}</small></div>
      <ul className={e.total > 0 ? 'has-prices' : ''}>{e.items.map((item, k) => <li key={k}><span>{productText(item)} × {item.qty}</span>{item.price > 0 && <span className="muted">{rupees(item.price)} {tr('each')} · <b>{rupees(item.price * item.qty)}</b></span>}</li>)}</ul>
      {e.total > 0 && <p className="my-enquiry-total">{e.deliveryFee > 0 && <small>{tr('Delivery')}: {rupees(e.deliveryFee)}</small>}<span>{tr('Total')}</span><b>{rupees(e.total)}</b></p>}
      {e.note && <p className="muted">{tr('Shop note')}: {e.note}</p>}
      {e.status === 'pending' && <a className="text-link" href={whatsappHref(enquiryMessage(e))} target="_blank" rel="noreferrer">{tr('Send again on WhatsApp')} ↗</a>}
      {e.status === 'approved' && (paying === e._id
        ? <PayEnquiry enquiry={e} onCancel={() => setPaying('')} onOrdered={(...result) => { setPaying(''); load(); onOrdered?.(...result); }} />
        : <button type="button" className="btn pay-enquiry-open" onClick={() => setPaying(e._id)}><Icon name="cash" size={18} />{tr('Pay now')} · {rupees(e.total)}</button>)}
      {e.status === 'ordered' && e.order && <p className="muted">{tr('Order')} #{String(e.order).slice(-8).toUpperCase()} — {tr('see it in your orders below.')}</p>}
    </article>)}
  </section>;
}

/** After sending: waits for the shop's decision (checks every few seconds) and, once approved,
 *  shows the agreed prices with the payment options right here. */
function EnquirySent({ sent }) {
  const navigate = useNavigate();
  const [enquiry, setEnquiry] = useState(sent), [paying, setPaying] = useState(false);
  useEffect(() => {
    if (enquiry.status !== 'pending') return;
    let alive = true;
    const check = () => api.get('/enquiries/mine').then(r => { const latest = r.data.find(e => e._id === sent._id); if (alive && latest) setEnquiry(current => ({ ...current, ...latest })); }).catch(() => {});
    const timer = setInterval(() => { if (document.visibilityState === 'visible') check(); }, 8000);
    const visible = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', visible);
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', visible); };
  }, [enquiry.status, sent._id]);
  const ordered = (order, method, paid, problem) => navigate('/orders', { state: { paymentMessage: orderedMessage(method, paid, problem), qrOrder: method === 'upi' ? order._id : null } });
  if (enquiry.status === 'approved') return <div className="enquiry-approved">
    <div className="enquiry-approved-head"><Icon name="check" size={30} /><div><h2>{tr('Approved')} · {enquiry.code}</h2><p>{tr('The shop has set the price. Pay now to confirm your order.')}</p></div></div>
    <ul className="enquiry-approved-items">{enquiry.items.map((item, k) => <li key={k}><span>{productText(item)} × {item.qty}</span><span className="muted">{rupees(item.price)} {tr('each')}</span><b>{rupees(item.price * item.qty)}</b></li>)}</ul>
    {enquiry.deliveryFee > 0 && <p className="enquiry-approved-row"><span>{tr('Delivery')}</span><b>{rupees(enquiry.deliveryFee)}</b></p>}
    <p className="enquiry-approved-row is-total"><span>{tr('Total')}</span><b>{rupees(enquiry.total)}</b></p>
    {enquiry.note && <p className="muted">{tr('Shop note')}: {enquiry.note}</p>}
    {paying ? <PayEnquiry enquiry={enquiry} onCancel={() => setPaying(false)} onOrdered={ordered} />
      : <button type="button" className="btn enquiry-send" onClick={() => setPaying(true)}><Icon name="cash" size={18} />{tr('Pay now')} · {rupees(enquiry.total)}</button>}
  </div>;
  if (enquiry.status === 'rejected') return <div className="empty-state cart-empty enquiry-sent"><Icon name="close" size={40} /><h2>{tr('Not approved')} · {enquiry.code}</h2><p>{tr('The shop could not accept this enquiry.')}{enquiry.note && <> {tr('Shop note')}: {enquiry.note}</>}</p><Link className="btn" to="/shop">{tr('Browse products')}<Icon name="arrow" size={18} /></Link></div>;
  return <div className="empty-state cart-empty enquiry-sent"><Icon name="check" size={40} /><h2>{tr('Enquiry sent')} · {enquiry.code}</h2><p>{tr('The shop can see your enquiry now. Keep this page open: when the shop approves it, the price and payment options appear here. Your customer ID is')} <b>{enquiry.customerCode}</b>.</p>
    <p className="enquiry-waiting" role="status"><span className="enquiry-waiting-dot" aria-hidden="true" />{tr('Waiting for the shop to approve…')}</p>
    <div className="enquiry-sent-actions"><a className="btn enquiry-send" href={sent.href} target="_blank" rel="noreferrer"><Icon name="phone" size={18} />{tr(sent.opened ? 'Open WhatsApp again' : 'Send on WhatsApp')}</a><Link className="secondary" to="/payments">{tr('Pending payments')} →</Link></div></div>;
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
  const { language } = useLanguage();
  // Refresh prices and stock for the products in the cart (one request).
  const ids = list.map(i => i.id).join(',');
  useEffect(() => {
    if (!ids) return;
    let alive = true;
    api.get('/products', { params: { ids, limit: 100 } }).then(r => { if (alive) enquiryCart.refresh(r.data.items || []); }).catch(() => {});
    return () => { alive = false; };
  }, [ids]);
  if (sent) return <EnquirySent sent={sent} />;
  if (!list.length) return <div className="empty-state cart-empty"><Icon name="bag" size={40} /><h2>{tr('Your cart is empty')}</h2><p>{tr('Add the products you need, then send us the full list on WhatsApp. We will reply with prices and availability.')}</p><Link className="btn" to="/shop">{tr('Browse products')}<Icon name="arrow" size={18} /></Link></div>;
  const count = list.reduce((sum, i) => sum + i.qty, 0);
  const sendLabel = user ? (sending ? 'Sending…' : 'Send enquiry') : 'Sign in to send enquiry';
  // The total is shown only when every product has a price online; otherwise the shop confirms it on WhatsApp.
  const unpriced = list.filter(i => !hasPrice(i));
  const total = list.reduce((sum, i) => sum + (hasPrice(i) ? i.price * i.qty : 0), 0);
  const askAll = unpriced.length > 0 && <AskPriceButton lines={unpriced.map(i => ({ product: i, qty: i.qty }))} label={language === 'gu' ? (unpriced.length > 1 ? 'બધાના ભાવ WhatsApp પર પૂછો' : 'ભાવ પૂછો') : (unpriced.length > 1 ? 'Ask all prices on WhatsApp' : 'Price on request')} />;
  return <><div className="cart-page">
    <section className="cart-items"><div className="cart-title"><h1>{tr('Your cart')}</h1><p className="muted">{tr('Send this list on WhatsApp and we will reply with prices and availability.')}</p></div>
      {list.map(i => <article className="cart-line" key={i.id}>
        <Link to={'/product/' + i.id} className="cart-thumb" tabIndex={-1} aria-hidden="true">{i.image ? <img src={i.image} alt="" width="72" height="72" loading="lazy" decoding="async" /> : <Icon name="leaf" size={28} />}</Link>
        <div className="cart-line-info"><Link to={'/product/' + i.id} className="cart-item-name">{productText(i)}</Link>{(i.category || packText(i)) && <span className="muted">{[i.category && productText(i, 'category'), packText(i)].filter(Boolean).join(' · ')}</span>}
          {hasPrice(i) ? <span className="cart-line-price">{rupees(i.price)} {tr('each')}{discountPercent(i) > 0 && <s>{rupees(i.mrp)}</s>}</span> : <AskPriceButton product={i} qty={i.qty} compact />}
          {Number(i.stock) <= 0 && <span className="stock-badge is-out">{tr('Out of stock')}</span>}</div>
        <div className="enquiry-qty"><QuantityControl value={i.qty} max={Math.max(1, stockLimit(i.stock))} onChange={qty => setQty(i.id, qty)} name={productText(i)} />{i.stock !== undefined && <small className="muted">{tr('Available')}: {stockLimit(i.stock)}</small>}</div>
        <span className="cart-line-total">{hasPrice(i) ? rupees(i.price * i.qty) : ''}</span>
        <button type="button" className="cart-remove" onClick={() => remove(i.id)} aria-label={`${tr('Remove')} ${productText(i)}`} title={tr('Remove')}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg></button>
      </article>)}
      <div className="enquiry-cart-actions"><Link className="text-link cart-continue" to="/shop">← {tr('Continue shopping')}</Link><button type="button" className="link danger" onClick={() => { if (confirm(tr('Remove all products from your cart?'))) clear(); }}>{tr('Clear cart')}</button></div>
    </section>
    <aside className="cart-summary" aria-label={tr('Send enquiry')}><h2>{tr('Send enquiry')}</h2>
      <p><span>{tr('Products')}</span><span>{list.length}</span></p>
      <p><span>{tr('Total quantity')}</span><span>{count}</span></p>
      {unpriced.length === 0 ? <p className="cart-summary-total"><span>{tr('Total')}</span><b>{rupees(total)}</b></p>
        : <p className="cart-total-pending"><Icon name="phone" size={16} /><span>{tr('Total to be confirmed on WhatsApp')}</span></p>}
      {askAll}
      {user?.customerCode && <p><span>{tr('Customer ID')}</span><b>{user.customerCode}</b></p>}
      <label className="enquiry-field">{tr('Your name')}<input value={contact.name} maxLength={80} autoComplete="name" placeholder={user?.name || ''} onChange={event => change('name', event.target.value)} /></label>
      <label className="enquiry-field">{tr('Village / city (optional)')}<input value={contact.place} maxLength={80} onChange={event => change('place', event.target.value)} /></label>
      {error && <p className="err" role="alert">{tr(error)}</p>}
      <button type="button" className="btn enquiry-send" disabled={sending} onClick={send}><Icon name={user ? 'phone' : 'user'} size={18} />{tr(sendLabel)}</button>
      <small><Icon name="check" size={14} />{tr('Saved for the shop and sent on WhatsApp')}</small>
      <small><Icon name="pin" size={14} />{tr('Your local Gondal shop')}</small>
    </aside>
  </div>
  <div className="fx-buybar"><div className="fx-buybar-total">{unpriced.length === 0 ? <><small>{tr('Total')}</small><b>{rupees(total)}</b></> : <><small>{tr('Products')}: {list.length}</small><b className="fx-buybar-pending">{tr('Total on WhatsApp')}</b></>}</div><button type="button" className="btn fx-place" disabled={sending} onClick={send}>{tr(sendLabel)}<Icon name="arrow" size={18} /></button></div>
  </>;
}
