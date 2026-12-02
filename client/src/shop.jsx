// Shop page: search (English and Gujarati), category chips, sorting and pages. Choices are kept in the
// address (e.g. /shop?category=Seeds&sort=popular) so a list can be shared on WhatsApp.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { tr, useLanguage } from './language.jsx';
import Icon from './icons';
import { Card } from './product-card.jsx';
import { CardGridSkeleton } from './skeletons.jsx';
import { useCachedGet, prefetch } from './data-cache.js';
import { haptic, prefersReducedMotion } from './interactions.jsx';

export const BASE_CATEGORIES = ['Seeds', 'Fertilizers', 'Micronutrient Fertilizers', 'Pesticides', 'Fungicides', 'Herbicides', 'Tools'];
const SORTS = [['', 'Newest'], ['name', 'Name A–Z'], ['popular', 'Popular']];
const PAGE_SIZE = 24;
const SHOP_KEYS = ['search', 'category', 'sort', 'page'];

function readChoices(params) {
  const get = key => (params.get(key) || '').trim().slice(0, 80);
  // Older shared links like /shop?crop=jeera become a search for that crop.
  const search = get('search') || get('crop');
  return { search, category: get('category'), sort: ['name', 'popular'].includes(get('sort')) ? get('sort') : '', page: Math.max(1, Math.floor(+get('page') || 1)) };
}
/** The API query (same key order every time, so the cache recognises it). */
export function shopQuery(f = {}) {
  const q = {};
  for (const key of ['search', 'category', 'sort']) if (f[key]) q[key] = f[key];
  if (f.page > 1) q.page = f.page;
  q.limit = PAGE_SIZE;
  return q;
}
/** Starts loading the shop list early (e.g. from the home page) so /shop opens instantly. */
export const prefetchShop = () => prefetch('/products', shopQuery({}));

export function Shop() {
  const [params, setParams] = useSearchParams();
  const f = readChoices(params);
  const update = (changes, push = false) => {
    const next = new URLSearchParams(params);
    if (!next.get('search') && next.get('crop')) next.set('search', next.get('crop'));
    for (const [key, value] of Object.entries(changes)) { if (value && !(key === 'page' && value === 1)) next.set(key, value); else next.delete(key); }
    if (!('page' in changes)) next.delete('page');
    for (const key of [...next.keys()]) if (!SHOP_KEYS.includes(key)) next.delete(key);
    setParams(next, { replace: !push });
  };
  // Typing waits a moment before searching, so a slow phone does not send a request per letter.
  const [text, setText] = useState(f.search);
  useEffect(() => { if (text.trim() !== f.search) setText(f.search); /* address changed elsewhere, e.g. header search */ }, [f.search]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (text.trim() === f.search) return;
    const timer = setTimeout(() => update({ search: text.trim() }), 400);
    return () => clearTimeout(timer);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, error, loading, retry } = useCachedGet('/products', shopQuery(f));
  const last = useRef(null);
  if (data) last.current = data;
  const shown = data || last.current;
  const clearAll = () => { setText(''); setParams(new URLSearchParams(f.sort ? { sort: f.sort } : {}), { replace: true }); };

  return <>
    <div className="page-heading shop-heading"><h1>{tr("Shop")}</h1><p>{tr("Seeds, nutrition and crop protection. Add what you need to the cart and ask us for the price.")}</p></div>
    <div className="bar shop-search"><Icon name="search" size={18} /><input type="search" enterKeyHint="search" aria-label={tr("Search products")} placeholder={tr("Search in English or ગુજરાતી…")} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') update({ search: text.trim() }); }} />{text && <button type="button" className="shop-search-clear" aria-label={tr('Clear search')} onClick={() => { setText(''); update({ search: '' }); }}><Icon name="close" size={16} /></button>}</div>
    <CategoryChips value={f.category} onChange={value => update({ category: value })} extra={shown?.categories || []} />
    <div className="shop-toolbar">
      {shown && <p className="shop-count muted" role="status">{tr(shown.total === 1 ? '1 product' : '{count} products').replace('{count}', shown.total)}</p>}
      <label className="shop-sort"><span>{tr('Sort')}</span><select value={f.sort} onChange={e => update({ sort: e.target.value })}>{SORTS.map(([value, label]) => <option key={value} value={value}>{tr(label)}</option>)}</select></label>
    </div>
    <div className="shop-results" aria-busy={loading || undefined}>
      {!shown && loading ? <CardGridSkeleton count={8} />
        : error && !shown ? <div className="empty-state" role="alert"><p>{tr(error)}</p><button type="button" className="btn" onClick={retry}>{tr('Try again')}</button></div>
        : shown.items.length ? <div className={'grid' + (loading ? ' is-refreshing' : '')}>{shown.items.map((p, index) => <Card key={p._id} p={p} eager={index < 2} />)}</div>
        : <div className="empty-state"><Icon name="search" size={30} /><h3>{tr("No products found.")}</h3><p>{tr("Try a different word, or ask us on WhatsApp and we will help you find it.")}</p>{(f.search || f.category) && <button type="button" className="btn" onClick={clearAll}>{tr("Clear filters")}</button>}</div>}
      {shown?.pages > 1 && <div className="pager">
        <button disabled={f.page <= 1} onClick={() => { update({ page: f.page - 1 }, true); window.scrollTo(0, 0); }}>{tr("Prev")}</button><span>{tr("Page ")}{f.page}{tr(" of ")}{shown.pages}</span>
        <button disabled={f.page >= shown.pages} onClick={() => { update({ page: f.page + 1 }, true); window.scrollTo(0, 0); }}>{tr("Next")}</button></div>}
    </div>
  </>;
}

// Category chips with a highlight that slides to the chosen chip (and keeps it in view on phones).
// Built-in categories first, then any other category that has products (e.g. Seed Protectant, Organic).
export function CategoryChips({ value, onChange, extra = [] }) {
  const { language } = useLanguage();
  const box = useRef(null), [mark, setMark] = useState(null);
  const chips = ['All products', ...new Set([...BASE_CATEGORIES, ...extra.filter(Boolean)])], selected = value || 'All products';
  useLayoutEffect(() => {
    const container = box.current;
    if (!container) return;
    const place = () => {
      const chip = container.querySelector('button.selected');
      const next = chip ? { x: chip.offsetLeft, y: chip.offsetTop, w: chip.offsetWidth, h: chip.offsetHeight } : null;
      setMark(current => current && next && current.x === next.x && current.y === next.y && current.w === next.w && current.h === next.h ? current : next);
    };
    place();
    const watch = 'ResizeObserver' in window ? new ResizeObserver(() => requestAnimationFrame(place)) : null;
    watch?.observe(container);
    document.fonts?.ready.then(place).catch(() => {});
    return () => watch?.disconnect();
  }, [selected, language, chips.length]);
  useEffect(() => {
    const container = box.current, chip = container?.querySelector('button.selected');
    if (chip && container.scrollWidth > container.clientWidth) container.scrollTo({ left: chip.offsetLeft - (container.clientWidth - chip.offsetWidth) / 2, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [selected]);
  return <div className={'shop-chips' + (mark ? ' has-mark' : '')} ref={box}>
    {mark && <span className="chip-mark" aria-hidden="true" style={{ width: mark.w, height: mark.h, transform: `translate(${mark.x}px, ${mark.y}px)` }} />}
    {chips.map(chip => <button key={chip} type="button" className={selected === chip ? 'selected' : ''} aria-pressed={selected === chip} onClick={() => { if (selected !== chip) haptic(8); onChange(chip === 'All products' ? '' : chip); }}>{tr(chip)}</button>)}
  </div>;
}
