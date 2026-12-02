import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './context';
import { useNotifications } from './notifications.jsx';
import { tr, useLanguage } from './language.jsx';
import Icon from './icons';
// The account page itself (AccountProfile) lives in account-profile.jsx and loads only when opened.

export function Avatar({ name, large = false }) {
  const initials = (name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  return <span className={'profile-avatar' + (large ? ' profile-avatar-large' : '')} aria-hidden="true">{initials || <Icon name="user" />}</span>;
}
export function ProfileMenu() {
  const { user, logout } = useAuth();
  const { unread } = useNotifications();
  useLanguage();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const root = useRef(null), trigger = useRef(null);
  const id = useId(), location = useLocation(), navigate = useNavigate();
  useEffect(() => { setOpen(false); setError(''); }, [location.pathname, location.hash, user?.id]);
  useEffect(() => {
    if (!open) return;
    const outside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const escape = event => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  if (!user) return null;
  const leave = async () => {
    setBusy(true); setError('');
    try { await logout(); navigate('/login', { replace: true }); }
    catch { setError('Could not sign out. Please try again.'); }
    finally { setBusy(false); }
  };
  return <div className="profile-menu" ref={root}>
    <button type="button" className={'profile-trigger' + (open ? ' is-open' : '')} ref={trigger} aria-label={`${tr('My profile')}: ${user.name}`} title={tr('My profile')} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}><Avatar name={user.name} /></button>
    {open && <div className="profile-popover" id={id}><div className="profile-popover-heading"><Avatar name={user.name} /><div><strong>{user.name}</strong><small>{user.email}</small>{user.customerCode && <small className="customer-code">{tr('Customer ID')}: <b>{user.customerCode}</b></small>}</div></div>
      <nav className="profile-links" aria-label={tr('Profile shortcuts')} onClick={event => { if (event.target.closest('a')) setOpen(false); }}>
        <Link to="/account"><Icon name="user" size={19} /><span>{tr('My profile')}<small>{tr('Manage your personal details')}</small></span><Icon name="arrow" size={15} /></Link>
        <Link to="/orders"><Icon name="bag" size={19} /><span>{tr('Order')}<small>{tr('Track deliveries and download invoices')}</small></span><Icon name="arrow" size={15} /></Link>
        <Link to="/payments"><Icon name="cash" size={19} /><span>{tr('Pending payments')}<small>{tr('What you still have to pay')}</small></span><Icon name="arrow" size={15} /></Link>
        <Link to="/account#delivery-address"><Icon name="pin" size={19} /><span>{tr('Address')}<small>{tr('Ready for your next delivery')}</small></span><Icon name="arrow" size={15} /></Link>
        <Link to="/notifications"><Icon name="menu" size={19} /><span>{tr('Notifications')}</span>{unread > 0 && <span className="profile-unread">{unread > 99 ? '99+' : unread}</span>}</Link>
        {user.role === 'admin' && <Link to="/admin"><Icon name="shield" size={19} /><span>{tr('Admin')}</span><Icon name="arrow" size={15} /></Link>}
      </nav>
      {error && <p className="err" role="alert">{tr(error)}</p>}
      <button className="profile-signout" type="button" onClick={leave} disabled={busy}>{tr(busy ? 'Please wait…' : 'Sign out')} <Icon name="arrow" size={17} /></button>
    </div>}
  </div>;
}
