// Crops and blog categories. Keys match server/services/catalog-meta.js and are used in links (/shop?crop=jeera).
export const CROPS = [
  { key: 'jeera', en: 'Jeera (Cumin)', gu: 'જીરું' },
  { key: 'dhana', en: 'Dhana (Coriander)', gu: 'ધાણા' },
  { key: 'wheat', en: 'Wheat', gu: 'ઘઉં' },
  { key: 'isabgol', en: 'Isabgol', gu: 'ઇસબગુલ' },
  { key: 'cotton', en: 'Cotton', gu: 'કપાસ' },
  { key: 'groundnut', en: 'Groundnut', gu: 'મગફળી' },
  { key: 'chana', en: 'Chana (Gram)', gu: 'ચણા' },
  { key: 'onion', en: 'Onion', gu: 'ડુંગળી' },
  { key: 'garlic', en: 'Garlic', gu: 'લસણ' },
  { key: 'castor', en: 'Castor', gu: 'એરંડા' },
  { key: 'sesame', en: 'Sesame (Til)', gu: 'તલ' },
  { key: 'vegetables', en: 'Vegetables', gu: 'શાકભાજી' },
];
// The blog's crop filter shows the main Saurashtra crops.
export const BLOG_CROPS = ['jeera', 'dhana', 'wheat', 'isabgol', 'cotton', 'groundnut'];
export const BLOG_CATEGORIES = [
  { key: 'seeds', en: 'Seeds', gu: 'બિયારણ' },
  { key: 'fertilizer', en: 'Fertilizer', gu: 'ખાતર' },
  { key: 'pest-control', en: 'Pest Control', gu: 'જીવાત નિયંત્રણ' },
  { key: 'crop-guide', en: 'Crop Guide', gu: 'પાક માર્ગદર્શન' },
  { key: 'seasonal-tips', en: 'Seasonal Tips', gu: 'મોસમી સલાહ' },
];
export const cropLabel = (key, language) => { const crop = CROPS.find(c => c.key === key); return crop ? (language === 'gu' ? crop.gu : crop.en) : key; };
export const blogCategoryLabel = (key, language) => { const c = BLOG_CATEGORIES.find(x => x.key === key); return c ? (language === 'gu' ? c.gu : c.en) : key; };
