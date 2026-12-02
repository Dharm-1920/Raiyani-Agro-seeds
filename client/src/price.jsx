// Prices online: shown only when the shop ticked "Show price online" and entered a price.
// Otherwise customers see "Price on request" (ભાવ પૂછો), which opens WhatsApp with a ready message.
import { productText, tr, useLanguage } from './language.jsx';
import { SHOP } from './config';

export const hasPrice = p => Boolean(p && p.priceVisible && Number(p.price) > 0);
export const rupees = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
/** Pack size: the new packSize field, or older products' unit when it holds a size like "5 kg". */
export function packText(p) {
  if (!p) return '';
  if (p.packSize) return p.packSize;
  return /\d/.test(p.unit || '') ? productText(p, 'unit') : '';
}
export function discountPercent(p) {
  const price = Number(p?.price), mrp = Number(p?.mrp);
  return mrp > price && price > 0 ? Math.round((1 - price / mrp) * 100) : 0;
}

/** WhatsApp message asking for prices, in the language the site is shown in. */
export function askPriceMessage(lines, language) {
  const item = ({ product, qty }) => {
    const pack = packText(product);
    const name = productText(product) + (pack ? ` (${pack})` : '');
    return language === 'gu' ? `${name} – ${qty} નંગ` : `${name} – qty ${qty}`;
  };
  if (lines.length === 1) {
    const only = lines[0];
    return language === 'gu'
      ? `નમસ્તે, મારે ${item(only)} નો ભાવ જાણવો છે.\n${window.location.origin}/product/${only.product._id || only.product.id}`
      : `Hello, I would like to know the price of ${item(only)}.\n${window.location.origin}/product/${only.product._id || only.product.id}`;
  }
  const list = lines.map((line, index) => `${index + 1}. ${item(line)}`).join('\n');
  return language === 'gu' ? `નમસ્તે, મારે નીચેની વસ્તુઓનો ભાવ જાણવો છે:\n${list}` : `Hello, I would like to know the price of:\n${list}`;
}
export const whatsappLink = text => `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(text)}`;

function WhatsAppIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" /></svg>;
}
export { WhatsAppIcon };

/** "Price on request" button → WhatsApp with product, pack size and quantity. */
export function AskPriceButton({ product, lines, qty = 1, compact = false, label }) {
  const { language } = useLanguage();
  const list = lines || [{ product, qty }];
  return <a className={'ask-price' + (compact ? ' compact' : '')} href={whatsappLink(askPriceMessage(list, language))} target="_blank" rel="noreferrer">
    <WhatsAppIcon /><span>{label || (language === 'gu' ? 'ભાવ પૂછો' : 'Price on request')}</span>
  </a>;
}

/** ₹price, struck-through MRP with % off, and the pack size. Falls back to the "Price on request" button. */
export function PriceTag({ product, qty = 1, compact = false }) {
  const { language } = useLanguage();
  const pack = packText(product);
  if (!hasPrice(product)) return <AskPriceButton product={product} qty={qty} compact={compact} />;
  const off = discountPercent(product);
  return <div className={'price-tag' + (compact ? ' compact' : '')}>
    <b className="price-now">{rupees(product.price)}</b>
    {off > 0 && <><s className="price-mrp" aria-label={`${tr('MRP')} ${rupees(product.mrp)}`}>{rupees(product.mrp)}</s><span className="price-off">{language === 'gu' ? `${off}% ઓછું` : `${off}% off`}</span></>}
    {pack && <small className="price-pack">{language === 'gu' ? `${pack} નો ભાવ` : `per ${pack}`}</small>}
  </div>;
}

/** Stock label: "Out of stock" at 0, "Low stock" at 5 or less, otherwise "In stock". */
export function stockState(stock) {
  const n = Number(stock) || 0;
  return n <= 0 ? ['out', 'Out of stock'] : n <= 5 ? ['low', 'Low stock'] : ['in', 'In stock'];
}
export function StockBadge({ stock, className = '' }) {
  useLanguage();
  const [tone, label] = stockState(stock);
  return <span className={`stock-badge is-${tone} ${className}`.trim()}>{tr(label)}</span>;
}
