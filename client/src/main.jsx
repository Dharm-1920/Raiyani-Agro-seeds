import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import ErrorBoundary from './ErrorBoundary.jsx';
import { Providers } from './context';
import { NotificationProvider } from './notifications.jsx';
import './style.css';
import './refined.css';
import './polish.css';
import './cover.css';
import './motion.css';
import './product-translations.css';
import './notifications.css';
import './profile.css';
import './auth.css';
import './purchase.css';
import './mobile.css';
import './action-buttons.css';
import './admin-ux.css';
// Checkout/order/payment components and storefront interactions; keep these last.
import './shop-ui.css';
import './interactions.css';
// Storefront theme (customer pages only).
import './theme.css';
// Shop filters, prices, loading placeholders, reduced motion.
import './features.css';
createRoot(document.getElementById('root')).render(
  <ErrorBoundary><BrowserRouter><Providers><NotificationProvider><App /></NotificationProvider></Providers></BrowserRouter></ErrorBoundary>
);
// Keeps a copy of the shop's page and files on the phone, so a repeat visit opens at once even while the
// free server is waking up (see public/sw.js). Only in the built site, never during development.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
