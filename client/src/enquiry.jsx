// Enquiry cart: customers collect several products (no prices, no sign-in needed) and send
// the whole list to the shop in one WhatsApp message. The list is kept in this browser only.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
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
const clampQty = qty => Math.max(1, Math.min(MAX_QTY, Math.trunc(Number(qty) || 1)));

export const enquiryCart = {
  add: (p, qty = 1) => write(items.some(i => i.id === p._id)
    ? items.map(i => i.id === p._id ? { ...i, qty: clampQty(i.qty + qty) } : i)
    : [...items, { id: p._id, name: p.name, nameGu: p.nameGu || '', category: p.category || '', categoryGu: p.categoryGu || '', image: p.images?.[0] || '', qty: clampQty(qty) }]),
  setQty: (id, qty) => write(items.map(i => i.id === id ? { ...i, qty: clampQty(qty) } : i)),
  remove: id => write(items.filter(i => i.id !== id)),
  clear: () => write([]),
};
export function useEnquiryCart() {
  const list = useSyncExternalStore(subscribe, () => items, () => items);
  return { items: list, count: list.reduce((sum, i) => sum + i.qty, 0), ...enquiryCart };
}

/** Quantity + "Add to cart" for one product on its card or product page. */
export function EnquiryAdd({ product, compact = false }) {
  const [qty, setQty] = useState(1), [added, setAdded] = useState(0);
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(0), 2400);
    return () => clearTimeout(timer);
  }, [added]);
  return <div className={`product-purchase${compact ? ' compact' : ''}`}>
    <QuantityControl value={qty} max={MAX_QTY} onChange={setQty} name={productText(product)} />
    <div className="purchase-buttons">
      <button type="button" className={`purchase-add${added ? ' is-added' : ''}`} onClick={event => {
        enquiryCart.add(product, qty);
        setAdded(value => value + 1);
        animateCartAdd(event.currentTarget, qty);
        haptic(15);
        // Shows the "Added to cart · View cart" message (CartToast in interactions.jsx).
        window.dispatchEvent(new CustomEvent('ras:cart-added', { detail: { name: productText(product), image: product.images?.[0], quantity: qty } }));
      }}><Icon name={added ? 'check' : 'bag'} size={18} />{tr(added ? 'Added to cart' : 'Add to cart')}</button>
    </div>
  </div>;
}

const NAME_KEY = 'ras-enquiry-contact';
const savedContact = () => { try { return JSON.parse(localStorage.getItem(NAME_KEY) || '{}'); } catch { return {}; } };

/** The /cart page: review the list, then send it on WhatsApp. */
export function EnquiryCartPage() {
  const { items: list, setQty, remove, clear } = useEnquiryCart();
  const [contact, setContact] = useState(() => ({ name: '', place: '', ...savedContact() }));
  const change = (key, value) => setContact(current => {
    const next = { ...current, [key]: value };
    try { localStorage.setItem(NAME_KEY, JSON.stringify(next)); } catch { /* Optional convenience only. */ }
    return next;
  });
  if (!list.length) return <div className="empty-state cart-empty"><Icon name="bag" size={40} /><h2>{tr('Your cart is empty')}</h2><p>{tr('Add the products you need, then send us the full list on WhatsApp. We will reply with prices and availability.')}</p><Link className="btn" to="/shop">{tr('Browse products')}<Icon name="arrow" size={18} /></Link></div>;
  const lines = list.map((i, index) => `${index + 1}. ${i.name}${i.category ? ` (${i.category})` : ''} × ${i.qty}`);
  const about = [contact.name.trim() && `${tr('Name')}: ${contact.name.trim()}`, contact.place.trim() && `${tr('Village / city')}: ${contact.place.trim()}`].filter(Boolean);
  const message = [`${tr('Hello')} ${SHOP.name}, ${tr('I would like the price and availability for these products')}:`, '', ...lines, ...(about.length ? ['', ...about] : [])].join('\n');
  const href = `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(message)}`;
  const count = list.reduce((sum, i) => sum + i.qty, 0);
  return <><div className="cart-page">
    <section className="cart-items"><div className="cart-title"><h1>{tr('Your cart')}</h1><p className="muted">{tr('Send this list on WhatsApp and we will reply with prices and availability.')}</p></div>
      {list.map(i => <article className="cart-line" key={i.id}>
        <Link to={'/product/' + i.id} className="cart-thumb" tabIndex={-1} aria-hidden="true">{i.image ? <img src={i.image} alt="" loading="lazy" /> : <Icon name="leaf" size={28} />}</Link>
        <div className="cart-line-info"><Link to={'/product/' + i.id} className="cart-item-name">{productText(i)}</Link>{i.category && <span className="muted">{productText(i, 'category')}</span>}</div>
        <QuantityControl value={i.qty} max={MAX_QTY} onChange={qty => setQty(i.id, qty)} name={productText(i)} />
        <span className="cart-line-total" aria-hidden="true" />
        <button type="button" className="cart-remove" onClick={() => remove(i.id)} aria-label={`${tr('Remove')} ${productText(i)}`} title={tr('Remove')}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg></button>
      </article>)}
      <div className="enquiry-cart-actions"><Link className="text-link cart-continue" to="/shop">← {tr('Continue shopping')}</Link><button type="button" className="link danger" onClick={() => { if (confirm(tr('Remove all products from your cart?'))) clear(); }}>{tr('Clear cart')}</button></div>
    </section>
    <aside className="cart-summary" aria-label={tr('Send enquiry')}><h2>{tr('Send enquiry')}</h2>
      <p><span>{tr('Products')}</span><span>{list.length}</span></p>
      <p><span>{tr('Total quantity')}</span><span>{count}</span></p>
      <label className="enquiry-field">{tr('Your name (optional)')}<input value={contact.name} maxLength={80} autoComplete="name" onChange={event => change('name', event.target.value)} /></label>
      <label className="enquiry-field">{tr('Village / city (optional)')}<input value={contact.place} maxLength={80} onChange={event => change('place', event.target.value)} /></label>
      <a className="btn enquiry-send" href={href} target="_blank" rel="noreferrer"><Icon name="phone" size={18} />{tr('Send enquiry on WhatsApp')}</a>
      <small><Icon name="check" size={14} />{tr('We reply with prices and availability')}</small>
      <small><Icon name="pin" size={14} />{tr('Your local Gondal shop')}</small>
    </aside>
  </div>
  <div className="fx-buybar"><div className="fx-buybar-total"><small>{tr('Products')}</small><b>{list.length}</b></div><a className="btn fx-place" href={href} target="_blank" rel="noreferrer">{tr('Send on WhatsApp')}<Icon name="arrow" size={18} /></a></div>
  </>;
}
