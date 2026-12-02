import { ShopDetails } from './business-basics.jsx';
import { tr, productText, useLanguage } from "./language.jsx";
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { SHOP } from './config';
import Icon from './icons';
import ProductArt from './ProductArt';
import { NotifyButton } from './notifications.jsx';
import { EnquiryAdd } from './enquiry.jsx';
import ProductGallery from './product-gallery.jsx';
import { Card, Img } from './product-card.jsx';
import { CardGridSkeleton } from './skeletons.jsx';
import { useCachedGet } from './data-cache.js';
import { prefetchShop } from './shop.jsx';
import { PriceTag, StockBadge, AskPriceButton, packText, hasPrice } from './price.jsx';
import { cropLabel } from './crops.js';
import { setPageMeta } from './seo.js';
export { Card, Img };
export const rs = n => '₹' + Number(n || 0).toLocaleString('en-IN');
const categories = [['Seeds', 'leaf', 'Start with the right seed', '01'], ['Fertilizers', 'sun', 'Nourish every root', '02'], ['Micronutrient Fertilizers', 'spark', 'Zinc, boron, iron and more', '03'], ['Pesticides', 'shield', 'Protect what you grow', '04'], ['Fungicides', 'shield', 'Stop fungal disease early', '05'], ['Herbicides', 'shield', 'Keep weeds under control', '06'], ['Tools', 'tool', 'Make every day easier', '07']];
// Field photos for the original categories; real product packs (shown whole, not cropped) for the newer ones.
const categoryPhotos = { Seeds: '/assets/wix/products-2.webp', Fertilizers: '/assets/wix/products-4.webp', Pesticides: '/assets/wix/products-1.webp', Tools: '/assets/wix/products-3.webp',
  'Micronutrient Fertilizers': '/assets/categories/micronutrient-fertilizers.jpg', Fungicides: '/assets/categories/fungicides.jpg', Herbicides: '/assets/categories/herbicides.jpg' };
const packPhoto = name => categoryPhotos[name]?.startsWith('/assets/categories/');
export function Home() {
  const { data, error, loading } = useCachedGet('/products', { limit: 8 });
  const items = data?.items || [];
  // Once the home page is on screen, quietly load the shop list so "Shop" opens instantly.
  useEffect(() => { const idle = window.requestIdleCallback || (fn => setTimeout(fn, 1500)); idle(() => prefetchShop()); }, []);
  return <>
    <section className="hero"><div className="hero-copy"><span className="eyebrow"><span className="dot" />{tr("ROOTED IN GONDAL")}</span><h1>{tr("Good things")}<br />{tr("start with")}<br /><em>{tr("good seeds.")}</em></h1><p>{tr(SHOP.tagline)}{tr(". Explore essentials that help you grow, season after season.")}</p><div className="hero-actions"><Link className="btn" to="/shop">{tr("Shop farm essentials")}<Icon name="arrow" size={18} /></Link><Link className="text-link" to="/our-story">{tr("Our story")}<Icon name="arrow" size={16} /></Link></div><div className="hero-trust"><span><Icon name="check" size={14} />{tr("Quality Agro Products")}</span><span><Icon name="check" size={14} />{tr("Guidance for growers")}</span></div></div><div className="hero-visual"><img className="hero-photo" src="/assets/farm-sunrise.webp" alt={tr("Green farm landscape")} width="1200" height="800" loading="eager" fetchpriority="high" decoding="async" /><span className="hero-seal"><Icon name="leaf" size={25} /><span>{tr("GROW SOMETHING REAL")}</span></span><div className="harvest-note"><span><Icon name="leaf" size={25} /></span><div><small>{tr("FOR THE NEXT GENERATION OF GROWERS")}</small><b>{tr("A better harvest begins here.")}</b></div></div><span className="hero-photo-caption">{tr("Rooted in ")}{tr(SHOP.city)}</span></div></section>
    <div className="benefits">{[['leaf', 'Farm essentials', 'Seeds, nutrition & protection'], ['phone', 'Ask for today’s price', 'Quick reply on WhatsApp'], ['pin', 'Shop local', 'Visit us in Gondal']].map(([icon, title, text]) => <div key={title}><Icon name={icon} size={27} /><span><b>{tr(title)}</b><small>{tr(text)}</small></span></div>)}</div>
    <section className="section"><div className="section-head"><div><span className="eyebrow">{tr("EVERYTHING FOR YOUR FARM")}</span><h2>{tr("A little of everything.")}<br />{tr("For everything you grow.")}</h2></div><Link className="text-link" to="/shop">{tr("Browse all ")}<Icon name="arrow" size={18} /></Link></div><div className="categories">{categories.map(([name, icon, text, number]) => <Link key={name} to={'/shop?category=' + name} className={'category category-' + name.toLowerCase().replace(/\s+/g, '-')}><div className="category-top"><span>{tr("SHOP BY CATEGORY")}</span><span>{number}</span></div>{categoryPhotos[name] ? <img className={'category-photo' + (packPhoto(name) ? ' is-pack' : '')} src={categoryPhotos[name]} alt={tr(name)} width="600" height="400" loading="lazy" decoding="async" /> : <div className="category-photo category-art"><ProductArt category={name} /></div>}<h3>{tr(name)}</h3><p>{tr(text)}</p><span className="category-arrow"><Icon name="arrow" size={19} /></span></Link>)}</div></section>
    <section className="section"><div className="section-head"><div><span className="eyebrow">{tr("EXPLORE OUR RANGE")}</span><h2>{tr("Ready for your next season")}</h2></div><Link className="text-link" to="/shop">{tr("Shop all products ")}<Icon name="arrow" size={18} /></Link></div>{loading ? <CardGridSkeleton count={4} /> : error && !items.length ? <div className="empty-state"><Icon name="leaf" size={32} /><h3>{tr("We couldn’t load the products")}</h3><p>{tr("Please try the shop again shortly, or contact us for help.")}</p><Link className="btn" to="/shop">{tr("Open shop")}</Link></div> : items.length ? <div className="grid">{items.map(p => <Card key={p._id} p={p} />)}</div> : <div className="empty-state"><h3>{tr("Our shelves are getting ready")}</h3><p>{tr("Contact us for current product availability.")}</p><Link to="/contact">{tr("Get in touch ↗")}</Link></div>}</section>
    {/* The shop story (welcome, why choose us, about) lives on the About pages, keeping Home short. */}
    <section className="section"><div className="section-head"><div><span className="eyebrow">{tr("COME SAY HELLO")}</span><h2>{tr("Your local agro shop")}</h2></div></div><div className="visit"><div><Icon name="pin" size={30} /><h3>{tr(SHOP.name)}</h3><ShopDetails /><a className="btn" href={SHOP.mapsUrl} target="_blank" rel="noreferrer">{tr("Get directions ")}<Icon name="arrow" size={18} /></a></div><iframe title={tr("Shop location")} loading="lazy" src={`https://maps.google.com/maps?q=${SHOP.lat},${SHOP.lng}&z=16&output=embed`} /></div></section>
  </>;
}
export function Product() {
  const { id } = useParams();
  const { data: p, error } = useCachedGet('/products/' + id);
  const [qty, setQty] = useState(1);
  useEffect(() => setQty(1), [id]);
  const { language } = useLanguage();
  useEffect(() => {
    if (p) setPageMeta({ title: `${productText(p)} | ${language === 'gu' ? 'રૈયાણી એગ્રો સીડ્સ, ગોંડલ' : 'Raiyani Agro Seeds, Gondal'}`, description: productText(p, 'description') || `${productText(p)} – ${productText(p, 'category')}`, image: p.images?.[0], language });
  }, [p, language]);
  if (error && !p) return <p className="center">{tr(error.includes('not found') ? 'Product not found' : error)}</p>;
  if (!p) return <div className="detail" aria-busy="true" aria-label={tr("Loading…")}><div className="skeleton product-skeleton" /><div className="skeleton product-skeleton short" /></div>;
  const pack = packText(p);
  return <><div className="breadcrumbs"><Link to="/shop">{tr("Shop")}</Link><span>/</span><Link to={'/shop?category=' + encodeURIComponent(p.category)}>{productText(p, "category")}</Link><span>/</span><span>{productText(p)}</span></div><div className="detail">{p.images?.filter(Boolean).length > 1 ? <ProductGallery product={p} /> : <Img p={p} eager />}
      <div><h1>{productText(p)}</h1><p className="muted">{productText(p, "category")}{pack && <> · {pack}</>}{p.brand && <> · {p.brand}</>}</p>
        <div className="product-price-row"><PriceTag product={p} qty={qty} /><StockBadge stock={p.stock} /></div>
        {p.crops?.length > 0 && <p className="product-crops">{tr('For crops')}: {p.crops.map(key => <Link key={key} className="crop-pill" to={'/shop?search=' + key}>{cropLabel(key, language)}</Link>)}</p>}
        <p>{productText(p, "description")}</p>
        {p.stock > 0 ? <EnquiryAdd key={p._id} product={p} qty={qty} setQty={setQty} /> : <NotifyButton product={p} />}<div className="product-perks"><span><Icon name="pin" size={18} />{tr(" Your local Gondal shop")}</span></div>{hasPrice(p) && <AskPriceButton product={p} qty={qty} label={language === 'gu' ? 'WhatsApp પર પૂછો' : 'Ask on WhatsApp'} />}</div></div><RelatedProducts product={p} /></>;
}
function RelatedProducts({ product }) {
  const { data } = useCachedGet('/products', { category: product.category, limit: 5 });
  const items = (data?.items || []).filter(item => item._id !== product._id).slice(0, 4);
  if (!items.length) return null;
  return <section className="section related-products"><div className="section-head"><div><span className="eyebrow">{tr("MORE FROM THIS CATEGORY")}</span><h2>{tr("You may also like")}</h2></div><Link className="text-link" to={'/shop?category=' + encodeURIComponent(product.category)}>{tr("See all ")}<Icon name="arrow" size={18} /></Link></div><div className="grid">{items.map(item => <Card key={item._id} p={item} />)}</div></section>;
}
