import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { tr, productText } from './language.jsx';
import Icon from './icons';
import ProductArt from './ProductArt';
import { NotifyButton } from './notifications.jsx';
import { EnquiryAdd } from './enquiry.jsx';
import { PriceTag, StockBadge, packText } from './price.jsx';

/** Product photo with fixed size (no page jumping while it loads), lazy loading, and an illustration if it fails. */
export function Img({ p, eager = false }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [p.images?.[0]]);
  return p.images?.[0] && !failed
    ? <img src={p.images[0]} alt={productText(p)} width="400" height="400" loading={eager ? 'eager' : 'lazy'} decoding="async" {...(eager ? { fetchpriority: 'high' } : {})} onError={() => setFailed(true)} />
    : <div className={'ph ph-' + (p.category || '').toLowerCase()}><ProductArt category={p.category} /><span>{tr("Category illustration")}</span></div>;
}

export function Card({ p, eager = false }) {
  const pack = packText(p);
  return <div className="card">
    <Link to={`/product/${p._id}`}><div className="product-image"><Img p={p} eager={eager} />{p.images?.filter(Boolean).length > 1 && <span className="photo-count" aria-label={`${p.images.length} ${tr('photos')}`}><Icon name="grid" size={12} />{p.images.length}</span>}<StockBadge stock={p.stock} className={'fx-stock' + (p.stock <= 0 ? ' out' : p.stock <= 5 ? ' low' : '')} /></div><h3>{productText(p)}</h3></Link>
    <p className="muted"><span className="category-label">{productText(p, "category")}</span>{pack && <> · {pack}</>}</p>
    <PriceTag product={p} compact />
    {p.stock > 0 ? <EnquiryAdd key={p._id} product={p} compact /> : <NotifyButton product={p} />}
  </div>;
}
