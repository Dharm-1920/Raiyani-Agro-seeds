// Farmer blog. Customers only ever see published posts; every change goes through /api/admin/blog (admins only).
const express = require('express');
const mongoose = require('mongoose');
const { BlogPost } = require('../models');
const { protect, adminOnly, upload } = require('../middleware');
const { storeImages } = require('../services/product-images');
const { sanitizeHtml, plainText } = require('../services/safe-html');
const { CROP_KEYS, BLOG_CATEGORIES } = require('../services/catalog-meta');
const text = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const SITE = () => (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || 'https://raiyaniagroseeds.onrender.com').replace(/\/$/, '');
const slugify = value => String(value || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 100);
const LIST_FIELDS = '-content -contentGu -author';

// ---------- Public ----------
const publicRouter = express.Router();
publicRouter.get('/', async (req, res) => {
  try {
    const q = { status: 'published', publishedAt: { $lte: new Date() } };
    const category = text(req.query.category, 40), crop = text(req.query.crop, 40);
    if (BLOG_CATEGORIES.includes(category)) q.category = category;
    if (CROP_KEYS.includes(crop)) q.crops = crop;
    const limit = Math.min(Math.max(+req.query.limit || 24, 1), 50);
    const items = await BlogPost.find(q).select(LIST_FIELDS).sort({ publishedAt: -1 }).limit(limit).lean();
    // Always check with the server (a just-published post must appear at once); unchanged data returns a tiny 304.
    res.set('Cache-Control', 'no-cache');
    res.json({ items });
  } catch { res.status(503).json({ message: 'Blog posts could not be loaded. Please try again shortly.' }); }
});
publicRouter.get('/:slug', async (req, res) => {
  try {
    const post = await BlogPost.findOne({ slug: text(req.params.slug, 120).toLowerCase(), status: 'published', publishedAt: { $lte: new Date() } }).select('-author').lean();
    if (!post) return res.status(404).json({ message: 'Post not found' });
    // Related products come in the same response so a slow phone makes one request, not two.
    const related = await require('./products').productsForCrops(post.crops, 4).catch(() => []);
    // Always check with the server (a just-published post must appear at once); unchanged data returns a tiny 304.
    res.set('Cache-Control', 'no-cache');
    res.json({ post, related });
  } catch { res.status(503).json({ message: 'This post could not be loaded. Please try again shortly.' }); }
});

// ---------- Admin (server-side admin check on every route) ----------
const adminRouter = express.Router();
adminRouter.use(protect, adminOnly);
const postFields = body => {
  const out = {};
  for (const [key, max] of [['title', 160], ['titleGu', 160], ['excerpt', 300], ['excerptGu', 300], ['coverImage', 300]]) if (body[key] !== undefined) out[key] = text(body[key], max);
  for (const key of ['content', 'contentGu']) if (body[key] !== undefined) out[key] = sanitizeHtml(body[key]);
  if (body.slug !== undefined) out.slug = slugify(body.slug);
  if (body.category !== undefined) out.category = BLOG_CATEGORIES.includes(body.category) ? body.category : 'crop-guide';
  if (body.crops !== undefined) out.crops = [...new Set((Array.isArray(body.crops) ? body.crops : []).filter(key => CROP_KEYS.includes(key)))];
  if (body.status !== undefined) out.status = body.status === 'published' ? 'published' : 'draft';
  if (body.publishedAt !== undefined) { const date = body.publishedAt ? new Date(body.publishedAt) : null; out.publishedAt = date && !isNaN(date) ? date : null; }
  if (out.coverImage && !/^(\/uploads\/|\/assets\/|https:\/\/)/.test(out.coverImage)) out.coverImage = '';
  return out;
};
async function uniqueSlug(base, exceptId) {
  const root = base || 'post';
  for (let n = 1; n < 100; n++) {
    const slug = n === 1 ? root : `${root}-${n}`;
    if (!await BlogPost.exists({ slug, ...(exceptId ? { _id: { $ne: exceptId } } : {}) })) return slug;
  }
  return `${root}-${Date.now()}`;
}
const validId = (req, res, next) => mongoose.isValidObjectId(req.params.id) ? next() : res.status(400).json({ message: 'Invalid post ID' });
const failed = res => () => res.status(503).json({ message: 'The blog could not be loaded. Please try again.' });
adminRouter.get('/', async (req, res) => {
  try {
    res.set('Cache-Control', 'private, no-store');
    res.json({ items: await BlogPost.find().select(LIST_FIELDS).sort({ updatedAt: -1 }).limit(200).lean() });
  } catch { failed(res)(); }
});
adminRouter.get('/:id', validId, async (req, res) => {
  try {
    const post = await BlogPost.findById(req.params.id).lean();
    post ? res.json(post) : res.status(404).json({ message: 'Post not found' });
  } catch { failed(res)(); }
});
adminRouter.post('/', async (req, res) => {
  try {
    const data = postFields(req.body || {});
    if (!data.title) return res.status(400).json({ message: 'Enter an English title.' });
    data.slug = await uniqueSlug(data.slug || slugify(data.title));
    if (data.status === 'published' && !data.publishedAt) data.publishedAt = new Date();
    if (!data.excerpt) data.excerpt = plainText(data.content).slice(0, 200);
    if (!data.excerptGu) data.excerptGu = plainText(data.contentGu).slice(0, 200);
    res.status(201).json(await BlogPost.create({ ...data, author: req.user._id }));
  } catch (error) { res.status(400).json({ message: error.message }); }
});
adminRouter.put('/:id', validId, async (req, res) => {
  try {
    const post = await BlogPost.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });
    const data = postFields(req.body || {});
    if (data.title === '') return res.status(400).json({ message: 'Enter an English title.' });
    if (data.slug !== undefined) data.slug = await uniqueSlug(data.slug || slugify(data.title || post.title), post._id);
    Object.assign(post, data);
    if (post.status === 'published' && !post.publishedAt) post.publishedAt = new Date();
    await post.save();
    res.json(post);
  } catch (error) { res.status(400).json({ message: error.message }); }
});
adminRouter.delete('/:id', validId, async (req, res) => {
  try {
    const post = await BlogPost.findByIdAndDelete(req.params.id);
    post ? res.json({ ok: true }) : res.status(404).json({ message: 'Post not found' });
  } catch { failed(res)(); }
});
// Cover photo upload (WebP/JPEG/PNG up to 2MB, already shrunk in the browser).
adminRouter.post('/cover', upload.array('images', 1), async (req, res) => {
  try {
    if (!req.files?.length) return res.status(400).json({ message: 'Choose a JPG, PNG or WebP photo.' });
    const [url] = await storeImages(req.files);
    res.status(201).json({ url });
  } catch (error) { res.status(error.status || 400).json({ message: error.message }); }
});

// ---------- sitemap.xml ----------
const STATIC_PAGES = ['/', '/home', '/shop', '/about', '/our-story', '/our-team', '/blog', '/contact', '/post/gardening-solutions-seeds-pesticides-and-equipment-online'];
const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function sitemap(req, res) {
  let posts = [];
  try { posts = await BlogPost.find({ status: 'published', publishedAt: { $lte: new Date() } }).select('slug updatedAt').lean().maxTimeMS(3000); } catch { /* still serve the main pages */ }
  const site = SITE();
  const urls = [...STATIC_PAGES.map(path => `  <url><loc>${xml(site + path)}</loc></url>`),
    ...posts.map(post => `  <url><loc>${xml(`${site}/blog/${post.slug}`)}</loc><lastmod>${new Date(post.updatedAt).toISOString().slice(0, 10)}</lastmod></url>`)];
  res.set({ 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
  res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
}

/** Title, description and picture for a blog page, so WhatsApp/Facebook link previews show the post (they do not run JavaScript). */
async function pageMeta(req) {
  const match = /^\/blog\/([a-z0-9-]{1,120})\/?$/.exec(req.path);
  if (!match) return null;
  const post = await BlogPost.findOne({ slug: match[1], status: 'published', publishedAt: { $lte: new Date() } }).select('slug title titleGu excerpt excerptGu coverImage').lean().maxTimeMS(3000).catch(() => null);
  if (!post) return null;
  const gu = req.query.lang === 'gu';
  const site = SITE();
  return {
    title: `${gu && post.titleGu ? post.titleGu : post.title} | ${gu ? 'રૈયાણી એગ્રો સીડ્સ' : 'Raiyani Agro Seeds'}`,
    description: (gu && post.excerptGu ? post.excerptGu : post.excerpt) || '',
    image: post.coverImage ? (post.coverImage.startsWith('http') ? post.coverImage : site + post.coverImage) : `${site}/assets/brand/share-preview.jpg`,
    url: `${site}/blog/${post.slug}${gu ? '?lang=gu' : ''}`,
    locale: gu ? 'gu_IN' : 'en_IN', type: 'article',
  };
}

module.exports = { publicRouter, adminRouter, sitemap, pageMeta, slugify };
