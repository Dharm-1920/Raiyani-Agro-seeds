// Product photo gallery for the product page: a large photo, thumbnails, arrows,
// arrow-key and swipe support. Products with a single photo keep the simple layout.
import { useEffect, useRef, useState } from 'react';
import { productText, tr } from './language.jsx';
import Icon from './icons';
import './product-gallery.css';

export default function ProductGallery({ product }) {
  const images = (product.images || []).filter(Boolean);
  const [index, setIndex] = useState(0), [failed, setFailed] = useState({});
  const touch = useRef(null);
  useEffect(() => { setIndex(0); setFailed({}); }, [product._id]);
  const count = images.length;
  const go = step => setIndex(current => (current + step + count) % count);
  const name = productText(product);
  const keys = event => {
    if (event.key === 'ArrowRight') { event.preventDefault(); go(1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); go(-1); }
  };
  return <div className="product-gallery" role="region" aria-roledescription="carousel" aria-label={tr('Product photos')} onKeyDown={keys}>
    <div className="product-gallery-main"
      onTouchStart={event => { touch.current = event.touches[0].clientX; }}
      onTouchEnd={event => { if (touch.current === null) return; const dx = event.changedTouches[0].clientX - touch.current; touch.current = null; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); }}>
      {failed[index] ? <div className="product-gallery-missing"><Icon name="leaf" size={40} /></div>
        : <img key={images[index]} src={images[index]} alt={`${name} – ${tr('photo')} ${index + 1} / ${count}`} onError={() => setFailed(current => ({ ...current, [index]: true }))} />}
      <button type="button" className="product-gallery-arrow is-prev" aria-label={tr('Previous photo')} onClick={() => go(-1)}><Icon name="arrow" size={20} /></button>
      <button type="button" className="product-gallery-arrow is-next" aria-label={tr('Next photo')} onClick={() => go(1)}><Icon name="arrow" size={20} /></button>
      <span className="product-gallery-count" aria-live="polite">{index + 1} / {count}</span>
    </div>
    <div className="product-gallery-thumbs" role="group" aria-label={tr('Choose a photo')}>
      {images.map((src, i) => <button type="button" key={src + i} aria-label={`${tr('Show photo')} ${i + 1}`} aria-pressed={i === index} onClick={() => setIndex(i)}>
        {failed[i] ? <Icon name="leaf" size={18} /> : <img src={src} alt="" loading="lazy" onError={() => setFailed(current => ({ ...current, [i]: true }))} />}
      </button>)}
    </div>
  </div>;
}
