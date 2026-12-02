const express = require('express');
const path = require('path');
const fs = require('fs');
const attr = s => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Puts a page's own title, description and share picture into index.html (for link previews and search engines). */
function withMeta(html, meta) {
  const set = (pattern, tag) => pattern.test(html) ? html.replace(pattern, tag) : html.replace('</head>', tag + '</head>');
  html = set(/<title>[\s\S]*?<\/title>/, `<title>${attr(meta.title)}</title>`);
  html = set(/<meta name="description"[^>]*>/, `<meta name="description" content="${attr(meta.description)}" />`);
  html = set(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${attr(meta.url)}" />`);
  for (const [key, value] of [['og:title', meta.title], ['og:description', meta.description], ['og:url', meta.url], ['og:image', meta.image], ['og:type', meta.type || 'website'], ['og:locale', meta.locale || 'en_IN']]) {
    html = set(new RegExp(`<meta property="${key}"[^>]*>`), `<meta property="${key}" content="${attr(value)}" />`);
  }
  return html;
}
module.exports = function frontend(directory = path.join(__dirname, '../client/dist'), { meta } = {}) {
  const router = express.Router();
  router.use('/assets', express.static(path.join(directory, 'assets'), { maxAge: '1y', immutable: true }));
  // The service worker and the page itself must always be checked for a newer version.
  router.get('/sw.js', (req, res, next) => { res.set({ 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' }); next(); });
  router.use(express.static(directory, { index: false, maxAge: '1d', setHeaders: (res, file) => { if (/\.(html|js)$/.test(file) && !file.includes(`${path.sep}assets${path.sep}`)) res.set('Cache-Control', 'no-cache'); } }));
  let template = null;
  router.get('*', async (req, res, next) => {
    if (path.extname(req.path) || !req.accepts('html')) return next();
    res.set('Cache-Control', 'no-cache');
    const page = meta ? await meta(req).catch(() => null) : null;
    if (!page) return res.sendFile(path.join(directory, 'index.html'), error => error && next(error));
    try {
      template = template || fs.readFileSync(path.join(directory, 'index.html'), 'utf8');
      res.type('html').send(withMeta(template, page));
    } catch (error) { next(error); }
  });
  return router;
};
module.exports.withMeta = withMeta;
