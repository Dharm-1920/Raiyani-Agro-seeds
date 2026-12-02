// Crops the shop's customers grow. Keys are used in URLs (/shop?crop=jeera) and saved on products and blog posts.
// "words" also find older products that have no crop saved yet, by looking at the product name.
// Keep the keys in step with client/src/crops.js.
const CROPS = [
  { key: 'jeera', en: 'Jeera (Cumin)', gu: 'જીરું', words: ['jeera', 'jeeru', 'jiru', 'jira', 'cumin', 'જીરું', 'જીરુ'] },
  { key: 'dhana', en: 'Dhana (Coriander)', gu: 'ધાણા', words: ['dhana', 'dhaniya', 'dhania', 'coriander', 'ધાણા'] },
  { key: 'wheat', en: 'Wheat', gu: 'ઘઉં', words: ['wheat', 'ghau', 'gehu', 'ઘઉં', 'ઘઉ'] },
  { key: 'isabgol', en: 'Isabgol', gu: 'ઇસબગુલ', words: ['isabgol', 'isabgul', 'psyllium', 'ઇસબગુલ', 'ઈસબગુલ'] },
  { key: 'cotton', en: 'Cotton', gu: 'કપાસ', words: ['cotton', 'kapas', 'કપાસ'] },
  { key: 'groundnut', en: 'Groundnut', gu: 'મગફળી', words: ['groundnut', 'peanut', 'magfali', 'mungfali', 'મગફળી'] },
  { key: 'chana', en: 'Chana (Gram)', gu: 'ચણા', words: ['chana', 'gram', 'chickpea', 'ચણા'] },
  { key: 'onion', en: 'Onion', gu: 'ડુંગળી', words: ['onion', 'dungli', 'ડુંગળી'] },
  { key: 'garlic', en: 'Garlic', gu: 'લસણ', words: ['garlic', 'lasan', 'લસણ'] },
  { key: 'castor', en: 'Castor', gu: 'એરંડા', words: ['castor', 'eranda', 'divela', 'એરંડા', 'દિવેલા'] },
  { key: 'sesame', en: 'Sesame (Til)', gu: 'તલ', words: ['sesame', 'til', 'તલ'] },
  { key: 'vegetables', en: 'Vegetables', gu: 'શાકભાજી', words: ['vegetable', 'vegetables', 'shakbhaji', 'શાકભાજી'] },
];
const CROP_KEYS = CROPS.map(crop => crop.key);
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Gujarati and Latin words inside a product name: "\b" does not work for Gujarati letters, so use plain contains
// for Gujarati and whole-word matching for Latin.
const wordPattern = word => /^[\x00-\x7F]+$/.test(word) ? `\\b${esc(word)}\\b` : esc(word);
const cropRegex = key => { const crop = CROPS.find(c => c.key === key); return crop ? new RegExp(crop.words.map(wordPattern).join('|'), 'i') : null; };
/** Crop keys mentioned by a free-text search (e.g. "jeera" or "જીરું"), so search works across languages. */
const cropsInText = text => { const value = String(text || ''); return CROPS.filter(crop => new RegExp(crop.words.map(wordPattern).join('|'), 'i').test(value)).map(crop => crop.key); };
const BLOG_CATEGORIES = ['seeds', 'fertilizer', 'pest-control', 'crop-guide', 'seasonal-tips'];
module.exports = { CROPS, CROP_KEYS, cropRegex, cropsInText, BLOG_CATEGORIES, esc };
