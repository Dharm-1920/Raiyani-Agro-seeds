// One-time: shrink the product photos already stored in MongoDB (UPLOAD_STORAGE=mongodb) to WebP, at most
// 1200px wide/high. New photos are already compressed in the admin's browser before upload.
//
//   cd server
//   npm install                      (installs "sharp", a development-only tool)
//   node compress-images.js          (dry run: shows what would change)
//   node compress-images.js --apply  (writes the smaller photos)
//
// Uses MONGO_URI from server/.env. To run it on the live shop, temporarily put the Atlas MONGO_URI there.
// Each photo keeps its file name/URL, so products, orders and caches keep working; only the bytes and type change.
require('dotenv').config();
const mongoose = require('mongoose');
const sharp = require('sharp');
const { ProductImage } = require('./models');
const apply = process.argv.includes('--apply');
(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  let before = 0, after = 0, changed = 0;
  for await (const image of ProductImage.find().cursor()) {
    before += image.data.length;
    const smaller = await sharp(image.data).rotate().resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    if (smaller.length < image.data.length * 0.9) {
      changed++; after += smaller.length;
      console.log(`${image.filename}: ${Math.round(image.data.length / 1024)} KB -> ${Math.round(smaller.length / 1024)} KB`);
      if (apply) await ProductImage.updateOne({ _id: image._id }, { $set: { data: smaller, contentType: 'image/webp' } });
    } else after += image.data.length;
  }
  console.log(`\n${changed} photo(s) ${apply ? 'compressed' : 'would be compressed'}. Total ${Math.round(before / 1024)} KB -> ${Math.round(after / 1024)} KB.`);
  if (!apply && changed) console.log('Run again with --apply to save the changes.');
  await mongoose.disconnect();
})().catch(error => { console.error(error.message); process.exit(1); });
