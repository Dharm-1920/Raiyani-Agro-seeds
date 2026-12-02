// Updates the page's title, description and link-preview tags (Open Graph) after a page has loaded.
const set = (selector, attribute, value, create) => {
  let tag = document.head.querySelector(selector);
  if (!tag && create) { tag = create(); document.head.appendChild(tag); }
  if (tag) tag.setAttribute(attribute, value);
};
const meta = (key, isProperty) => () => { const tag = document.createElement('meta'); tag.setAttribute(isProperty ? 'property' : 'name', key); return tag; };
export function setPageMeta({ title, description, image, url, type = 'website', language = 'en' }) {
  if (title) { document.title = title; set('meta[property="og:title"]', 'content', title, meta('og:title', true)); }
  if (description) {
    set('meta[name="description"]', 'content', description, meta('description'));
    set('meta[property="og:description"]', 'content', description, meta('og:description', true));
  }
  if (image) set('meta[property="og:image"]', 'content', new URL(image, window.location.origin).href, meta('og:image', true));
  const href = url || window.location.href.split('#')[0];
  set('meta[property="og:url"]', 'content', href, meta('og:url', true));
  set('link[rel="canonical"]', 'href', href, () => { const link = document.createElement('link'); link.rel = 'canonical'; return link; });
  set('meta[property="og:type"]', 'content', type, meta('og:type', true));
  set('meta[property="og:locale"]', 'content', language === 'gu' ? 'gu_IN' : 'en_IN', meta('og:locale', true));
}
