// "Pending payments": everything the signed-in customer still has to pay, in one place.
//   • approved enquiries (the shop has set the price)  → Pay now (UPI QR or cash on delivery)
//   • UPI orders not paid yet                           → Pay with UPI (QR)
//   • UPI payments sent and being checked by the shop  → shown as "being verified"
//   • cash-on-delivery orders not delivered yet         → pay when it arrives
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from './api';
import { productText, tr } from './language.jsx';
import Icon from './icons';
import { PaymentQR } from './payment.jsx';
import { PayEnquiry, orderedMessage } from './enquiry.jsx';
import { payOnline } from './razorpay.js';
import './pending-payments.css';

const rupees = value => '₹' + Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const shortId = id => '#' + String(id).slice(-8).toUpperCase();
const open = order => ['placed', 'confirmed', 'shipped'].includes(order.orderStatus);
// Same rule as My orders: customers can cancel until the order ships.
const canCancel = order => ['placed', 'confirmed'].includes(order.orderStatus);

/** Splits orders and enquiries into the groups shown on the page. Also used for the badge on My orders. */
export function pendingPayments(orders = [], enquiries = []) {
  const unpaid = orders.filter(o => open(o) && o.paymentStatus !== 'paid' && o.paymentStatus !== 'refunded');
  const groups = {
    quotes: enquiries.filter(e => e.status === 'approved' && e.total > 0),
    upiToPay: unpaid.filter(o => (o.paymentMethod === 'upi' && !o.paymentReference) || o.paymentMethod === 'online'),
    upiChecking: unpaid.filter(o => o.paymentMethod === 'upi' && o.paymentReference),
    cod: unpaid.filter(o => o.paymentMethod === 'cod'),
  };
  const total = groups.quotes.reduce((s, e) => s + e.total, 0) + [...groups.upiToPay, ...groups.upiChecking, ...groups.cod].reduce((s, o) => s + (o.totalAmount || 0), 0);
  const count = groups.quotes.length + groups.upiToPay.length + groups.upiChecking.length + groups.cod.length;
  return { ...groups, total, count, actionNeeded: groups.quotes.length + groups.upiToPay.length };
}
export async function loadPending() {
  const [orders, enquiries] = await Promise.all([api.get('/orders/my'), api.get('/enquiries/mine')]);
  return pendingPayments(orders.data, enquiries.data);
}

/** Small banner for My orders and the account page: "You have ₹X to pay". */
export function PendingPaymentsBanner() {
  const [data, setData] = useState(null);
  useEffect(() => { loadPending().then(setData).catch(() => setData(null)); }, []);
  if (!data?.count) return null;
  return <Link to="/payments" className={'pending-banner' + (data.actionNeeded ? ' needs-action' : '')}>
    <Icon name="cash" size={22} />
    <span><b>{tr(data.actionNeeded ? 'You have payments to make' : 'Payments in progress')}</b><small>{data.count} · {tr('Total')} {rupees(data.total)}</small></span>
    <Icon name="arrow" size={18} />
  </Link>;
}

const Items = ({ items }) => <ul className="pending-items">{items.map((item, k) => <li key={k}>{productText(item)} × {item.qty}</li>)}</ul>;

export default function PendingPaymentsPage() {
  const [data, setData] = useState(null), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [qrOrder, setQrOrder] = useState(null), [paying, setPaying] = useState(''), [cancelling, setCancelling] = useState('');
  const load = () => loadPending().then(setData).catch(e => setError(errMsg(e)));
  useEffect(() => { load(); }, []);
  if (error) return <div className="box wide"><p className="err" role="alert">{tr(error)}</p></div>;
  if (!data) return <div className="box wide" aria-busy="true"><div className="skeleton cart-skeleton" /></div>;
  const ordered = (order, method, paid, problem) => { setPaying(''); setMessage(orderedMessage(method, paid, problem)); if (method === 'upi') setQrOrder(order._id); load(); };
  const payOrderOnline = async order => {
    setError(''); setMessage(''); setPaying(order._id);
    try { const result = await payOnline(order._id); setMessage(result.paid ? 'Payment received. Thank you! Your order is confirmed.' : 'Payment not finished. You can try again any time.'); }
    catch (e) { setMessage(errMsg(e)); }
    finally { setPaying(''); load(); }
  };
  const cancelOrder = async order => {
    if (!confirm(tr('Cancel this order?'))) return;
    setError(''); setMessage(''); setCancelling(order._id);
    try {
      await api.put(`/orders/${order._id}/cancel`);
      if (qrOrder === order._id) setQrOrder(null);
      setMessage('Order cancelled.');
    } catch (e) { setMessage(errMsg(e)); }
    finally { setCancelling(''); load(); }
  };
  const CancelButton = ({ order }) => canCancel(order) && <button type="button" className="cancel-button" disabled={Boolean(cancelling) || paying === order._id} onClick={() => cancelOrder(order)}>{tr(cancelling === order._id ? 'Please wait…' : 'Cancel order')}</button>;
  return <div className="box wide pending-page">
    <div className="orders-heading"><div><span className="eyebrow">{tr('YOUR ACCOUNT')}</span><h1>{tr('Pending payments')}</h1></div>
      <button className="secondary" onClick={() => { setError(''); load(); }}><Icon name="refresh" size={16} />{tr('Refresh')}</button></div>
    {message && <p className="ok" role="status">{tr(message)}</p>}
    {qrOrder && <PaymentQR orderId={qrOrder} onClose={() => setQrOrder(null)} onSubmitted={load} />}
    {!data.count ? <div className="empty-state"><Icon name="check" size={36} /><h2>{tr('Nothing to pay')}</h2><p>{tr('You have no pending payments. Thank you!')}</p><Link className="btn" to="/shop">{tr('Browse products')}<Icon name="arrow" size={18} /></Link></div> : <>
      <div className="pending-summary"><span>{tr('Total pending')}</span><b>{rupees(data.total)}</b><small>{data.count} {tr(data.count === 1 ? 'item' : 'items')}</small></div>

      {data.quotes.length > 0 && <section className="pending-group"><h2><Icon name="receipt" size={18} />{tr('Price approved – pay now')}</h2>
        {data.quotes.map(e => <article className="pending-card needs-action" key={e._id}>
          <header><b>{e.code}</b><span className="pending-amount">{rupees(e.total)}</span></header>
          <Items items={e.items} />
          {e.note && <p className="muted">{tr('Shop note')}: {e.note}</p>}
          {paying === e._id ? <PayEnquiry enquiry={e} onCancel={() => setPaying('')} onOrdered={ordered} />
            : <button type="button" className="btn" onClick={() => setPaying(e._id)}><Icon name="cash" size={18} />{tr('Pay now')} · {rupees(e.total)}</button>}
        </article>)}
      </section>}

      {data.upiToPay.length > 0 && <section className="pending-group"><h2><Icon name="qr" size={18} />{tr('Waiting for your payment')}</h2>
        {data.upiToPay.map(o => <article className="pending-card needs-action" key={o._id}>
          <header><b>{tr('Order')} {shortId(o._id)}</b><span className="pending-amount">{rupees(o.totalAmount)}</span></header>
          <Items items={o.items} />
          <div className="pending-actions">
            {o.paymentMethod === 'online'
              ? <button type="button" className="btn" disabled={paying === o._id || cancelling === o._id} onClick={() => payOrderOnline(o)}><Icon name="cash" size={18} />{tr(paying === o._id ? 'Opening payment…' : 'Pay online')}</button>
              : <button type="button" className="btn" disabled={cancelling === o._id} onClick={() => setQrOrder(o._id)}><Icon name="qr" size={18} />{tr('Pay with UPI')}</button>}
            <CancelButton order={o} />
          </div>
        </article>)}
      </section>}

      {data.upiChecking.length > 0 && <section className="pending-group"><h2><Icon name="refresh" size={18} />{tr('Payment sent – the shop is checking it')}</h2>
        {data.upiChecking.map(o => <article className="pending-card" key={o._id}>
          <header><b>{tr('Order')} {shortId(o._id)}</b><span className="pending-amount">{rupees(o.totalAmount)}</span></header>
          <Items items={o.items} />
          <p className="muted">{tr('UTR')}: {o.paymentReference}. {tr('You will be notified when it is confirmed.')}</p>
        </article>)}
      </section>}

      {data.cod.length > 0 && <section className="pending-group"><h2><Icon name="truck" size={18} />{tr('Pay on delivery')}</h2>
        {data.cod.map(o => <article className="pending-card" key={o._id}>
          <header><b>{tr('Order')} {shortId(o._id)}</b><span className="pending-amount">{rupees(o.totalAmount)}</span></header>
          <Items items={o.items} />
          <p className="muted">{tr('Keep this amount ready when your order arrives.')} · {tr(o.orderStatus)}</p>
          {canCancel(o) && <div className="pending-actions"><CancelButton order={o} /></div>}
        </article>)}
      </section>}
    </>}
    <p className="muted pending-foot"><Link to="/orders">{tr('See all my orders')} →</Link></p>
  </div>;
}
