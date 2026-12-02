import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './context';
import { useNotifications } from './notifications.jsx';
import { tr, productText, useLanguage } from './language.jsx';
import api from './api';
import Icon from './icons';
import { AccountSecurity } from './auth.jsx';
import AddressBook from './address-book.jsx';
import { PendingPaymentsBanner } from './pending-payments.jsx';
import { Avatar } from './profile.jsx';

export function AccountProfile() {
  const { user, updateProfile } = useAuth();
  const { language } = useLanguage();
  const location = useLocation();
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '' });
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [history, setHistory] = useState({ loading: true, items: [], error: false });
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setHistory({ loading: true, items: [], error: false });
    api.get('/orders/my', { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setHistory({ loading: false, items: data.slice(0, 3), error: false });
    }).catch(() => { if (!controller.signal.aborted) setHistory({ loading: false, items: [], error: true }); });
    return () => controller.abort();
  }, [user.id, retry]);
  useEffect(() => {
    if (location.hash === '#delivery-address') {
      document.getElementById('delivery-address')?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  }, [location.hash]);
  const save = async event => {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try { await updateProfile({ ...form, address: user.address || '' }); setMessage('Your account details were saved.'); }
    catch { setError('Could not save your details. Please retry.'); }
    finally { setBusy(false); }
  };
  const editAddress = () => { document.getElementById('delivery-address')?.scrollIntoView({ block: 'start', behavior: 'auto' }); };
  return <div className="account-profile">
    <header className="account-hero"><Avatar name={user.name} large /><div><span className="eyebrow">{tr('YOUR PERSONAL SPACE')}</span><h1>{user.name}</h1><p>{user.email}</p>{user.customerCode && <p className="customer-code">{tr('Customer ID')}: <b>{user.customerCode}</b></p>}</div><Link className="secondary account-shop-link" to="/shop">{tr('Continue shopping')} <Icon name="arrow" size={17} /></Link></header>
    <PendingPaymentsBanner />
    <div className="account-layout"><aside className="account-sidebar"><h2>{tr('My account')}</h2><a href="#account-details"><Icon name="user" size={19} />{tr('Profile details')}</a><Link to="/orders"><Icon name="bag" size={19} />{tr('Order')}</Link><Link to="/payments"><Icon name="cash" size={19} />{tr('Pending payments')}</Link><a href="#delivery-address" onClick={editAddress}><Icon name="pin" size={19} />{tr('Address')}</a><Link to="/notifications"><Icon name="menu" size={19} />{tr('Notifications')}</Link><div className="account-help"><Icon name="leaf" size={24} /><p>{tr('A little care. A better harvest.')}</p><Link to="/contact">{tr('Need help? Contact us')} →</Link></div></aside>
    <div className="account-content"><AddressBook />
    <section className="account-panel account-recent"><div className="account-panel-heading"><div><span className="eyebrow">{tr('YOUR PURCHASES')}</span><h2>{tr('Recent orders')}</h2></div><Link to="/orders">{tr('View all orders')} →</Link></div>
      {history.loading ? <p role="status">{tr('Loading…')}</p> : history.error ? <p className="err" role="alert">{tr('Could not load recent orders.')} <button className="link" onClick={() => setRetry(n => n + 1)}>{tr('Retry')}</button></p> : !history.items.length ? <div className="account-orders-empty"><Icon name="bag" size={28} /><p>{tr('Your first harvest starts here.')}</p><span>{tr('Your purchases will appear here after you place an order.')}</span><Link to="/shop">{tr('Browse products')} →</Link></div> : history.items.map(order => <Link className="account-order-row" to="/orders" key={order._id}><span className="account-order-icon"><Icon name="bag" size={20} /></span><div><strong>#{order._id.slice(-8).toUpperCase()}</strong><small>{order.items.map(item => `${productText(item)} × ${item.qty}`).join(', ')}</small><time dateTime={order.createdAt}>{new Date(order.createdAt).toLocaleDateString(language === 'gu' ? 'gu-IN' : 'en-IN')}</time></div><div className="account-order-total"><strong>{new Intl.NumberFormat(language === 'gu' ? 'gu-IN' : 'en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(order.totalAmount)}</strong><span className={'tag ' + order.orderStatus}>{tr(order.orderStatus)}</span></div><Icon name="arrow" size={16} /></Link>)}
    </section>
    <section className="account-panel" id="account-details"><div className="account-panel-heading"><div><span className="eyebrow">{tr('MADE PERSONAL')}</span><h2>{tr('Profile details')}</h2></div><Icon name="user" /></div><p className="account-form-note">{tr('Manage your name and sign-in phone here. Delivery addresses are saved separately above.')}</p><form onSubmit={save}><fieldset disabled={busy}><label>{tr('Email')}<input type="email" value={user.email} readOnly /></label><div className="account-form-grid"><label>{tr('Name')}<input required maxLength={120} autoComplete="name" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label><label>{tr('Phone')}<input type="tel" maxLength={30} autoComplete="tel" value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></label></div>{error && <p className="err" role="alert">{tr(error)}</p>}{message && <p className="ok" role="status">{tr(message)}</p>}<button type="submit">{tr(busy ? 'Saving…' : 'Save account details')}<Icon name="check" size={18} /></button></fieldset></form></section>
    <AccountSecurity /></div></div>
  </div>;
}
