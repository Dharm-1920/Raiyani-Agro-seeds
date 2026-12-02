import AdminTable from './admin-table';
import CategoryPicker from './category-picker.jsx';
import ProductFields, { productFormError } from './product-fields.jsx';
import PhotoPicker from './photo-picker.jsx';
import AdminEnquiries from './admin-enquiries.jsx';
import CatalogueImport from './catalogue-import.jsx';
import { tr, productText } from "./language.jsx";
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ListSkeleton } from './skeletons.jsx';
import { clearCache } from './data-cache.js';
// Admin translations live with the admin bundle; customers never download them.
import './admin-translations.js';
const AdminBlog = lazy(() => import('./admin-blog.jsx'));
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import api, { errMsg } from './api';
import { rs } from './pages';
import { useAuth } from './context';
import Icon from './icons';
import { Brand, LanguageSelector } from './language.jsx';
import { SHOP } from './config';
import InvoiceButton from './invoice.jsx';
import PaymentStatus from './payment-status.jsx';
import Accounts, { LEGACY_SECTIONS } from './accounts.jsx';
import CounterCustomers from './counter-customers.jsx';
import { refundText } from './payment.jsx';
import './admin.css';
import './admin-tools.css';
import { NotificationBell, useNotifications } from './notifications.jsx';
const STATUSES = ['placed', 'confirmed', 'shipped', 'delivered', 'cancelled'];
import { shrinkPhoto } from './photo-tools.js';
const empty = {
  name: '',
  category: 'Seeds',
  unit: 'pack',
  stock: '',
  nameGu: '',
  categoryGu: '',
  unitGu: '',
  brand: '',
  packSize: '',
  price: '',
  mrp: '',
  priceVisible: false,
  crops: []
};
// Turns a saved product into form values (older products have no price, pack size, brand or crops).
const formFrom = p => ({ ...Object.fromEntries(Object.keys(empty).map(k => [k, p[k] ?? empty[k]])), price: p.price > 0 ? String(p.price) : '', mrp: p.mrp > 0 ? String(p.mrp) : '', priceVisible: Boolean(p.priceVisible), crops: Array.isArray(p.crops) ? p.crops : [] });
function useData(url, initial) {
  const [data, setData] = useState(initial),
    [loading, setLoading] = useState(true),
    [error, setError] = useState('');
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const id = ++sequence.current;
    setLoading(true);
    setError('');
    try {
      const r = await api.get(url);
      if (id === sequence.current) setData(r.data);
    } catch (e) {
      if (id === sequence.current) setError(errMsg(e));
    } finally {
      if (id === sequence.current) setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    load();
    return () => {
      sequence.current++;
    };
  }, [load]);
  return {
    data,
    setData,
    loading,
    error,
    load
  };
}
// Indian mobile numbers are saved without the country code, but WhatsApp links need it.
const whatsappLink = phone => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits ? 'https://wa.me/' + (digits.length === 10 ? '91' + digits : digits) : '';
};
function Attention({
  a,
  open
}) {
  if (!a) return null;
  const items = [['toVerify', 'UPI payments to check', 'Customer sent a UPI reference. Match it in your bank.', 'qr', () => open('Orders', { needs: 'payment' })], ['toPack', 'Orders to pack', 'Confirmed or cash-on-delivery orders waiting to ship.', 'box', () => open('Orders', { needs: 'pack' })], ['refunds', 'Refunds to send', 'Paid orders that were cancelled.', 'cash', () => open('Orders', { needs: 'refund' })], ['unreadMessages', 'Unread messages', 'New questions from the contact form.', 'mail', () => open('Messages')], ['pendingEnquiries', 'Enquiries to answer', 'Customer carts waiting for approve or reject.', 'receipt', () => open('Enquiries')]];
  const waiting = items.filter(([key]) => a[key] > 0);
  return <section className="admin-today" aria-label={tr("Today")}><div className="admin-today-summary"><span className="eyebrow">{tr("TODAY")}</span><b>{a.todayOrders}</b><span>{tr(a.todayOrders === 1 ? 'order' : 'orders')} · {rs(a.todaySales)}</span></div><div className="admin-attention">{waiting.length ? waiting.map(([key, title, hint, icon, go]) => <button type="button" key={key} onClick={go}><Icon name={icon} size={20} /><span><b>{a[key]}</b> {tr(title)}<small>{tr(hint)}</small></span><Icon name="arrow" size={16} /></button>) : <p className="admin-all-clear"><Icon name="check" size={20} />{tr("All caught up. Nothing is waiting for you.")}</p>}</div></section>;
}
function State({
  resource,
  children
}) {
  if (resource.loading) return <div role="status" aria-label={tr("Loading your shop data\u2026")}><ListSkeleton rows={5} /></div>;
  if (resource.error) return <div className="admin-empty" role="alert"><p>{tr(resource.error)}</p><button onClick={resource.load}>{tr("Try again")}</button></div>;
  return children;
}
function Empty({
  children
}) {
  return <p className="admin-empty">{tr(children)}</p>;
}
export function AdminLogin() {
  const {
      user,
      ready,
      adminLogin
    } = useAuth(),
    nav = useNavigate();
  const [form, setForm] = useState({
      email: '',
      password: ''
    }),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [showPassword, setShowPassword] = useState(false);
  if (ready && user?.role === 'admin') return <Navigate to="/admin" replace />;
  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await adminLogin(form);
      nav('/admin', {
        replace: true
      });
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return <div className="admin-login"><aside><Link to="/" className="admin-logo"><Brand large /></Link><span className="eyebrow">{tr("THE PEOPLE BEHIND THE HARVEST")}</span><h1>{tr("Your shop.")}<br />{tr("All in one place.")}</h1><p>{tr("Manage your stock, follow every order and stay close to your customers.")}</p><div className="admin-login-perks"><span><Icon name="bag" />{tr(" Products & inventory")}</span><span><Icon name="truck" />{tr(" Orders & delivery")}</span><span><Icon name="user" />{tr(" Customers & messages")}</span></div></aside><div className="admin-login-form"><form onSubmit={submit}><div className="admin-mobile-brand"><Brand /></div><LanguageSelector /><span className="admin-lock"><Icon name="shield" size={30} /></span><span className="eyebrow">{tr("STORE MANAGEMENT")}</span><h2>{tr("Admin sign in")}</h2><p>{tr("Use your administrator account to continue.")}</p>{tr(user && user.role !== 'admin' && <p className="admin-notice">{tr("Your current account is a customer account. Sign in with an administrator account below.")}</p>)}<label>{tr("Email address")}<input type="email" autoComplete="username" required value={form.email} onChange={e => setForm({
            ...form,
            email: e.target.value
          })} /></label><label>{tr("Password")}<span className="admin-password-field"><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={e => setForm({
            ...form,
            password: e.target.value
          })} /><button type="button" className="admin-password-toggle" aria-label={tr(showPassword ? 'Hide password' : 'Show password')} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}><Icon name={showPassword ? 'eyeOff' : 'eye'} size={19} /></button></span></label><p><Link to="/forgot-password">{tr('Forgot password?')}</Link></p>{tr(error && <p className="err" role="alert">{tr(error)}</p>)}<button disabled={busy}>{tr(busy ? 'Signing in…' : 'Open admin panel')}<Icon name="arrow" size={18} /></button><Link className="back-to-shop" to="/">{tr("\u2190 Back to the shop")}</Link></form></div></div>;
}
function Dashboard({
  open
}) {
  const resource = useData('/admin/stats', null),
    s = resource.data;
  return <State resource={resource}>{tr(s && <><PaymentStatus/><Attention a={s.attention} open={open} /><div className="admin-kpis">{tr([['Revenue', rs(s.revenue), 'Delivered COD & paid orders', 'sun'], ['Orders', s.orders, 'All customer orders', 'bag'], ['Customers', s.users, 'Registered shoppers', 'user'], ['Products', s.products, 'Active products in your shop', 'leaf']].map(([title, value, description, icon]) => <div key={title}><span><small>{tr(title)}</small><Icon name={icon} /></span><b>{tr(value)}</b><p>{tr(description)}</p></div>))}</div><div className="admin-quick"><div><h3>{tr("Make room for your next harvest.")}</h3><p>{tr("Keep your catalogue and stock up to date.")}</p></div><button onClick={() => open('Products')}>{tr("Manage products ")}<Icon name="arrow" size={18} /></button></div><div className="admin-panels"><section><h3>{tr("Order overview")}</h3>{tr(s.byStatus.length ? STATUSES.map(status => {
            const count = s.byStatus.find(x => x._id === status)?.n || 0;
            return <div className="status-meter" key={status}><span>{tr(status)}<b>{tr(count)}</b></span><div><i style={{
                  width: `${s.orders ? count / s.orders * 100 : 0}%`
                }} /></div></div>;
          }) : <Empty>{tr("No orders yet.")}</Empty>)}</section><section><h3>{tr("Popular products")}</h3>{tr(s.top.length ? s.top.map((x, i) => <div className="admin-list" key={x._id}><span className="rank">{tr(i + 1)}</span><span>{tr(x._id)}</span><b>{tr(x.qty)}{tr(" sold")}</b></div>) : <Empty>{tr("Sales will appear here.")}</Empty>)}</section><section><h3>{tr("Stock needs attention ")}<span className="mini-badge">{tr(s.lowStock.length)}</span></h3>{tr(s.lowStock.length ? s.lowStock.map(x => <div className="admin-list" key={x._id}><span>{productText(x)}</span><b className="low-stock">{tr(x.stock)}{tr(" left")}</b></div>) : <Empty>{tr("No products with stock of 5 or less.")}</Empty>)}<button className="link" onClick={() => open('Products')}>{tr("Update inventory \u2192")}</button></section></div></>)}</State>;
}
function Products() {
  const resource = useData('/products?all=1&limit=100', {
    items: []
  });
  const [form, setForm] = useState(empty),
    [editId, setEditId] = useState(null),
    [files, setFiles] = useState([]),
    // When editing: the product's current photos that stay (the admin can remove single ones).
    [keptImages, setKeptImages] = useState([]),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(''),
    [show, setShow] = useState('all'),
    [stockBusy, setStockBusy] = useState('');
  const formRef = useRef(null);
  // Changes stock by a relative amount on the server, so orders placed meanwhile are never overwritten.
  const adjust = async (p, delta) => {
    if (!delta) return;
    setError('');
    setNotice('');
    setStockBusy(p._id);
    try {
      const { data } = await api.patch(`/products/${p._id}/stock`, { delta });
      resource.setData(current => ({ ...current, items: current.items.map(x => x._id === p._id ? { ...x, stock: data.stock } : x) }));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setStockBusy('');
    }
  };
  const addStock = p => {
    const answer = prompt(tr('How many units to add? Use a minus sign to remove, e.g. -3.'), '');
    if (answer === null) return;
    const delta = Number(answer.trim());
    if (!Number.isInteger(delta) || !delta) return setError('Enter a whole number, for example 10 or -3.');
    adjust(p, delta);
  };
  const reset = () => {
    setForm(empty);
    setEditId(null);
    setFiles([]);
    setKeptImages([]);
    formRef.current?.reset();
  };
  const save = async e => {
    e.preventDefault();
    setError('');
    setNotice('');
    const problem = productFormError(form);
    if (problem) return setError(problem);
    setBusy(true);
    const fd = new FormData();
    Object.entries(form).forEach(([key, value]) => fd.append(key, key === 'crops' ? JSON.stringify(value || []) : value));
    // New photos are added to the photos that were kept, instead of replacing them all.
    if (editId) fd.append('keepImages', JSON.stringify(keptImages));
    try {
      for (const file of files) fd.append('images', await shrinkPhoto(file));
      editId ? await api.put('/products/' + editId, fd) : await api.post('/products', fd);
      setNotice(editId ? 'Product updated.' : 'Product added to your shop.');
      clearCache('/products');
      reset();
      await resource.load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const edit = p => {
    setEditId(p._id);
    setForm(formFrom(p));
    setFiles([]);
    setKeptImages((p.images || []).filter(Boolean));
    formRef.current?.reset();
    formRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    });
  };
  const toggle = async p => {
    setError('');
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('isActive', !p.isActive);
      await api.put('/products/' + p._id, fd);
      setNotice(p.isActive ? 'Product hidden from the shop.' : 'Product is now visible in the shop.');
      await resource.load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async p => {
    if (!confirm(tr('Remove product confirmation').replace('{name}',productText(p)))) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await api.delete('/products/' + p._id);
      if (editId === p._id) reset();
      setNotice('Product removed from your catalogue and shop.');
      await resource.load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const categoryOptions = [...new Set(['Seeds', 'Fertilizers', 'Micronutrient Fertilizers', 'Pesticides', 'Fungicides', 'Herbicides', 'Seed Protectant', 'Organic', 'Tools', ...(resource.data.categories || []), ...resource.data.items.map(p => p.category)].filter(Boolean))];
  const changeCategory = value => setForm(current => ({ ...current, category: value, categoryGu: '' }));
  const categoryField = <CategoryPicker key={editId || 'new'} value={form.category} options={categoryOptions} onChange={changeCategory} disabled={busy} />;
  const views = {
    all: () => true,
    low: p => p.stock > 0 && p.stock <= 5,
    out: p => p.stock <= 0,
    hidden: p => !p.isActive,
    nophoto: p => !p.images?.length
  };
  const items = resource.data.items;
  const list = useMemo(() => items.filter(views[show]).filter(p => `${p.name} ${p.nameGu || ""} ${p.category} ${p.categoryGu || ""} ${p.brand || ""}`.toLowerCase().includes(search.toLowerCase())), [items, show, search]); // eslint-disable-line react-hooks/exhaustive-deps
  const viewChips = useMemo(() => [['all', 'All products'], ['low', 'Low stock'], ['out', 'Out of stock'], ['nophoto', 'No photo'], ['hidden', 'Hidden']].map(([key, label]) => [key, label, items.filter(views[key]).length]), [items]); // eslint-disable-line react-hooks/exhaustive-deps
  const brands = useMemo(() => [...new Set(items.map(p => p.brand).filter(Boolean))].sort(), [items]);
  // Stable action handlers, so the (memoised) table does not redraw on every keystroke in the form above.
  const actions = useRef({});
  actions.current = { adjust, addStock, edit, toggle, remove };
  const act = useCallback((name, p, value) => actions.current[name](p, value), []);
  return <><CatalogueImport onDone={() => resource.load()} /><form ref={formRef} className="admin-panel product-editor" onSubmit={save}><div className="admin-section-title"><h3>{tr(editId ? 'Edit product' : 'Add a product')}</h3><span className="mini-badge">{tr("Inventory")}</span></div><fieldset disabled={busy}><ProductFields form={form} setForm={setForm} categoryField={categoryField} brands={brands} /><PhotoPicker files={files} setFiles={setFiles} disabled={busy} editing={Boolean(editId)} existing={keptImages} setExisting={setKeptImages} /><div className="editor-actions"><button>{tr(busy ? 'Saving…' : editId ? 'Save changes' : 'Add product')}</button>{tr(editId && <button type="button" className="secondary" onClick={reset}>{tr("Cancel edit")}</button>)}</div></fieldset></form>{tr(error && <p className="err" role="alert">{tr(error)}</p>)}{tr(notice && <p className="ok" role="status">{tr(notice)}</p>)}<section className="admin-panel"><div className="admin-section-title"><h3>{tr("Product catalogue ")}<span className="mini-badge">{tr(resource.data.items.length)}</span></h3><input aria-label={tr("Search inventory")} placeholder={tr("Search inventory…")} value={search} onChange={e => setSearch(e.target.value)} /></div><div className="admin-chips" role="group" aria-label={tr("Filter products")}>{viewChips.map(([key, label, n]) => <button type="button" key={key} aria-pressed={show === key} className={key !== 'all' && key !== 'hidden' && n > 0 ? 'needs-work' : ''} onClick={() => setShow(key)}>{tr(label)}<span>{n}</span></button>)}</div><State resource={resource}><CatalogueTable list={list} busy={busy} stockBusy={stockBusy} act={act} show={show} /></State><p className="muted">{tr("Showing up to 100 products. Hide keeps a product in your inventory for later. Remove takes it out of the catalogue and shop while preserving existing orders.")}</p></section></>;
}
// The product list. Memoised: it redraws only when the products, filters or busy state change.
const CatalogueTable = memo(function CatalogueTable({ list, busy, stockBusy, act, show }) {
  if (!list.length) return <Empty>{show === 'all' ? 'No products match your search. Add your first product above.' : 'No products in this list.'}</Empty>;
  return <AdminTable label="Product catalogue" mobileCards numericColumns={[1]} minWidth={620}><thead><tr><th>{tr("Product")}</th><th>{tr("Stock")}</th><th>{tr("Visibility")}</th><th>{tr("Actions")}</th></tr></thead><tbody>{list.map(p => <tr key={p._id}>
    <td><div className="admin-product-cell">{p.images?.[0] ? <img className="admin-product-thumb" src={p.images[0]} alt="" width="48" height="48" loading="lazy" decoding="async" /> : <span className="admin-product-thumb is-empty" title={tr("No photo yet")}><Icon name="leaf" size={18} /></span>}<div><b>{productText(p)}</b><small>{productText(p, "category")}{p.packSize && <> · {p.packSize}</>}{p.brand && <> · {p.brand}</>}{!p.images?.length && <> · <span className="admin-no-photo">{tr("No photo")}</span></>}</small><small className={p.priceVisible && p.price > 0 ? 'admin-price-online' : 'admin-price-hidden'}>{p.price > 0 ? rs(p.price) : tr('No price')} · {tr(p.priceVisible && p.price > 0 ? 'Shown online' : 'Price on request')}</small></div></div></td>
    <td><span className="stock-stepper"><button type="button" aria-label={tr("Remove one from stock")} disabled={busy || stockBusy === p._id || p.stock <= 0} onClick={() => act('adjust', p, -1)}>−</button><b className={p.stock <= 5 ? 'low-stock' : ''} aria-live="polite">{p.stock}</b><button type="button" aria-label={tr("Add one to stock")} disabled={busy || stockBusy === p._id} onClick={() => act('adjust', p, 1)}>+</button></span><button type="button" className="link stock-add" disabled={busy || stockBusy === p._id} onClick={() => act('addStock', p)}>{tr("Add stock…")}</button></td>
    <td><span className={'tag ' + (p.isActive ? 'delivered' : 'cancelled')}>{tr(p.isActive ? 'Live' : 'Hidden')}</span></td>
    <td><button className="link" disabled={busy} onClick={() => act('edit', p)}>{tr("Edit")}</button><button className="link" disabled={busy} onClick={() => act('toggle', p)}>{tr(p.isActive ? 'Hide' : 'Show')}</button><button className="link danger" disabled={busy} onClick={() => act('remove', p)}>{tr("Remove")}</button></td>
  </tr>)}</tbody></AdminTable>;
});
const ORDER_NEEDS = ['payment', 'pack', 'refund'];
function Orders() {
  const notifications = useNotifications();
  const location = useLocation(),
    nav = useNavigate();
  const params = new URLSearchParams(location.search);
  const [filter, setFilter] = useState(ORDER_NEEDS.includes(params.get('needs')) ? 'needs:' + params.get('needs') : STATUSES.includes(params.get('status')) ? params.get('status') : ''),
    [search, setSearch] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState('');
  const resource = useData(filter.startsWith('needs:') ? '/admin/orders?needs=' + filter.slice(6) : '/admin/orders?status=' + encodeURIComponent(filter), []);
  const stats = useData('/admin/stats', null);
  const choose = value => {
    setFilter(value);
    const next = new URLSearchParams({ tab: 'Orders' });
    if (value.startsWith('needs:')) next.set('needs', value.slice(6)); else if (value) next.set('status', value);
    nav('/admin?' + next, { replace: true });
  };
  const a = stats.data?.attention || {},
    count = status => stats.data?.byStatus?.find(x => x._id === status)?.n;
  const chips = [['', 'All orders', stats.data?.orders], ['needs:payment', 'UPI to check', a.toVerify], ['needs:pack', 'To pack', a.toPack], ...STATUSES.map(s => [s, s, count(s)]), ['needs:refund', 'Refunds due', a.refunds]];
  const term = search.trim().toLowerCase();
  const orders = term ? resource.data.filter(o => [o._id.slice(-8), o.shipping?.name, o.shipping?.phone, o.shipping?.address, o.paymentReference, o.user?.email, ...o.items.map(i => i.name)].filter(Boolean).join(' ').toLowerCase().includes(term.replace(/^#/, ''))) : resource.data;
  useEffect(() => {
    if (!resource.loading && !resource.error && resource.data.length) {
      notifications.write('put', '/read-purchases', { orderIds: resource.data.map(order => order._id) }).catch(e => setError(errMsg(e)));
    }
  }, [resource.data, resource.loading, resource.error]);
  const change = async (id, orderStatus) => {
    setError('');
    setBusy(id);
    try {
      await api.put(`/admin/orders/${id}/status`, {
        orderStatus
      });
      await Promise.all([resource.load(), stats.load()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const confirmPayment = async order => {
    const reference = prompt(tr('Verify the credit and full order amount in your bank account first. Enter the bank-verified 12-digit UPI reference:'), order.paymentReference || '');
    if (!reference) return;
    setError('');
    setBusy(order._id);
    try {
      await api.post(`/admin/orders/${order._id}/payment-confirm`, {
        reference
      });
      await Promise.all([resource.load(), stats.load()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const confirmRefund = async order => {
    const reference = prompt(tr('Send the full refund first. Enter its completed bank transaction reference:'));
    if (!reference) return;
    setError('');
    setBusy(order._id);
    try {
      await api.post(`/admin/orders/${order._id}/refund-confirm`, {
        reference
      });
      await Promise.all([resource.load(), stats.load()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const cancel = async order => {
    if (!confirm(tr('Cancel this order and restore its stock?' + (order.paymentStatus === 'paid' ? ' Arrange its refund after checking your bank account.' : '')))) return;
    setError('');
    setBusy(order._id);
    try {
      await api.put(`/admin/orders/${order._id}/cancel`);
      await Promise.all([resource.load(), stats.load()]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  return <><section className="admin-panel"><div className="admin-section-title"><h3>{tr("Customer orders")}</h3><input type="search" aria-label={tr("Search orders")} placeholder={tr("Search name, phone, order no. or product…")} value={search} onChange={e => setSearch(e.target.value)} /></div><div className="admin-chips" role="group" aria-label={tr("Filter orders by status")}>{chips.map(([value, label, n]) => <button type="button" key={value || 'all'} aria-pressed={filter === value} className={STATUSES.includes(value) ? 'is-status' : value.startsWith('needs:') && n > 0 ? 'needs-work' : ''} onClick={() => choose(value)}>{tr(label)}{n > 0 && <span>{n}</span>}</button>)}</div>{tr(error && <p className="err" role="alert">{tr(error)}</p>)}<State resource={resource}>{tr(orders.length ? <AdminTable label="Customer orders" className="admin-orders-table" mobileCards numericColumns={[3]} minWidth={980}><thead><tr><th>{tr("Order")}</th><th>{tr("Customer")}</th><th>{tr("Items")}</th><th>{tr("Total")}</th><th>{tr("Payment")}</th><th>{tr("Status")}</th><th>{tr("Invoice")}</th></tr></thead><tbody>{tr(orders.map(o => <tr key={o._id}><td><b>#{tr(o._id.slice(-8).toUpperCase())}</b><small>{tr(new Date(o.createdAt).toLocaleDateString('en-IN'))}</small></td><td>{o.shipping?.name}<small>{o.shipping?.phone}<br />{o.shipping?.address}</small>{o.shipping?.phone && <span className="admin-contact"><a href={'tel:' + o.shipping.phone.replace(/[^\d+]/g, '')}><Icon name="phone" size={14} />{tr("Call")}</a><a href={whatsappLink(o.shipping.phone)} target="_blank" rel="noreferrer">{tr("WhatsApp")} ↗</a></span>}</td><td>{tr(o.items.map((i, k) => <div key={k}>{i.name} × {tr(i.qty)}</div>))}</td><td>{tr(rs(o.totalAmount))}</td><td><span className={'tag admin-payment-tag is-' + o.paymentStatus}>{tr(o.paymentMethod === 'upi' ? 'UPI QR' : o.paymentMethod === 'cod' ? 'COD' : 'Online')} · {tr(o.paymentStatus)}</span>{tr(refundText(o) && <small>{tr(refundText(o))}</small>)}{tr(o.paymentReference && <small>{tr("Submitted UTR: ")}{o.paymentReference}</small>)}{tr(o.paymentMethod === 'upi' && ['pending', 'failed'].includes(o.paymentStatus) && ['placed', 'confirmed', 'cancelled'].includes(o.orderStatus) && <button className="link" disabled={Boolean(busy)} onClick={() => confirmPayment(o)}>{tr("Confirm bank payment")}</button>)}{tr(o.orderStatus === 'cancelled' && o.paymentStatus === 'paid' && <button className="link" disabled={Boolean(busy)} onClick={() => confirmRefund(o)}>{tr("Record completed refund")}</button>)}{tr(o.transactionId && <><small>{tr("Payment: ")}{o.transactionId}</small></>)}</td><td><select aria-label={'Status for order ' + o._id.slice(-8)} value={o.orderStatus} disabled={busy === o._id || o.orderStatus === 'cancelled' || o.orderStatus === 'delivered'} onChange={e => {
                if (e.target.value !== 'cancelled' || confirm(tr('Cancel this order and return its items to stock?'))) change(o._id, e.target.value);
              }}>{tr(STATUSES.filter(s => s !== 'cancelled' || o.orderStatus === 'cancelled').map(s => <option key={s} value={s}>{tr(s)}</option>))}</select>{tr((['placed', 'confirmed'].includes(o.orderStatus) || o.orderStatus === 'cancelled' && o.cancelledAt && o.stockRestored === false) && <button className="link danger" disabled={Boolean(busy)} onClick={() => cancel(o)}>{tr(o.orderStatus === 'cancelled' ? 'Complete cancellation' : 'Cancel order')}</button>)}{tr(o.cancelledBy && <small>{tr("Cancelled by ")}{tr(o.cancelledBy)}</small>)}</td><td><InvoiceButton orderId={o._id} compact/></td></tr>))}</tbody></AdminTable> : <Empty>{term ? 'No orders match your search.' : filter.startsWith('needs:') ? 'Nothing is waiting here. Well done.' : 'No orders for this status.'}</Empty>)}</State><p className="muted">{tr("Showing the latest 200 matching orders. Cancel before shipment. Delivered and cancelled orders are final. Verify QR payments in your bank account. Paid cancellations need a manual refund; record it only after sending it.")}</p></section></>;
}
function Users() {
  const resource = useData('/admin/users', []),
    {
      user
    } = useAuth();
  const [search, setSearch] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState('');
  const act = async (id, fn) => {
    setBusy(id);
    setError('');
    try {
      await fn();
      await resource.load();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  // A customer ID search ("RAS-1001", "ras1001" or just "1001") finds that one customer exactly.
  const idSearch = /^\s*(?:ras\s*-?\s*)?(\d{3,9})\s*$/i.exec(search);
  const list = idSearch ? resource.data.filter(u => String(u.customerId) === idSearch[1]) : resource.data.filter(u => `${u.name} ${u.email} ${u.phone || ''} ${u.customerId ? 'RAS-' + u.customerId : ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="admin-panel"><div className="admin-section-title"><h3>{tr("Customers & administrators")}</h3><input type="search" aria-label={tr("Search customers")} placeholder={tr("Customer ID (RAS-1001), name, email or phone…")} value={search} onChange={e => setSearch(e.target.value)} /></div>{tr(error && <p className="err" role="alert">{tr(error)}</p>)}<State resource={resource}>{tr(list.length ? <AdminTable label="Customers & administrators" mobileCards minWidth={720}><thead><tr><th>{tr("Customer ID")}</th><th>{tr("Customer")}</th><th>{tr("Phone")}</th><th>{tr("Role")}</th><th>{tr("Actions")}</th></tr></thead><tbody>{tr(list.map(u => <tr key={u._id}><td><b className="enquiry-customer-id">{u.customerId ? 'RAS-' + u.customerId : '—'}</b></td><td><b>{u.name}</b><small>{u.email}</small></td><td>{tr(u.phone || '—')}</td><td><span className={'tag is-' + u.role}>{tr(u.role === 'admin' ? 'Administrator' : 'Customer')}</span></td><td>{tr(u._id === user.id ? <span className="muted">{tr("Your account")}</span> : <div className="admin-row-actions"><button disabled={busy === u._id} className="link" onClick={() => {
                  if (confirm(tr('Change role confirmation').replace('{name}',u.name).replace('{role}',tr(u.role === 'admin' ? 'customer' : 'admin')))) act(u._id, () => api.put(`/admin/users/${u._id}/role`, {
                    role: u.role === 'admin' ? 'user' : 'admin'
                  }));
                }}>{tr("Make ")}{tr(u.role === 'admin' ? 'customer' : 'admin')}</button><button disabled={busy === u._id} className="link danger" onClick={() => {
                  if (confirm(tr('Delete account confirmation').replace('{name}',u.name))) act(u._id, () => api.delete('/admin/users/' + u._id));
                }}>{tr("Delete")}</button></div>)}</td></tr>))}</tbody></AdminTable> : <Empty>{tr(idSearch ? "No customer has this ID." : "No customers match your search.")}</Empty>)}</State></section>;
}
function Messages() {
  const notifications = useNotifications();
  const resource = useData('/admin/messages', []),
    [error, setError] = useState(''),
    [busy, setBusy] = useState('');
  const act = async (id, fn) => {
    setBusy(id);
    setError('');
    try {
      await fn();
      await resource.load();
      await notifications.refresh();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  return <section className="admin-panel"><div className="admin-section-title"><h3>{tr("Customer messages")}</h3><span className="mini-badge">{tr(resource.data.filter(m => !m.isRead).length)}{tr(" unread")}</span></div>{tr(error && <p className="err" role="alert">{tr(error)}</p>)}<State resource={resource}>{tr(resource.data.length ? resource.data.map(m => <article className={'admin-message ' + (m.isRead ? 'read' : '')} key={m._id}><div className="admin-section-title"><div><b>{m.name}</b>{m.email ? <a href={'mailto:' + m.email}>{m.email}</a> : m.phone ? <span className="message-contact"><a href={'tel:' + m.phone}>{m.phone}</a> · <a href={whatsappLink(m.phone)} target="_blank" rel="noreferrer">WhatsApp ↗</a></span> : null}</div><span className="tag">{tr(m.isRead ? 'Read' : 'New')}</span></div><p>{m.message}</p><small>{tr(new Date(m.createdAt).toLocaleString('en-IN'))}</small><div>{tr(!m.isRead && <button disabled={busy === m._id} className="link" onClick={() => act(m._id, () => api.put(`/admin/messages/${m._id}/read`))}>{tr("Mark read")}</button>)}<button disabled={busy === m._id} className="link danger" onClick={() => {
            if (confirm(tr('Delete this message?'))) act(m._id, () => api.delete('/admin/messages/' + m._id));
          }}>{tr("Delete")}</button></div></article>) : <Empty>{tr("Your inbox is clear. Messages from the contact form will appear here.")}</Empty>)}</State></section>;
}
function Enquiries() { return <AdminEnquiries />; }
// Menu in the order the shop works: answer enquiries → handle orders → keep products and customers up to date.
const TABS = {
  Dashboard,
  Enquiries,
  Orders,
  Products,
  Users,
  Messages,
  Accounts,
  'Counter customers': CounterCustomers,
  Blog: () => <Suspense fallback={<ListSkeleton rows={4} />}><AdminBlog /></Suspense>
};
// Shown names (the keys stay the same so old links like ?tab=Users keep working).
const tabLabels = { Users: 'Customers' };
const icons = {
  Dashboard: 'sun',
  Enquiries: 'receipt',
  Products: 'leaf',
  Orders: 'bag',
  Accounts: 'cash',
  'Counter customers': 'user',
  Users: 'user',
  Messages: 'mail',
  Blog: 'spark'
};
const descriptions = {
  Dashboard: 'A clear view of your shop, from stock to sales.',
  Enquiries: 'Customer carts waiting for your price. Approve with a price or reject.',
  Products: 'Your seeds, farm essentials and inventory.',
  Orders: 'Follow each order from payment to delivery.',
  Accounts: 'Sales, purchases, expenses, ledgers and final accounts in one place.',
  'Counter customers': 'Saved customer details and individual customer statements.',
  Users: 'Manage customer accounts and store access.',
  Messages: 'Keep in touch with the people who grow with you.',
  Blog: 'Write farming tips in English and Gujarati. Only published posts are visible to customers.'
};
export default function Admin() {
  const { menuCounts = {} } = useNotifications();
  const location = useLocation();
  const tabParam = new URLSearchParams(location.search).get('tab');
  const requestedTab = LEGACY_SECTIONS[tabParam] ? 'Accounts' : tabParam;
  const [tab, setTab] = useState(TABS[requestedTab] ? requestedTab : 'Dashboard'),
    [refresh, setRefresh] = useState(0),
    [error, setError] = useState('');
  const {
      user,
      logout
    } = useAuth(),
    nav = useNavigate(),
    View = TABS[tab];
  useEffect(() => { if (TABS[requestedTab]) setTab(requestedTab); }, [requestedTab]);
  const openTab = (value, params = {}) => {
    setTab(value);
    nav('/admin?' + new URLSearchParams({ tab: value, ...params }));
  };
  const leave = async () => {
    try {
      await logout();
      nav('/admin/login');
    } catch (e) {
      setError(errMsg(e));
    }
  };
  return <div className="admin-shell"><aside className="admin-sidebar"><Link to="/" className="admin-logo"><Brand /></Link><span className="sidebar-label">{tr("WORKSPACE")}</span><nav aria-label={tr("Admin sections")}>{tr(Object.keys(TABS).map(t => <button key={t} className={tab === t ? 'active' : ''} aria-current={tab === t ? 'page' : undefined} onClick={() => openTab(t)}><Icon name={icons[t]} size={19} /><span>{tr(tabLabels[t] || t)}</span>{menuCounts[t] > 0 && <span className="admin-unread-count" aria-label={`${menuCounts[t]} ${tr("unread")}`}>{menuCounts[t] > 99 ? "99+" : menuCounts[t]}</span>}</button>))}</nav><div className="sidebar-bottom"><Link to="/"><Icon name="arrow" size={18} />{tr(" View storefront")}</Link><button onClick={leave}>{tr("Sign out")}</button></div></aside><div className="admin-workspace"><header className="admin-topbar"><LanguageSelector /><span>{tr("Raiyani Agro Seeds ")}<small>{tr("/ Admin panel")}</small></span><NotificationBell /><span className="admin-profile"><i>{tr(user.name.charAt(0).toUpperCase())}</i><span>{user.name}<small>{tr("Administrator")}</small></span></span></header><div className="admin-content"><div className="admin-title"><div><span className="eyebrow">{tr("YOUR SHOP AT A GLANCE")}</span><h1>{tr(tabLabels[tab] || tab)}</h1><p>{tr(descriptions[tab])}</p></div><button className="secondary" onClick={() => setRefresh(n => n + 1)}>{tr("Refresh data")}</button></div>{tr(error && <p className="err" role="alert">{tr(error)}</p>)}<View key={tab + refresh} open={openTab} /><p className="admin-bottom-note">{tr(SHOP.name)} · {tr(SHOP.city)}</p></div></div></div>;
}
