// Opens Razorpay's payment window (UPI, cards, net banking, wallets) for an online order and, on success,
// sends Razorpay's signed result to the server, which confirms the payment automatically.
import api from './api';

let loading = null;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  loading ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = resolve;
    script.onerror = () => { loading = null; reject(new Error('The payment window could not load. Check your internet connection and try again.')); };
    document.head.appendChild(script);
  });
  return loading;
}

/** Resolves { paid: true, order } after a confirmed payment, or { paid: false } if the customer closed the window. */
export async function payOnline(orderId, details) {
  const info = details || (await api.get(`/orders/${orderId}/razorpay`)).data.razorpay;
  await loadCheckout();
  return new Promise((resolve, reject) => {
    const checkout = new window.Razorpay({
      key: info.keyId, order_id: info.gatewayOrderId, amount: info.amount, currency: info.currency || 'INR',
      name: info.name, description: info.description, prefill: info.prefill, theme: { color: '#1e4d33' },
      handler: async result => {
        try { const { data } = await api.post(`/orders/${orderId}/razorpay/verify`, result); resolve({ paid: data.order?.paymentStatus === 'paid', order: data.order }); }
        catch (error) { reject(error); }
      },
      modal: { ondismiss: () => resolve({ paid: false }) },
    });
    checkout.open();
  });
}
