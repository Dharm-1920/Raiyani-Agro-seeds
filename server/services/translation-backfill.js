// Products saved while the online translator was unavailable have empty Gujarati fields.
// This retries them in small batches every few hours (and shortly after start-up).
const { Product } = require('../models');
const { gujaratiFields } = require('./translation');
const FIELDS = ['name', 'description', 'category', 'unit'];
const BATCH = 10;

async function fillMissingGujarati() {
  const missing = await Product.find({ isDeleted: { $ne: true }, $or: FIELDS.map(field => ({ [field]: { $nin: ['', null] }, $or: [{ [field + 'Gu']: '' }, { [field + 'Gu']: null }] })) }).limit(BATCH);
  for (const product of missing) {
    // Only empty fields are asked for; existing Gujarati is passed through untouched.
    const body = Object.fromEntries(FIELDS.filter(field => product[field] && !product[field + 'Gu']).map(field => [field, product[field]]));
    let gujarati;
    try { gujarati = await gujaratiFields(body, product, { strict: true }); } catch { return; } // translator still down: try again next round
    await Product.updateOne({ _id: product._id, ...Object.fromEntries(Object.keys(body).map(field => [field, product[field]])) }, { $set: gujarati });
  }
}
let timer;
function startWorker() {
  if (timer) return;
  const run = () => fillMissingGujarati().catch(() => console.error('Gujarati translations will retry later.'));
  setTimeout(run, 60 * 1000).unref?.();
  timer = setInterval(run, 3 * 60 * 60 * 1000);
  timer.unref?.();
}
module.exports = { fillMissingGujarati, startWorker };
