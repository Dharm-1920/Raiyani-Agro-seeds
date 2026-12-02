import { tr, setLanguage } from "./language.jsx";
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, useCart } from './context';
import { SHOP } from './config';
import { Home, Product } from './pages';
import { Shop } from './shop.jsx';
import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { MobileDock } from './shop-ui.jsx';
import { EnquiryCartPage, useEnquiryCart } from './enquiry.jsx';
import { ScrollReveal, ScrollProgress, BackToTop, CartToast, useSmartHeader, useRipple } from './interactions.jsx';
import Icon from './icons';
import { animatePage } from './motion';
import { NotificationBell, NotificationsPage } from './notifications.jsx';
import { ProfileMenu } from './profile.jsx';
import { Brand, LanguageSelector, useLanguage } from './language.jsx';
import { ShopDetails } from './business-basics.jsx';
import AppUpdateBanner from './app-update.jsx';
import WakeBanner from './wake.jsx';
import { PageSkeleton } from './skeletons.jsx';
import { setPageMeta } from './seo.js';
// Pages most visitors never open are downloaded only when needed (smaller first load on slow 3G).
// Admin, counter billing and bookkeeping are in their own bundle: customers never download admin code.
const named = (load, name) => lazy(() => load().then(module => ({ default: module[name] })));
const loadBusiness = () => import('./business.jsx');
const Welcome = named(loadBusiness, 'Welcome'), About = named(loadBusiness, 'About'), Story = named(loadBusiness, 'Story'), Team = named(loadBusiness, 'Team'), LegacyPost = named(loadBusiness, 'BlogPost');
const loadBlog = () => import('./blog.jsx');
const BlogList = named(loadBlog, 'BlogList'), BlogPostPage = named(loadBlog, 'BlogPostPage');
const Contact = lazy(() => import('./contact.jsx'));
const loadOrders = () => import('./orders-pages.jsx');
const MyOrders = named(loadOrders, 'MyOrders'), Account = named(loadOrders, 'Account');
const PendingPaymentsPage = lazy(() => import('./pending-payments.jsx'));
const loadAuth = () => import('./auth.jsx');
const CustomerAuth = named(loadAuth, 'CustomerAuth'), ForgotPassword = named(loadAuth, 'ForgotPassword'), ResetPassword = named(loadAuth, 'ResetPassword'), VerifyEmail = named(loadAuth, 'VerifyEmail'), PrivacyPolicy = named(loadAuth, 'PrivacyPolicy');
const Admin = lazy(() => import('./admin'));
const AdminLogin = named(() => import('./admin'), 'AdminLogin');

// Only account pages wait for the sign-in check; they show a placeholder meanwhile. The server checks again on every request.
function Guard({ admin, children }) {
  const { user, ready } = useAuth(), loc = useLocation();
  if (!ready) return <PageSkeleton />;
  if (!user) return <Navigate to={admin ? "/admin/login" : "/login"} state={{ from: loc.pathname + loc.search }} replace />;
  if (admin && user.role !== 'admin') return <Navigate to="/admin/login" replace />;
  return children;
}
function SignInPage({ register }) {
  const { user, ready } = useAuth();
  if (!ready) return <PageSkeleton />;
  return user ? <Navigate to="/home" replace /> : <CustomerAuth register={register} />;
}
const PAGE_TITLES = { '/home': 'Home', '/shop': 'Shop', '/about': 'About us', '/our-story': 'Our story', '/our-team': 'Our team', '/blog': 'Blog', '/contact': 'Contact us', '/cart': 'Your cart', '/checkout': 'Checkout', '/orders': 'My orders', '/payments': 'Pending payments', '/account': 'My account', '/notifications': 'Notifications', '/login': 'Sign in', '/register': 'Create account', '/admin': 'Admin', '/admin/login': 'Admin sign in' };
export const shopTitle = (page, language) => {
  const shop = language === 'gu' ? 'રૈયાણી એગ્રો સીડ્સ, ગોંડલ' : 'Raiyani Agro Seeds, Gondal';
  return page ? `${page} | ${shop}` : shop;
};
const DEFAULT_DESCRIPTION = typeof document !== 'undefined' ? document.querySelector('meta[name="description"]')?.content || '' : '';
// A shared link can choose the language: /blog/jeera-sowing?lang=gu opens in Gujarati.
if (typeof window !== 'undefined') { const lang = new URLSearchParams(window.location.search).get('lang'); if (lang === 'gu' || lang === 'en') setLanguage(lang); }

export default function App() {
  const { language } = useLanguage();
  const { user } = useAuth(),
    { count } = useEnquiryCart(),
    { error: cartError, retry: retryCart } = useCart();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();
  const loc = useLocation();
  useEffect(() => {
    setMenu(false);
    if (!loc.hash) window.scrollTo(0, 0);
  }, [loc.pathname, loc.search, loc.hash]);
  // Product and blog post pages set their own title and description once loaded.
  useEffect(() => {
    if (loc.pathname.startsWith('/product/') || loc.pathname.startsWith('/blog')) return;
    const page = PAGE_TITLES[loc.pathname];
    setPageMeta({ title: shopTitle(page && tr(page), language), description: DEFAULT_DESCRIPTION, language });
  }, [loc.pathname, language]);
  useEffect(() => {
    if (!menu) return;
    const close = event => {
      if (event.key === 'Escape') {
        setMenu(false);
        document.querySelector('.menu-button')?.focus();
      }
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [menu]);
  useEffect(() => {
    const animation = animatePage();
    return () => animation?.cancel();
  }, [loc.pathname]);
  const adminArea = loc.pathname.startsWith('/admin');
  const authArea = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/privacy'].includes(loc.pathname);
  const coverArea = ['/', '/welcome'].includes(loc.pathname);
  const showStore = !adminArea && !authArea && !coverArea;
  // Cart and checkout show their own action bar on phones, so the dock steps aside there.
  const showDock = showStore && !['/cart', '/checkout'].includes(loc.pathname);
  // data-fx turns on storefront interaction effects (interactions.css); admin screens are left alone.
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute('data-fx', !adminArea);
    document.documentElement.toggleAttribute('data-dock', showDock);
  }, [adminArea, showDock]);
  useSmartHeader(showStore, menu);
  useRipple();
  // The page renders straight away. The account check runs in the background and the header
  // (profile icon, notifications, Admin link) updates when it finishes.
  return <>
      <AppUpdateBanner />
      <WakeBanner />
      <ScrollReveal />
      {(showStore || coverArea) && <ScrollProgress />}
      {showStore && <>
      <div className="announcement">{tr("Rooted in Gondal. Growing with you. ")}<span>{tr("Ask us on WhatsApp for today’s prices")}</span></div>
      <a className="skip-link" href="#content">{tr("Skip to content")}</a>
      <header className="nav">
        <Link to="/" className="brand"><Brand /></Link>
        <div className="header-tools"><form className="header-search" role="search" onSubmit={e => {
          e.preventDefault();
          navigate('/shop?search=' + encodeURIComponent(search.trim()));
        }}><Icon name="search" size={17} /><input aria-label={tr("Search the shop")} placeholder={tr("What does your farm need?")} value={search} onChange={e => setSearch(e.target.value)} /><button aria-label={tr("Submit search")}><Icon name="arrow" size={17} /></button></form>
        <NotificationBell /><ProfileMenu />{!user && <Link className="header-sign-in" to="/login" state={{ from: loc.pathname + loc.search }}><Icon name="user" size={17} /><span>{tr("Sign in")}</span></Link>}<button className="menu-button" aria-label={tr("Toggle navigation")} aria-controls="store-navigation" aria-expanded={menu} onClick={() => setMenu(!menu)}><span className="menu-lines" aria-hidden="true"><i /><i /><i /></span></button></div>
        <nav id="store-navigation" className={menu ? "open" : ""}>
          <LanguageSelector /><NavLink to="/home" end>{tr("Home")}</NavLink>
          <NavLink to="/shop">{tr("Shop")}</NavLink>
          <NavLink to="/about">{tr("About us")}</NavLink>
          <NavLink to="/blog">{tr("Blog")}</NavLink>
          <NavLink to="/contact">{tr("Contact")}</NavLink>
          {user?.role === 'admin' && <NavLink to="/admin">{tr("Admin")}</NavLink>}
        </nav>
      </header>
      </>}
      <main id="content" className={adminArea ? 'admin-main' : authArea ? 'auth-main' : coverArea ? 'cover-main' : ''}>
        {user && cartError && <div className="err" role="alert">{tr(cartError)} <button className="link" onClick={retryCart}>{tr("Retry cart")}</button></div>}
        <Suspense fallback={<PageSkeleton />}>
        <Routes>
          <Route path="/" element={<Welcome />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/product/:id" element={<Product />} />
          {/* The cart is an enquiry list sent on WhatsApp; prices show only where the shop has published them. */}
          <Route path="/cart" element={<EnquiryCartPage />} />
          <Route path="/checkout" element={<Navigate to="/shop" replace />} />
          <Route path="/orders" element={<Guard><MyOrders /></Guard>} />
          <Route path="/payments" element={<Guard><PendingPaymentsPage /></Guard>} />
          <Route path="/notifications" element={<Guard><NotificationsPage /></Guard>} />
          <Route path="/login" element={<SignInPage />} />
          <Route path="/register" element={<SignInPage register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/privacy" element={<PrivacyPolicy />} />
          <Route path="/account" element={<Guard><Account /></Guard>} />
          <Route path="/about" element={<About />} />
          <Route path="/our-story" element={<Story />} />
          <Route path="/our-team" element={<Team />} />
          <Route path="/blog" element={<BlogList />} />
          <Route path="/blog/:slug" element={<BlogPostPage />} />
          <Route path="/post/gardening-solutions-seeds-pesticides-and-equipment-online" element={<LegacyPost />} />
          <Route path="/welcome" element={<Navigate to="/" replace />} />
          <Route path="/home" element={<Home />} />
          <Route path="/products" element={<Navigate to="/shop" replace />} />
          <Route path="/q-a-contact-us" element={<Navigate to="/contact" replace />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<Guard admin><Admin /></Guard>} />
          <Route path="*" element={<p className="center">{tr("Page not found. ")}<Link to="/">{tr("Go home")}</Link></p>} />
        </Routes>
        </Suspense>
      </main>
      {showStore && count > 0 && loc.pathname !== '/cart' && <Link to="/cart" className="floating-cart" aria-label={`${tr('Your cart')} (${count})`}>
        <Icon name="bag" size={26} /><span className="floating-cart-count" key={count} aria-hidden="true">{count > 99 ? '99+' : count}</span>
      </Link>}
      {showDock && <MobileDock />}
      {showStore && <BackToTop />}
      {showStore && <CartToast />}
      {showStore && <footer className="foot"><div className="footer-inner"><div><Link to="/" className="footer-brand"><Brand /></Link><p>{tr("Quality seeds and farm essentials.")}<br />{tr("For every season. For every farmer.")}</p></div><div><h4>{tr("Explore")}</h4><Link to="/about">{tr("About us")}</Link><Link to="/our-story">{tr("Our story")}</Link><Link to="/our-team">{tr("Our team")}</Link><Link to="/blog">{tr("Blog")}</Link><Link to="/welcome">{tr("Welcome to RAS")}</Link><Link to="/shop">{tr("All products")}</Link><Link to="/shop?category=Seeds">{tr("Seeds")}</Link><Link to="/shop?category=Fertilizers">{tr("Fertilizers")}</Link></div><div><h4>{tr("Here to help")}</h4><Link to="/contact">{tr("Contact us")}</Link><Link to="/orders">{tr("Your orders")}</Link><a href={`https://wa.me/${SHOP.whatsapp}`} target="_blank" rel="noreferrer">{tr("WhatsApp us ↗")}</a><a href={SHOP.mapsUrl} target="_blank" rel="noreferrer">{tr("Visit our shop ↗")}</a></div><div><h4>{tr("Find us")}</h4><ShopDetails /><span className="footer-note">{tr("A little care. A better harvest.")}</span></div></div><div className="footer-bottom">© {new Date().getFullYear()} {tr(SHOP.name)}<span>{tr("Made for the people who grow.")}</span></div></footer>}
    </>;
}
