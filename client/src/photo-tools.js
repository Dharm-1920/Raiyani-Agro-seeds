// Every photo is resized and compressed in the browser before upload: WebP (JPEG on older browsers), at most
// 1200px, aiming for about 200KB. Farmers on slow 3G then download a small picture instead of a 2–4MB camera photo.
const PHOTO_LIMIT = 2 * 1024 * 1024, PHOTO_TARGET = 220 * 1024;
export async function shrinkPhoto(file) {
  let image;
  try { image = await createImageBitmap(file); }
  catch {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= PHOTO_LIMIT) return file;
    throw new Error(`"${file.name}" could not be opened as a photo. Try a JPG or PNG picture.`);
  }
  const webp = await new Promise(resolve => { const test = document.createElement('canvas'); test.width = test.height = 1; test.toBlob(blob => resolve(blob?.type === 'image/webp'), 'image/webp', 0.8); });
  const type = webp ? 'image/webp' : 'image/jpeg';
  let best = null;
  for (const [side, quality] of [[1200, 0.8], [1200, 0.7], [1000, 0.7], [800, 0.65]]) {
    const scale = Math.min(1, side / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, type, quality));
    if (blob && (!best || blob.size < best.size)) best = blob;
    if (blob && blob.size <= PHOTO_TARGET) break;
  }
  image.close?.();
  // Keep the original if it was already smaller (e.g. an already-optimised WebP).
  if (['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= Math.min(PHOTO_LIMIT, best?.size || Infinity)) return file;
  if (best && best.size <= PHOTO_LIMIT) return new File([best], file.name.replace(/\.[^.]*$/, '') + (webp ? '.webp' : '.jpg'), { type });
  throw new Error(`"${file.name}" is too large to upload. Try a smaller photo.`);
}
