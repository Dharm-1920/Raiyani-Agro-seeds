// Keeps only simple formatting from the blog editor: paragraphs, headings, lists, bold/italic, quotes and safe links.
// Everything else (scripts, styles, event handlers, images, iframes) is removed, so a post can never run code.
const ALLOWED = new Set(['p', 'h2', 'h3', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'a', 'br', 'blockquote']);
const escapeText = s => s.replace(/&(?![a-zA-Z]{2,10};|#\d{1,6};|#x[0-9a-fA-F]{1,6};)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = s => s.replace(/&(?![a-zA-Z]{2,10};|#\d{1,6};|#x[0-9a-fA-F]{1,6};)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Links may go to web pages, phone numbers, email or pages on this site. Encoded tricks (&#..;) and spaces are refused.
const safeHref = url => {
  const value = String(url || '').trim();
  if (!value || /[\s\x00-\x1f]|&#|&colon;/i.test(value)) return '';
  return /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(value) ? value : '';
};
function sanitizeHtml(input) {
  const html = String(input || '').slice(0, 200000)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|template|noscript|svg|math)\b[\s\S]*?<\/\1\s*>/gi, '');
  let out = '', last = 0;
  for (const match of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^<>]*)>/g)) {
    out += escapeText(html.slice(last, match.index));
    last = match.index + match[0].length;
    const [, close, raw, attrs] = match, name = raw.toLowerCase() === 'b' ? 'strong' : raw.toLowerCase() === 'i' ? 'em' : raw.toLowerCase();
    if (!ALLOWED.has(name)) continue;
    if (close) { if (name !== 'br') out += `</${name}>`; continue; }
    if (name === 'br') { out += '<br>'; continue; }
    if (name === 'a') {
      const found = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(attrs);
      const href = safeHref(found ? found[1] ?? found[2] ?? found[3] : '');
      out += href ? `<a href="${escapeAttr(href)}"${href.startsWith('/') || href.startsWith('#') ? '' : ' target="_blank" rel="noopener noreferrer"'}>` : '<a>';
      continue;
    }
    out += `<${name}>`;
  }
  return out + escapeText(html.slice(last));
}
const plainText = html => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
module.exports = { sanitizeHtml, plainText, escapeAttr };
