// Pages for signed-in customers (orders, account) and the older checkout. Loaded only when opened,
// so first-time visitors on slow phones do not download them.
import AddressBook from './address-book.jsx';
import { tr, productText, useLanguage } from './language.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { PurchaseSteps, OrderTracker, paymentState, ORDER_STATUS_LABELS } from './shop-ui.jsx';
import { haptic, useTween } from './interactions.jsx';
import api, { errMsg } from './api';
import { useAuth, useCart } from './context';
import Icon from './icons';
import { AccountProfile } from './account-profile.jsx';
import InvoiceButton, { InvoicePreferences } from './invoice.jsx';
import { PaymentQR, paymentError, refundText } from './payment.jsx';
import { QuantityControl } from './purchase.jsx';
import { MyEnquiries, orderedMessage } from './enquiry.jsx';
import { PendingPaymentsBanner } from './pending-payments.jsx';
import { rs } from './pages';
export function Cart() {
  const {
    items,
    setQty,
    remove,
    total,
    ready: cartReady,
    saving
  } = useCart();
  const { language } = useLanguage();
  // Totals count smoothly to their new value when quantities change.
  const shownSubtotal = useTween(total), shownTotal = useTween(total + deliveryFee(total));
  if (!cartReady) return <div className="cart-page" aria-busy="true" aria-label={tr("Loading your account cart…")}><div className="skeleton cart-skeleton" /><div className="skeleton cart-skeleton short" /></div>;
  if (!items.length) return <div className="empty-state cart-empty"><Icon name="bag" size={40} /><h2>{tr("Your cart is empty")}</h2><p>{tr("Find seeds, fertilizers and tools for your next season.")}</p><Link className="btn" to="/shop">{tr("Browse products")}<Icon name="arrow" size={18} /></Link></div>;
  const fee = deliveryFee(total), remaining = FREE_DELIVERY_FROM - total;
  return <><PurchaseSteps current={0} /><div className="cart-page">
    <section className="cart-items"><div className="cart-title"><h1>{tr("Your cart")}</h1><p className="muted" role="status">{tr(saving ? 'Saving your cart…' : 'Your cart is saved to your account.')}</p></div>
      <div className={'delivery-progress' + (remaining <= 0 ? ' done' : '')}><p><Icon name="truck" size={18} /><span>{remaining > 0 ? (language === 'gu' ? <>મફત ડિલિવરી માટે <b>{rs(remaining)}</b> ની વધુ ખરીદી કરો</> : <>Add <b>{rs(remaining)}</b> more for free delivery</>) : tr("You have unlocked free delivery!")}</span></p><span className="delivery-bar" aria-hidden="true"><i style={{ width: Math.min(100, total / FREE_DELIVERY_FROM * 100) + '%' }} /></span></div>
      {items.map(i => <article className="cart-line" key={i.id}>
        <Link to={'/product/' + i.id} className="cart-thumb" tabIndex={-1} aria-hidden="true">{i.image ? <img src={i.image} alt="" loading="lazy" /> : <Icon name="leaf" size={28} />}</Link>
        <div className="cart-line-info"><Link to={'/product/' + i.id} className="cart-item-name">{productText(i)}</Link><span className="muted">{tr(rs(i.price))} {tr("each")}</span>{!i.stock && <span className="tag cancelled">{tr("Out of stock")}</span>}</div>
        <QuantityControl value={i.qty} max={i.stock} disabled={!i.stock} onChange={qty => setQty(i.id, qty)} name={productText(i)} />
        <b className="cart-line-total">{tr(rs(i.price * i.qty))}</b>
        <button type="button" className="cart-remove" onClick={() => remove(i.id)} aria-label={`${tr("Remove")} ${productText(i)}`} title={tr("Remove")}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg></button>
      </article>)}
      <Link className="text-link cart-continue" to="/shop">← {tr("Continue shopping")}</Link>
    </section>
    <aside className="cart-summary" aria-label={tr("Order summary")}><h2>{tr("Order summary")}</h2>
      <p><span>{tr("Subtotal")}</span><span>{tr(rs(Math.round(shownSubtotal)))}</span></p>
      <p><span>{tr("Delivery")}</span><span>{fee ? tr(rs(fee)) : <b className="free">{tr("Free")}</b>}</span></p>
      <p className="cart-summary-total"><span>{tr("Total")}</span><b>{tr(rs(Math.round(shownTotal)))}</b></p>
      <Link className="btn" to="/checkout">{tr("Checkout")}<Icon name="arrow" size={18} /></Link>
      <small><Icon name="check" size={14} />{tr("Cash on Delivery or UPI payment")}</small>
      <small><Icon name="pin" size={14} />{tr("Your local Gondal shop")}</small>
    </aside>
  </div>
  <div className="fx-buybar"><div className="fx-buybar-total"><small>{tr('Total')}</small><b>{tr(rs(Math.round(shownTotal)))}</b></div><Link className="btn fx-place" to="/checkout">{tr('Checkout')}<Icon name="arrow" size={18} /></Link></div>
  </>;
}
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const itemCount = count => tr(count === 1 ? '1 item' : '{count} items').replace('{count}', count);
const FREE_DELIVERY_FROM = 500;
const deliveryFee = total => total >= FREE_DELIVERY_FROM ? 0 : 40;
export function Checkout() {
  const { language } = useLanguage();
  const location = useLocation();
  const [invoiceWhatsApp, setInvoiceWhatsApp] = useState(false);
  const {
      user
    } = useAuth(),
    {
      items: cartItems,
      total: cartTotal,
      clear,
      ready: cartReady,
      flush
    } = useCart(),
    nav = useNavigate();
  const purchase = location.state?.buyNow;
  const invalidPurchase = Boolean(purchase && (purchase.accountId !== user.id || !purchase.item || typeof purchase.item.id !== 'string' || !Number.isInteger(purchase.item.qty) || purchase.item.qty < 1 || purchase.item.qty > 10000 || !Number.isFinite(purchase.item.price) || purchase.item.price < 0));
  const directPurchase = purchase && !invalidPurchase ? purchase.item : null;
  const items = directPurchase ? [directPurchase] : cartItems;
  const total = directPurchase ? directPurchase.price * directPurchase.qty : cartTotal;
  const [delivery, setDelivery] = useState(null);
  const shipping = delivery ? { name: delivery.name, phone: delivery.phone, address: delivery.address } : { name: '', phone: '', address: '' };
  const [method, setMethod] = useState('cod'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [options, setOptions] = useState(null);
  useEffect(() => {
    api.get('/payments/options').then(r => setOptions(r.data)).catch(() => setOptions({
      upi: false,
      unavailable: true
    }));
  }, []);
  // On phones the summary can be off-screen when the action bar is tapped, so bring any error into view.
  const errorBox = useRef(null);
  useEffect(() => {
    if (error) errorBox.current?.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [error]);
  const fee = deliveryFee(total);
  const place = async e => {
    // The address editor is a portal inside this form, and React bubbles its submit event here.
    // Only this form's own submit may place an order.
    if (e.target !== e.currentTarget) return;
    e.preventDefault();
    setError('');
    setBusy(true);
    let created;
    try {
      if (!directPurchase) await flush();
      if (!delivery) throw Error('Choose a delivery address before placing your order.');
      const {
        data
      } = await api.post('/orders', {
        accountId: user.id,
        items: items.map(i => ({
          productId: i.id,
          qty: i.qty
        })),
        shipping,
        addressId: delivery._id,
        addressBookVersion: delivery.version,
        paymentMethod: method,
        invoiceWhatsApp,
        invoiceLanguage: language
      });
      created = data.order;
      if (!directPurchase) clear();
      nav('/orders', {
        state: {
          placed: created._id,
          qrOrder: method === 'upi' ? created._id : null
        }
      });
    } catch (e) {
      if (created) {
        if (!directPurchase) clear();
        nav('/orders', {
          state: {
            paymentMessage: paymentError(e),
            placed: created._id
          }
        });
      } else {
        setError(paymentError(e));
        setBusy(false);
      }
    }
  };
  if (invalidPurchase) return <p className="center" role="alert">{tr('Choose this product again to continue with your current account.')} <Link to="/shop">{tr('Browse products')}</Link></p>;
  if (!directPurchase && !cartReady) return <p className="center">{tr("Loading your account cart\u2026")}</p>;
  if (!items.length) return <p className="center">{tr("Your cart is empty. ")}<Link to="/shop">{tr("Browse products")}</Link></p>;
  const count = items.reduce((sum, item) => sum + item.qty, 0);
  const upiReady = Boolean(options?.upi);
  const action = tr(busy ? 'Please wait…' : method === 'upi' ? 'Place order & show QR' : 'Place order');
  const goToAddress = () => document.getElementById('checkout-address')?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  return <form className="fx-checkout" onSubmit={place}>
    <PurchaseSteps current={delivery ? 2 : 1} />
    <header className="fx-page-title"><span className="eyebrow">{tr('ALMOST THERE')}</span><h1>{tr('Checkout')}</h1><p>{itemCount(count)} · {tr(rs(total + fee))}</p></header>
    <div className="fx-checkout-grid">
      <div className="fx-checkout-main">
        <section className="fx-checkout-step" id="checkout-address" data-step="1"><AddressBook checkout onSelect={setDelivery} /></section>
        <section className="fx-checkout-step" data-step="2" aria-labelledby="checkout-payment-title">
          <span className="eyebrow">{tr('HOW YOU PAY')}</span><h2 id="checkout-payment-title">{tr('Choose payment')}</h2>
          <div className="payment-choices">
            <label className={'fx-pay-option' + (method === 'cod' ? ' selected' : '')}>
              <input type="radio" name="payment" value="cod" checked={method === 'cod'} onChange={() => { setMethod('cod'); haptic(8); }} />
              <span className="fx-pay-icon" aria-hidden="true"><Icon name="cash" size={26} /></span>
              <span className="fx-pay-text"><b>{tr('Cash on Delivery')}</b><small>{tr('Pay when your order arrives')}</small><em>{tr('No advance payment needed.')}</em></span>
            </label>
            <label className={'fx-pay-option' + (method === 'upi' ? ' selected' : '') + (upiReady ? '' : ' is-disabled')}>
              <input type="radio" name="payment" value="upi" checked={method === 'upi'} disabled={!upiReady} onChange={() => { setMethod('upi'); haptic(8); }} />
              <span className="fx-pay-icon" aria-hidden="true"><Icon name="qr" size={26} /></span>
              <span className="fx-pay-text"><b>{tr('UPI QR payment')}</b><small>{tr('Scan and pay with your UPI app')}</small><em>{tr('Works with any UPI app: Google Pay, PhonePe, Paytm, BHIM.')}</em></span>
            </label>
          </div>
          {!options ? <p className="muted">{tr('Checking payment options…')}</p> : !options.upi ? <p className="muted">{tr(options.unavailable ? 'Payment options could not be checked. Please try again later.' : 'The shop’s receiving UPI account is not configured. Contact the shop or use Cash on Delivery.')}</p> : null}
          <p className="fx-next"><Icon name="spark" size={17} /><span>{tr(method === 'upi' ? 'Next, you will see a QR code and a Pay with UPI app button. The shop confirms your order after checking the payment.' : 'We will prepare your order. Pay in cash when it arrives.')}</span></p>
        </section>
        <section className="fx-checkout-step" data-step="3"><InvoicePreferences user={user} phone={shipping.phone} whatsapp={invoiceWhatsApp} setWhatsapp={setInvoiceWhatsApp} /></section>
      </div>
      <aside className="fx-summary" aria-label={tr('Order summary')}>
        <h2>{tr('Order summary')}</h2>
        <ul className="fx-summary-items">{items.map(item => <li key={item.id}><span className="fx-thumb" aria-hidden="true">{item.image ? <img src={item.image} alt="" loading="lazy" /> : <Icon name="leaf" size={18} />}</span><span className="fx-summary-name">{productText(item)}<small>× {tr(item.qty)}</small></span><b>{tr(rs(item.price * item.qty))}</b></li>)}</ul>
        {directPurchase && <p className="muted">{tr('Your saved cart stays unchanged.')}</p>}
        <dl className="fx-summary-lines"><div><dt>{tr('Subtotal')}</dt><dd>{tr(rs(total))}</dd></div><div><dt>{tr('Delivery')}</dt><dd>{fee ? tr(rs(fee)) : <b className="free">{tr('Free')}</b>}</dd></div><div className="fx-summary-total"><dt>{tr('Total')}</dt><dd>{tr(rs(total + fee))}</dd></div></dl>
        {error && <p className="err" role="alert" ref={errorBox}>{tr(error)}</p>}
        {!delivery && <p className="fx-hint"><Icon name="pin" size={16} /><span>{tr('Choose or add a delivery address to continue.')}</span><button type="button" className="link" onClick={goToAddress}>{tr('Go to address')}</button></p>}
        <button type="submit" className="fx-place" disabled={busy || !delivery}>{action}<Icon name="arrow" size={18} /></button>
        <ul className="fx-assure"><li><Icon name="check" size={15} />{tr('You can cancel before it ships.')}</li><li><Icon name="pin" size={15} />{tr('Your local Gondal shop')}</li></ul>
      </aside>
    </div>
    <div className="fx-buybar"><div className="fx-buybar-total"><small>{tr('Total')}</small><b>{tr(rs(total + fee))}</b></div>{delivery ? <button type="submit" className="fx-place" disabled={busy}>{action}<Icon name="arrow" size={18} /></button> : <button type="button" className="fx-place is-guide" onClick={goToAddress}><Icon name="pin" size={18} />{tr('Add delivery address')}</button>}</div>
  </form>;
}
export function MyOrders() {
  const loc = useLocation();
  const [qrOrder, setQrOrder] = useState(loc.state?.qrOrder || null);
  const [orders, setOrders] = useState(null),
    [error, setError] = useState(''),
    [message, setMessage] = useState(loc.state?.paymentMessage || ''),
    [busy, setBusy] = useState('');
  const load = async () => {
    try {
      setOrders((await api.get('/orders/my')).data);
    } catch (e) {
      setError(errMsg(e));
    }
  };
  useEffect(() => {
    load();
  }, []);
  const cancel = async order => {
    if (!confirm(tr((order.orderStatus === 'cancelled' ? 'Complete cancellation and stock restoration?' : 'Cancel this order?') + (order.paymentStatus === 'paid' ? ' Your payment will need a refund review by the shop.' : '')))) return;
    setBusy(order._id);
    setError('');
    setMessage('');
    try {
      await api.put(`/orders/${order._id}/cancel`);
      if (qrOrder === order._id) setQrOrder(null);
      setMessage('Order cancelled.');
      await load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const placedUpi = Boolean(loc.state?.qrOrder);
  return <div className="box wide fx-orders">
    <div className="orders-heading"><div><span className="eyebrow">{tr('YOUR PURCHASES')}</span><h1>{tr('My orders')}</h1></div><button className="secondary" disabled={Boolean(busy)} onClick={() => { setError(''); load(); }}><Icon name="refresh" size={16} />{tr('Refresh orders')}</button></div>
    <PendingPaymentsBanner key={orders ? orders.length + ':' + orders.filter(o => o.paymentStatus === 'paid').length : 'loading'} />
    <MyEnquiries onOrdered={(order, method, paid, problem) => { setError(''); setMessage(orderedMessage(method, paid, problem)); if (method === 'upi') setQrOrder(order._id); load(); }} />
    {loc.state?.placed && !loc.state?.paymentMessage && <section className="fx-success" role="status"><span className="fx-success-icon" aria-hidden="true"><Icon name="check" size={26} /></span><div><h2>{tr('Thank you! Your order was placed.')}</h2><p>{tr(placedUpi ? 'Complete your UPI payment below. The shop confirms your order after checking the payment.' : 'We will prepare your order. Pay in cash when it arrives.')}</p></div></section>}
    {qrOrder && <PaymentQR orderId={qrOrder} onClose={() => setQrOrder(null)} onSubmitted={load} />}
    {message && <p className="payment-note" role="status">{tr(message)}</p>}
    {error && <p className="err" role="alert">{tr(error)}</p>}
    {!orders ? <p className="center">{tr(error ? 'Could not load orders. Use Refresh orders to retry.' : 'Loading…')}</p>
      : !orders.length ? <div className="empty-state"><Icon name="receipt" size={34} /><h3>{tr('No orders yet.')}</h3><p>{tr('Your purchases will appear here after you place an order.')}</p><Link className="btn" to="/shop">{tr('Browse the shop')}<Icon name="arrow" size={18} /></Link></div>
      : <div className="fx-order-list">{orders.map(o => <OrderCard key={o._id} order={o} busy={busy} fresh={loc.state?.placed === o._id} onPay={setQrOrder} onCancel={cancel} />)}</div>}
  </div>;
}
function OrderCard({ order: o, busy, fresh, onPay, onCancel }) {
  const { language } = useLanguage();
  const [payLabel, payTone] = paymentState(o);
  const canPay = o.paymentMethod === 'upi' && ['pending', 'failed'].includes(o.paymentStatus) && ['placed', 'confirmed'].includes(o.orderStatus);
  const canCancel = ['placed', 'confirmed'].includes(o.orderStatus) || o.orderStatus === 'cancelled' && o.cancelledAt && o.stockRestored === false;
  return <article className={'order fx-order' + (fresh ? ' is-fresh' : '') + (o.orderStatus === 'cancelled' ? ' is-cancelled' : '')}>
    <header className="fx-order-head">
      <div><span className="fx-order-id">#{o._id.slice(-8).toUpperCase()}</span><time dateTime={o.createdAt}>{new Date(o.createdAt).toLocaleDateString(language === 'gu' ? 'gu-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</time></div>
      <b className="fx-order-total">{tr(rs(o.totalAmount))}</b>
    </header>
    <div className="fx-order-pills">
      <span className={'tag ' + o.orderStatus}>{tr(ORDER_STATUS_LABELS[o.orderStatus] || o.orderStatus)}</span>
      <span className="fx-pill"><Icon name={o.paymentMethod === 'upi' ? 'qr' : 'cash'} size={14} />{tr(o.paymentMethod === 'upi' ? 'UPI' : o.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online')}</span>
      {payLabel && <span className={'fx-pill is-' + payTone}>{tr(payLabel)}</span>}
    </div>
    <OrderTracker status={o.orderStatus} />
    <ul className="fx-order-items">{o.items.map((i, k) => <li key={k}><span>{productText(i)}</span><small>× {tr(i.qty)}</small></li>)}</ul>
    {refundText(o) && <p className="payment-note">{tr(refundText(o))}</p>}
    {o.paymentReference && <p className="muted">{tr('UPI reference: ')}{o.paymentReference}{tr(o.paymentStatus === 'pending' ? ' · Awaiting shop verification' : '')}</p>}
    {o.cancelledBy && <p className="muted">{tr('Cancelled by ')}{tr(o.cancelledBy === 'admin' ? 'the shop' : 'you')}.</p>}
    {(canPay || canCancel) && <div className="order-actions fx-order-actions">
      {canPay && <button type="button" className={o.paymentReference ? 'secondary' : 'fx-pay-now'} disabled={Boolean(busy)} onClick={() => onPay(o._id)}><Icon name="qr" size={18} />{o.paymentReference ? tr('Show payment QR') : <>{tr('Pay now')} · {tr(rs(o.totalAmount))}</>}</button>}
      {canCancel && <button type="button" className="cancel-button" disabled={Boolean(busy)} onClick={() => onCancel(o)}>{tr(busy === o._id ? 'Please wait…' : o.orderStatus === 'cancelled' ? 'Complete cancellation' : 'Cancel order')}</button>}
    </div>}
    <div className="fx-order-invoice"><span className="fx-order-invoice-label"><Icon name="receipt" size={15} />{tr('Invoice')}</span><InvoiceButton orderId={o._id} compact /></div>
  </article>;
}
export function Account() { const { user } = useAuth(); return <AccountProfile key={user.id} />; }
