// Farmer blog: list with category and crop filters, and the post page with related products and WhatsApp advice.
import { useEffect } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { tr, useLanguage } from './language.jsx';
import Icon from './icons';
import { useCachedGet } from './data-cache.js';
import { BLOG_CATEGORIES, BLOG_CROPS, blogCategoryLabel, cropLabel } from './crops.js';
import { Card } from './product-card.jsx';
import { CardGridSkeleton, PageSkeleton } from './skeletons.jsx';
import { setPageMeta } from './seo.js';
import { whatsappLink, WhatsAppIcon } from './price.jsx';
import './blog.css';

const shopName = language => language === 'gu' ? 'રૈયાણી એગ્રો સીડ્સ, ગોંડલ' : 'Raiyani Agro Seeds, Gondal';
const pick = (post, field, language) => language === 'gu' && post[field + 'Gu'] ? post[field + 'Gu'] : post[field];
const dateText = (value, language) => value ? new Date(value).toLocaleDateString(language === 'gu' ? 'gu-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const LEGACY = { slug: '/post/gardening-solutions-seeds-pesticides-and-equipment-online', title: 'Gardening Solutions: Seeds, Pesticides, and Equipment Online', image: '/assets/wix/products-4.webp' };

export function BlogList() {
  const { language } = useLanguage();
  const [params, setParams] = useSearchParams();
  const category = BLOG_CATEGORIES.some(c => c.key === params.get('category')) ? params.get('category') : '';
  const crop = BLOG_CROPS.includes(params.get('crop')) ? params.get('crop') : '';
  const { data, error, loading, retry } = useCachedGet('/blog', { category, crop });
  useEffect(() => {
    setPageMeta({ title: `${language === 'gu' ? 'ખેડૂત બ્લોગ' : 'Farmer blog'} | ${shopName(language)}`, description: language === 'gu' ? 'જીરું, ધાણા, ઘઉં, કપાસ અને મગફળી માટે સરળ ખેતી સલાહ – રૈયાણી એગ્રો સીડ્સ, ગોંડલ.' : 'Simple, practical farming tips for jeera, dhana, wheat, cotton and groundnut from Raiyani Agro Seeds, Gondal.', language });
  }, [language]);
  const choose = (key, value) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next, { replace: true }); };
  const items = data?.items || [];
  return <>
    <div className="page-heading"><span className="eyebrow">{tr('GROW SOMETHING REAL')}</span><h1>{tr('Farmer blog')}</h1><p>{tr('Short, practical tips for your crops. Read in English or ગુજરાતી.')}</p></div>
    <div className="blog-filters">
      <div className="blog-filter-row" role="group" aria-label={tr('Category')}>
        <button type="button" aria-pressed={!category} className={!category ? 'selected' : ''} onClick={() => choose('category', '')}>{tr('All topics')}</button>
        {BLOG_CATEGORIES.map(c => <button type="button" key={c.key} aria-pressed={category === c.key} className={category === c.key ? 'selected' : ''} onClick={() => choose('category', category === c.key ? '' : c.key)}>{language === 'gu' ? c.gu : c.en}</button>)}
      </div>
      <div className="blog-filter-row" role="group" aria-label={tr('Crop')}>
        <button type="button" aria-pressed={!crop} className={!crop ? 'selected' : ''} onClick={() => choose('crop', '')}>{tr('All crops')}</button>
        {BLOG_CROPS.map(key => <button type="button" key={key} aria-pressed={crop === key} className={crop === key ? 'selected' : ''} onClick={() => choose('crop', crop === key ? '' : key)}>{cropLabel(key, language)}</button>)}
      </div>
    </div>
    {loading ? <div className="blog-grid" aria-busy="true">{[1, 2, 3].map(n => <div key={n} className="sk-card" aria-hidden="true"><span className="sk sk-img" /><span className="sk sk-line" /><span className="sk sk-line short" /></div>)}</div>
      : error && !items.length ? <div className="empty-state" role="alert"><p>{tr(error)}</p><button type="button" className="btn" onClick={retry}>{tr('Try again')}</button></div>
      : <div className="blog-grid">
        {items.map(post => <article className="blog-card" key={post._id}><Link to={'/blog/' + post.slug}>
          {post.coverImage ? <img src={post.coverImage} alt="" width="640" height="360" loading="lazy" decoding="async" /> : <span className="blog-card-art" aria-hidden="true"><Icon name="leaf" size={34} /></span>}
          <div><span className="eyebrow">{blogCategoryLabel(post.category, language)}{post.publishedAt && <> · {dateText(post.publishedAt, language)}</>}</span><h2>{pick(post, 'title', language)}</h2><p>{pick(post, 'excerpt', language)}</p>
            {post.crops?.length > 0 && <span className="blog-card-crops">{post.crops.map(key => <span key={key} className="crop-pill">{cropLabel(key, language)}</span>)}</span>}
            <span className="text-link">{tr('Read article')} →</span></div></Link></article>)}
        {!category && !crop && <article className="blog-card"><Link to={LEGACY.slug}><img src={LEGACY.image} alt="" width="640" height="360" loading="lazy" decoding="async" /><div><span className="eyebrow">{tr('Gardening')}</span><h2>{tr(LEGACY.title)}</h2><span className="text-link">{tr('Read article')} →</span></div></Link></article>}
        {!items.length && (category || crop) && <div className="empty-state"><Icon name="leaf" size={30} /><h3>{tr('No articles here yet.')}</h3><p>{tr('Try another topic or crop, or ask us on WhatsApp.')}</p></div>}
      </div>}
  </>;
}

export function BlogPostPage() {
  const { slug } = useParams();
  const { language } = useLanguage();
  const { data, error } = useCachedGet('/blog/' + slug);
  const post = data?.post;
  useEffect(() => {
    if (post) setPageMeta({ title: `${pick(post, 'title', language)} | ${shopName(language)}`, description: pick(post, 'excerpt', language), image: post.coverImage || '/assets/brand/share-preview.jpg', type: 'article', url: `${window.location.origin}/blog/${post.slug}${language === 'gu' ? '?lang=gu' : ''}`, language });
  }, [post, language]);
  if (error && !post) return <div className="empty-state"><h2>{tr(/not found/i.test(error) ? 'Article not found' : error)}</h2><Link className="btn" to="/blog">{tr('All articles')}</Link></div>;
  if (!post) return <PageSkeleton />;
  const content = pick(post, 'content', language);
  const missingGujarati = language === 'gu' && !post.contentGu;
  const title = pick(post, 'title', language);
  const advice = language === 'gu' ? `નમસ્તે, મેં તમારો લેખ "${title}" વાંચ્યો. મારે ગુજરાતીમાં સલાહ જોઈએ છે.` : `Hello, I read your article "${title}". I would like some advice (in Gujarati, please).`;
  const share = `${title}\n${window.location.origin}/blog/${post.slug}${language === 'gu' ? '?lang=gu' : ''}`;
  return <>
    <div className="breadcrumbs"><Link to="/blog">{tr('Blog')}</Link><span>/</span><Link to={'/blog?category=' + post.category}>{blogCategoryLabel(post.category, language)}</Link></div>
    <article className="blog-article">
      <header><span className="eyebrow">{blogCategoryLabel(post.category, language)}{post.publishedAt && <> · <time dateTime={post.publishedAt}>{dateText(post.publishedAt, language)}</time></>}</span><h1>{title}</h1>
        {post.crops?.length > 0 && <p className="blog-card-crops">{post.crops.map(key => <Link key={key} className="crop-pill" to={'/blog?crop=' + key}>{cropLabel(key, language)}</Link>)}</p>}</header>
      {post.coverImage && <img className="blog-cover" src={post.coverImage} alt="" width="1200" height="675" decoding="async" fetchpriority="high" />}
      {missingGujarati && <p className="blog-note">આ લેખ હાલ ફક્ત અંગ્રેજીમાં છે.</p>}
      <div className="blog-content" dangerouslySetInnerHTML={{ __html: content }} />
      <div className="blog-advice">
        <a className="btn blog-whatsapp" href={whatsappLink(advice)} target="_blank" rel="noreferrer"><WhatsAppIcon /><span>ગુજરાતીમાં સલાહ મેળવો{language !== 'gu' && <small>Get advice in Gujarati on WhatsApp</small>}</span></a>
        <a className="secondary blog-share" href={whatsappLink(share)} target="_blank" rel="noreferrer">{tr('Share on WhatsApp')}</a>
      </div>
    </article>
    {data.related?.length > 0 && <section className="section related-products"><div className="section-head"><div><span className="eyebrow">{tr('FOR THIS CROP')}</span><h2>{tr('Related products')}</h2></div>{post.crops?.[0] && <Link className="text-link" to={'/shop?search=' + post.crops[0]}>{tr('See all ')}<Icon name="arrow" size={18} /></Link>}</div><div className="grid">{data.related.map(p => <Card key={p._id} p={p} />)}</div></section>}
    {!data.related && <CardGridSkeleton count={2} />}
  </>;
}
